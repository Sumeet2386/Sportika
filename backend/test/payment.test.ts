/**
 * Razorpay payment flow tests.
 * Runs the real Express app against an in-memory SQLite DB. Only the Razorpay HTTP
 * client is stubbed; signatures are real HMAC-SHA256 values, exactly as Razorpay sends them.
 *
 * Run: npm test
 */
process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test_jwt_secret';
process.env.RAZORPAY_KEY_ID = 'rzp_test_UnitTestKey';
process.env.RAZORPAY_KEY_SECRET = 'unit_test_key_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'unit_test_webhook_secret';

import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { RazorpayOrdersClient } from '../src/services/razorpay';

// Required after the env is set so the DB and config pick it up.
const app = require('../src/index').default;
const db = require('../src/config/database').default;
const jwt = require('jsonwebtoken');
const { setRazorpayClientForTests } = require('../src/services/razorpay');
const { priceOrder, normalizeItems, CheckoutError } = require('../src/services/checkout');

const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET!;
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET!;

const sign = (payload: string, secret: string) => crypto.createHmac('sha256', secret).update(payload).digest('hex');

const ITEMS = [
  { productId: '1', name: 'Pro Runner Tee', image: 'https://example.com/a.jpg', size: 'L', color: 'Navy', quantity: 2, price: 899, originalPrice: 1499 },
  { productId: '2', name: 'Track Pants', size: 'M', color: 'Black', quantity: 1, price: 1299 },
];
const ADDRESS = { name: 'Asha Rao', phone: '9876543210', line1: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001', country: 'India', type: 'home' };
// subtotal 3097 → free shipping, tax round(154.85)=155, total 3252
const EXPECTED_TOTAL = 3252;

let server: Server;
let baseUrl: string;
let created: Array<Record<string, unknown>> = [];
let orderSeq = 0;
// Payments Razorpay would report for an order (used by /status reconciliation).
let razorpayPayments: Record<string, Array<{ id: string; order_id: string; amount: number; currency: string; status: string }>> = {};
let fetchPaymentsCalls = 0;

const stubClient: RazorpayOrdersClient = {
  orders: {
    create: async (params) => {
      created.push(params);
      orderSeq += 1;
      return { id: `order_TEST${orderSeq}`, amount: params.amount, currency: params.currency, status: 'created' };
    },
    fetchPayments: async (orderId) => {
      fetchPaymentsCalls += 1;
      return { items: razorpayPayments[orderId] || [] };
    },
  },
};

const api = async (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; rawBody?: string } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: init.method || (init.body !== undefined || init.rawBody !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    body: init.rawBody ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  });
  return { status: res.status, json: (await res.json()) as any };
};

const createOrder = (overrides: Record<string, unknown> = {}, headers?: Record<string, string>) =>
  api('/api/payment/create-order', { body: { items: ITEMS, address: ADDRESS, method: 'upi', expectedTotal: EXPECTED_TOTAL, ...overrides }, headers });

const countOrders = () => (db.prepare('SELECT COUNT(*) AS n FROM orders').get() as { n: number }).n;

before(async () => {
  setRazorpayClientForTests(stubClient);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  setRazorpayClientForTests(null);
  server.close();
});

beforeEach(() => {
  created = [];
  razorpayPayments = {};
  fetchPaymentsCalls = 0;
  process.env.RAZORPAY_KEY_ID = 'rzp_test_UnitTestKey';
  process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
});

describe('pricing', () => {
  test('matches storefront rules: free shipping ≥ ₹999, 5% GST', () => {
    assert.deepEqual(priceOrder(normalizeItems(ITEMS)), { subtotal: 3097, shipping: 0, tax: 155, discount: 0, total: 3252, couponCode: null });
  });

  test('charges ₹99 shipping below ₹999', () => {
    const b = priceOrder(normalizeItems([{ ...ITEMS[0], quantity: 1 }]));
    assert.equal(b.shipping, 99);
    assert.equal(b.total, 899 + 99 + 45);
  });

  test('percentage coupon is capped by maxDiscount', () => {
    // 20% of 3097 = 619 → capped at 500
    const b = priceOrder(normalizeItems(ITEMS), 'sport20');
    assert.equal(b.discount, 500);
    assert.equal(b.couponCode, 'SPORT20');
    assert.equal(b.total, 3252 - 500);
  });

  test('rejects unknown, under-minimum and expired coupons', () => {
    assert.throws(() => priceOrder(normalizeItems(ITEMS), 'BOGUS'), CheckoutError);
    assert.throws(() => priceOrder(normalizeItems([{ ...ITEMS[0], quantity: 1 }]), 'FLAT500'), /minimum subtotal/);
    assert.throws(() => priceOrder(normalizeItems(ITEMS), 'SPORT20', new Date('2028-01-01T00:00:00Z')), /invalid or expired/);
  });

  test('fractional prices produce exactly the paise the storefront computes', () => {
    // Same steps as CheckoutPage: float subtotal, Math.round tax, then total.
    const items = [
      { ...ITEMS[0], price: 1306.79, quantity: 3 },
      { ...ITEMS[1], price: 246.23, quantity: 1 },
      { ...ITEMS[0], productId: '3', price: 85.85, quantity: 4 },
    ];
    const sub = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const storefrontTotal = Math.max(0, sub + (sub >= 999 ? 0 : 99) + Math.round(sub * 0.05));
    const b = priceOrder(normalizeItems(items));
    assert.equal(Math.round(b.total * 100), Math.round(storefrontTotal * 100));
  });

  test('rejects malformed items', () => {
    assert.throws(() => normalizeItems([]), CheckoutError);
    assert.throws(() => normalizeItems([{ ...ITEMS[0], quantity: 0 }]), /quantity/);
    assert.throws(() => normalizeItems([{ ...ITEMS[0], quantity: 1.5 }]), /quantity/);
    assert.throws(() => normalizeItems([{ ...ITEMS[0], price: -5 }]), /price/);
    assert.throws(() => normalizeItems([{ ...ITEMS[0], price: 'abc' }]), /price/);
    assert.throws(() => normalizeItems([{ ...ITEMS[0], productId: '' }]), /productId/);
  });
});

describe('GET /api/payment/config', () => {
  test('reports enabled with the public key id only', async () => {
    const { status, json } = await api('/api/payment/config');
    assert.equal(status, 200);
    assert.deepEqual(json.data, { enabled: true, keyId: 'rzp_test_UnitTestKey', currency: 'INR' });
    assert.ok(!JSON.stringify(json).includes(KEY_SECRET));
  });

  test('reports disabled when keys are missing or still placeholders', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_your_key_id_here';
    process.env.RAZORPAY_KEY_SECRET = 'your_razorpay_secret_here';
    const { json } = await api('/api/payment/config');
    assert.equal(json.data.enabled, false);
    assert.equal(json.data.keyId, null);
  });
});

describe('POST /api/payment/create-order', () => {
  test('creates a Razorpay order for the server-computed amount in paise', async () => {
    const { status, json } = await createOrder();
    assert.equal(status, 201);
    assert.equal(json.data.amount, EXPECTED_TOTAL * 100);
    assert.equal(json.data.currency, 'INR');
    assert.equal(json.data.keyId, 'rzp_test_UnitTestKey');
    assert.match(json.data.orderNumber, /^SPT-\d{8}-\d{4}$/);

    assert.equal(created.length, 1);
    assert.equal(created[0].amount, EXPECTED_TOTAL * 100);
    assert.equal(created[0].receipt, json.data.orderNumber);
    assert.equal(created[0].payment_capture, true);

    const row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(json.data.razorpayOrderId);
    assert.equal(row.status, 'created');
    assert.equal(row.amount, EXPECTED_TOTAL * 100);
    assert.equal(row.user_id, null);
  });

  test('ignores client-supplied totals: tampered expectedTotal gets 409 and no Razorpay order', async () => {
    const { status, json } = await createOrder({ expectedTotal: 1, total: 1, subtotal: 1 });
    assert.equal(status, 409);
    assert.equal(json.code, 'TOTAL_MISMATCH');
    assert.equal(json.data.breakdown.total, EXPECTED_TOTAL);
    assert.equal(created.length, 0);
  });

  test('applies a valid coupon and rejects an invalid one', async () => {
    const ok = await createOrder({ couponCode: 'SPORT20', expectedTotal: EXPECTED_TOTAL - 500 });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.data.amount, (EXPECTED_TOTAL - 500) * 100);

    const bad = await createOrder({ couponCode: 'HACKED99' });
    assert.equal(bad.status, 400);
    assert.match(bad.json.message, /invalid or expired/);
  });

  test('validates items and address', async () => {
    assert.equal((await createOrder({ items: [] })).status, 400);
    assert.equal((await createOrder({ items: [{ ...ITEMS[0], price: 0 }] })).status, 400);
    const noPin = await createOrder({ address: { ...ADDRESS, pincode: '' } });
    assert.equal(noPin.status, 400);
    assert.match(noPin.json.message, /pincode/);
    assert.equal(created.length, 0);
  });

  test('links the payment to the signed-in user', async () => {
    const userId = crypto.randomUUID();
    db.prepare(`INSERT INTO users (id, name, email, password_hash) VALUES (?, 'Test', 'buyer@example.com', 'x')`).run(userId);
    const token = jwt.sign({ id: userId, email: 'buyer@example.com', role: 'customer' }, process.env.JWT_SECRET);

    const { status, json } = await createOrder({}, { Authorization: `Bearer ${token}` });
    assert.equal(status, 201);
    const row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(json.data.razorpayOrderId);
    assert.equal(row.user_id, userId);
    assert.equal(JSON.parse(row.checkout).customer.email, 'buyer@example.com');
  });

  test('returns 503 when payments are not configured', async () => {
    delete process.env.RAZORPAY_KEY_SECRET;
    const { status, json } = await createOrder();
    assert.equal(status, 503);
    assert.equal(json.code, 'PAYMENTS_DISABLED');
  });

  test('returns 502 when Razorpay rejects the request', async () => {
    setRazorpayClientForTests({
      orders: { create: async () => { throw { statusCode: 401, error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed' } }; } },
    });
    try {
      const { status, json } = await createOrder();
      assert.equal(status, 502);
      assert.equal(json.code, 'GATEWAY_ERROR');
    } finally {
      setRazorpayClientForTests(stubClient);
    }
  });
});

describe('POST /api/payment/verify', () => {
  test('valid signature marks the payment paid and creates one confirmed order (idempotent)', async () => {
    const { json: createdJson } = await createOrder();
    const orderId = createdJson.data.razorpayOrderId;
    const paymentId = 'pay_VERIFY001';
    const body = { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sign(`${orderId}|${paymentId}`, KEY_SECRET) };
    const before = countOrders();

    const first = await api('/api/payment/verify', { body });
    assert.equal(first.status, 200);
    assert.equal(first.json.data.orderNumber, createdJson.data.orderNumber);
    const order = first.json.data.order;
    assert.equal(order.status, 'confirmed');
    assert.equal(order.order_number, createdJson.data.orderNumber);
    assert.equal(order.total, EXPECTED_TOTAL);
    assert.deepEqual(
      { method: order.payment.method, status: order.payment.status, razorpayOrderId: order.payment.razorpayOrderId, razorpayPaymentId: order.payment.razorpayPaymentId },
      { method: 'upi', status: 'paid', razorpayOrderId: orderId, razorpayPaymentId: paymentId }
    );
    assert.equal(order.items.length, 2);
    assert.equal(order.address.pincode, '411001');
    assert.equal(countOrders(), before + 1);

    const second = await api('/api/payment/verify', { body });
    assert.equal(second.status, 200);
    assert.equal(second.json.data.order.id, order.id);
    assert.equal(countOrders(), before + 1, 'retrying verify must not create a duplicate order');

    const row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(orderId);
    assert.equal(row.status, 'paid');
    assert.equal(row.order_id, order.id);
  });

  test('rejects a forged or mismatched signature without creating an order', async () => {
    const { json: createdJson } = await createOrder();
    const orderId = createdJson.data.razorpayOrderId;
    const before = countOrders();

    const forged = await api('/api/payment/verify', {
      body: { razorpay_order_id: orderId, razorpay_payment_id: 'pay_X', razorpay_signature: sign(`${orderId}|pay_X`, 'wrong_secret') },
    });
    assert.equal(forged.status, 400);
    assert.equal(forged.json.code, 'SIGNATURE_MISMATCH');

    // Signature valid for a different payment id must not verify this one.
    const swapped = await api('/api/payment/verify', {
      body: { razorpay_order_id: orderId, razorpay_payment_id: 'pay_Y', razorpay_signature: sign(`${orderId}|pay_X`, KEY_SECRET) },
    });
    assert.equal(swapped.status, 400);

    const garbage = await api('/api/payment/verify', {
      body: { razorpay_order_id: orderId, razorpay_payment_id: 'pay_X', razorpay_signature: 'short' },
    });
    assert.equal(garbage.status, 400);

    assert.equal(countOrders(), before);
    assert.equal(db.prepare('SELECT status FROM payments WHERE razorpay_order_id = ?').get(orderId).status, 'created');
  });

  test('rejects missing fields and unknown orders', async () => {
    assert.equal((await api('/api/payment/verify', { body: {} })).status, 400);
    const unknown = await api('/api/payment/verify', {
      body: { razorpay_order_id: 'order_UNKNOWN', razorpay_payment_id: 'pay_1', razorpay_signature: sign('order_UNKNOWN|pay_1', KEY_SECRET) },
    });
    assert.equal(unknown.status, 404);
  });
});

describe('POST /api/payment/status (reconciliation when /verify never ran)', () => {
  const status = (razorpay_order_id: string) => api('/api/payment/status', { body: { razorpay_order_id } });

  test('reports unpaid while Razorpay has no captured payment', async () => {
    const { json: c } = await createOrder();
    razorpayPayments[c.data.razorpayOrderId] = [
      { id: 'pay_FAILED', order_id: c.data.razorpayOrderId, amount: c.data.amount, currency: 'INR', status: 'failed' },
    ];
    const before = countOrders();
    const res = await status(c.data.razorpayOrderId);
    assert.equal(res.status, 200);
    assert.equal(res.json.data.paid, false);
    assert.equal(res.json.data.razorpayPaymentId, null);
    assert.equal(countOrders(), before);
  });

  test('creates the order once Razorpay reports a captured payment, then answers from the DB', async () => {
    const { json: c } = await createOrder();
    const orderId = c.data.razorpayOrderId;
    razorpayPayments[orderId] = [
      { id: 'pay_WRONGAMT', order_id: orderId, amount: 100, currency: 'INR', status: 'captured' },
      { id: 'pay_CAPTURED', order_id: orderId, amount: c.data.amount, currency: 'INR', status: 'captured' },
    ];
    const before = countOrders();
    const first = await status(orderId);
    assert.equal(first.status, 200);
    assert.deepEqual(first.json.data, {
      paid: true, status: 'paid', orderNumber: c.data.orderNumber, razorpayOrderId: orderId, razorpayPaymentId: 'pay_CAPTURED',
    });
    assert.equal(countOrders(), before + 1);
    assert.ok(!('order' in first.json.data), 'status endpoint must not leak order details');

    const callsBefore = fetchPaymentsCalls;
    const second = await status(orderId);
    assert.equal(second.json.data.paid, true);
    assert.equal(fetchPaymentsCalls, callsBefore, 'already-paid orders are answered without calling Razorpay');
    assert.equal(countOrders(), before + 1);
  });

  test('validates input and unknown orders', async () => {
    assert.equal((await api('/api/payment/status', { body: {} })).status, 400);
    assert.equal((await status('order_UNKNOWN')).status, 404);
  });
});

describe('order number collisions', () => {
  test('a reserved order number taken by another order does not block a captured payment', async () => {
    const { json: c } = await createOrder();
    // Simulate POST /api/orders claiming the same number while the customer was paying.
    db.prepare(
      `INSERT INTO orders (id, order_number, items, address, payment, subtotal, total) VALUES (?, ?, '[]', '{}', '{}', 0, 0)`
    ).run(crypto.randomUUID(), c.data.orderNumber);

    const orderId = c.data.razorpayOrderId;
    const res = await api('/api/payment/verify', {
      body: { razorpay_order_id: orderId, razorpay_payment_id: 'pay_COLLIDE', razorpay_signature: sign(`${orderId}|pay_COLLIDE`, KEY_SECRET) },
    });
    assert.equal(res.status, 200);
    assert.notEqual(res.json.data.orderNumber, c.data.orderNumber);
    assert.equal(res.json.data.order.order_number, res.json.data.orderNumber);
    assert.equal(db.prepare('SELECT order_number FROM payments WHERE razorpay_order_id = ?').get(orderId).order_number, res.json.data.orderNumber);
  });
});

describe('POST /api/payment/webhook', () => {
  const sendWebhook = (payload: unknown, secret = WEBHOOK_SECRET) => {
    const raw = JSON.stringify(payload);
    return api('/api/payment/webhook', { rawBody: raw, headers: { 'X-Razorpay-Signature': sign(raw, secret) } });
  };
  const paymentEvent = (event: string, entity: Record<string, unknown>) => ({
    entity: 'event', event, payload: { payment: { entity: { entity: 'payment', currency: 'INR', ...entity } } },
  });

  test('payment.captured finalizes an order the browser never verified', async () => {
    const { json: c } = await createOrder();
    const before = countOrders();
    const res = await sendWebhook(paymentEvent('payment.captured', { id: 'pay_HOOK1', order_id: c.data.razorpayOrderId, amount: c.data.amount, status: 'captured' }));
    assert.equal(res.status, 200);
    assert.equal(countOrders(), before + 1);
    const row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(c.data.razorpayOrderId);
    assert.equal(row.status, 'paid');
    assert.equal(row.razorpay_payment_id, 'pay_HOOK1');

    // A later client verify for the same payment returns the same order.
    const verify = await api('/api/payment/verify', {
      body: { razorpay_order_id: c.data.razorpayOrderId, razorpay_payment_id: 'pay_HOOK1', razorpay_signature: sign(`${c.data.razorpayOrderId}|pay_HOOK1`, KEY_SECRET) },
    });
    assert.equal(verify.status, 200);
    assert.equal(verify.json.data.order.id, row.order_id);
    assert.equal(countOrders(), before + 1);
  });

  test('rejects bad signatures and ignores amount mismatches', async () => {
    const { json: c } = await createOrder();
    const before = countOrders();
    const forged = await sendWebhook(paymentEvent('payment.captured', { id: 'pay_F', order_id: c.data.razorpayOrderId, amount: c.data.amount }), 'not_the_secret');
    assert.equal(forged.status, 400);

    const wrongAmount = await sendWebhook(paymentEvent('payment.captured', { id: 'pay_F', order_id: c.data.razorpayOrderId, amount: 100 }));
    assert.equal(wrongAmount.status, 200);
    assert.equal(countOrders(), before);
  });

  test('payment.failed records the error but a later success still completes the order', async () => {
    const { json: c } = await createOrder();
    const orderId = c.data.razorpayOrderId;
    await sendWebhook(paymentEvent('payment.failed', { id: 'pay_FAIL1', order_id: orderId, amount: c.data.amount, error_code: 'BAD_REQUEST_ERROR', error_description: 'Payment declined by bank' }));
    let row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(orderId);
    assert.equal(row.status, 'failed');
    assert.equal(row.error_description, 'Payment declined by bank');

    const ok = await api('/api/payment/verify', {
      body: { razorpay_order_id: orderId, razorpay_payment_id: 'pay_RETRY1', razorpay_signature: sign(`${orderId}|pay_RETRY1`, KEY_SECRET) },
    });
    assert.equal(ok.status, 200);
    row = db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(orderId);
    assert.equal(row.status, 'paid');
    assert.equal(row.error_description, null);

    // A late failure event must not downgrade a paid payment.
    await sendWebhook(paymentEvent('payment.failed', { id: 'pay_LATE', order_id: orderId, error_description: 'late' }));
    assert.equal(db.prepare('SELECT status FROM payments WHERE razorpay_order_id = ?').get(orderId).status, 'paid');
  });

  test('acknowledges events for unknown orders', async () => {
    const res = await sendWebhook(paymentEvent('payment.captured', { id: 'pay_Z', order_id: 'order_NOT_OURS', amount: 100 }));
    assert.equal(res.status, 200);
  });

  test('returns 503 when no webhook secret is configured', async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const res = await sendWebhook(paymentEvent('payment.captured', { id: 'pay_Z', order_id: 'order_X', amount: 100 }));
    assert.equal(res.status, 503);
  });
});

describe('POST /api/orders (refactored onto the shared order helper)', () => {
  test('still creates a pending order for a signed-in user', async () => {
    const userId = crypto.randomUUID();
    db.prepare(`INSERT INTO users (id, name, email, password_hash) VALUES (?, 'Cod Buyer', ?, 'x')`).run(userId, `${userId}@example.com`);
    const token = jwt.sign({ id: userId, email: `${userId}@example.com`, role: 'customer' }, process.env.JWT_SECRET);
    const res = await api('/api/orders', {
      body: { items: ITEMS, address: ADDRESS, paymentMethod: 'cod', subtotal: 3097, tax: 155, total: 3252 },
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.data.status, 'pending');
    assert.equal(res.json.data.payment.method, 'cod');
    assert.equal(res.json.data.user_id, userId);
    assert.equal(res.json.data.tracking[0].label, 'Order Placed');
    assert.match(res.json.message, /SPT-\d{8}-\d{4}/);
  });
});
