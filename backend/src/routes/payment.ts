import { Router, Request, Response } from 'express';
import { optionalAuth, AuthRequest } from '../middleware/auth';
import {
  CheckoutError, normalizeAddress, normalizeCustomer, normalizeItems, priceOrder, toPaise,
} from '../services/checkout';
import { generateOrderNumber } from '../services/orderRecords';
import {
  createPaymentRecord, findPaymentByRazorpayOrderId, markPaymentFailed, markPaymentPaid, OnlineMethod,
} from '../services/payments';
import {
  describeRazorpayError, getRazorpayClient, getRazorpayConfig, verifyPaymentSignature, verifyWebhookSignature,
} from '../services/razorpay';

const router = Router();
const CURRENCY = 'INR';

const paymentsDisabled = (res: Response) =>
  res.status(503).json({
    success: false,
    code: 'PAYMENTS_DISABLED',
    message: 'Online payments are not available right now. Please choose Cash on Delivery.',
  });

// GET /api/payment/config — lets the storefront know whether online payment can be offered.
// The key id is public by design (it is embedded in Razorpay Checkout); the secret never leaves the server.
router.get('/config', (_req: Request, res: Response) => {
  const config = getRazorpayConfig();
  res.json({
    success: true,
    data: { enabled: Boolean(config), keyId: config?.keyId ?? null, currency: CURRENCY },
  });
});

// POST /api/payment/create-order — prices the cart on the server and opens a Razorpay order.
// Body: { items, address, couponCode?, method?: 'upi' | 'razorpay', customer?, expectedTotal? }
router.post('/create-order', optionalAuth, async (req: AuthRequest, res: Response) => {
  const config = getRazorpayConfig();
  if (!config) return paymentsDisabled(res);

  try {
    const body = req.body ?? {};
    const items = normalizeItems(body.items);
    const address = normalizeAddress(body.address);
    const customer = normalizeCustomer(body.customer);
    if (req.user?.email) customer.email = req.user.email;
    const breakdown = priceOrder(items, body.couponCode);
    const amount = toPaise(breakdown.total);

    if (amount < 100) {
      throw new CheckoutError('Order total must be at least ₹1 to pay online');
    }
    // The storefront sends the total it displayed. If our pricing differs (stale coupon
    // discount, tampered cart), stop before charging so the customer never pays a surprise amount.
    if (body.expectedTotal !== undefined && toPaise(Number(body.expectedTotal)) !== amount) {
      return res.status(409).json({
        success: false,
        code: 'TOTAL_MISMATCH',
        message: `Your order total has been updated to ₹${breakdown.total.toLocaleString('en-IN')}. Please review and confirm.`,
        data: { breakdown },
      });
    }

    const method: OnlineMethod = body.method === 'upi' ? 'upi' : 'razorpay';
    const orderNumber = generateOrderNumber();
    const notes: Record<string, string> = { order_number: orderNumber };
    if (req.user) notes.user_id = req.user.id;

    const razorpayOrder = await getRazorpayClient(config).orders.create({
      amount,
      currency: CURRENCY,
      receipt: orderNumber,
      payment_capture: true,
      notes,
    });

    createPaymentRecord({
      razorpayOrderId: razorpayOrder.id,
      orderNumber,
      userId: req.user?.id ?? null,
      amount,
      currency: CURRENCY,
      checkout: { items, address, customer, breakdown, method },
    });

    return res.status(201).json({
      success: true,
      data: {
        keyId: config.keyId,
        razorpayOrderId: razorpayOrder.id,
        amount,
        currency: CURRENCY,
        orderNumber,
        breakdown,
      },
    });
  } catch (err: any) {
    if (err instanceof CheckoutError) {
      return res.status(400).json({ success: false, code: 'INVALID_ORDER', message: err.message });
    }
    console.error('❌ Razorpay create-order failed:', describeRazorpayError(err));
    return res.status(502).json({
      success: false,
      code: 'GATEWAY_ERROR',
      message: 'Could not start the payment. Please try again in a moment.',
    });
  }
});

// POST /api/payment/verify — called by the storefront with Razorpay Checkout's handler response.
router.post('/verify', (req: Request, res: Response) => {
  const config = getRazorpayConfig();
  if (!config) return paymentsDisabled(res);

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
  if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === 'string' && v.length > 0)) {
    return res.status(400).json({ success: false, message: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required' });
  }

  const payment = findPaymentByRazorpayOrderId(razorpay_order_id);
  if (!payment) {
    return res.status(404).json({ success: false, message: 'Payment order not found' });
  }

  if (!verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, config.keySecret)) {
    console.warn(`⚠️ Razorpay signature mismatch for ${razorpay_order_id} / ${razorpay_payment_id}`);
    return res.status(400).json({
      success: false,
      code: 'SIGNATURE_MISMATCH',
      message: 'Payment signature verification failed.',
    });
  }

  try {
    const result = markPaymentPaid({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      signature: razorpay_signature,
    })!;
    return res.json({
      success: true,
      message: `Payment successful! Order ${result.payment.order_number} is confirmed.`,
      data: {
        orderNumber: result.payment.order_number,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: result.payment.razorpay_payment_id,
        order: result.order,
      },
    });
  } catch (err: any) {
    console.error('❌ Payment finalization failed:', err);
    return res.status(500).json({ success: false, message: 'Payment received but the order could not be saved. Please contact support.' });
  }
});

// POST /api/payment/status — reconciles one of our Razorpay orders with Razorpay itself.
// The storefront calls this when /verify never ran or failed (tab closed, network drop):
// if Razorpay reports a captured payment for the order, the store order is created now.
router.post('/status', async (req: Request, res: Response) => {
  const config = getRazorpayConfig();
  if (!config) return paymentsDisabled(res);

  const razorpayOrderId = req.body?.razorpay_order_id;
  if (typeof razorpayOrderId !== 'string' || !razorpayOrderId) {
    return res.status(400).json({ success: false, message: 'razorpay_order_id is required' });
  }
  const payment = findPaymentByRazorpayOrderId(razorpayOrderId);
  if (!payment) {
    return res.status(404).json({ success: false, message: 'Payment order not found' });
  }

  try {
    let current = payment;
    if (payment.status !== 'paid') {
      const { items } = await getRazorpayClient(config).orders.fetchPayments(razorpayOrderId);
      const captured = items.find((p) => p.status === 'captured' && Number(p.amount) === payment.amount);
      if (captured) {
        current = markPaymentPaid({ razorpayOrderId, razorpayPaymentId: captured.id, signature: null })!.payment;
      }
    }
    // Deliberately minimal: no address or item data is returned here.
    return res.json({
      success: true,
      data: {
        paid: current.status === 'paid',
        status: current.status,
        orderNumber: current.order_number,
        razorpayOrderId,
        razorpayPaymentId: current.status === 'paid' ? current.razorpay_payment_id : null,
      },
    });
  } catch (err: any) {
    console.error('❌ Payment status check failed:', describeRazorpayError(err));
    return res.status(502).json({ success: false, code: 'GATEWAY_ERROR', message: 'Could not check the payment status. Please try again.' });
  }
});

// POST /api/payment/webhook — server-to-server events from Razorpay.
// Configure in Dashboard → Webhooks with events: payment.captured, payment.failed, order.paid.
// This catches payments whose browser closed before /verify ran.
router.post('/webhook', (req: Request & { rawBody?: Buffer }, res: Response) => {
  const config = getRazorpayConfig();
  if (!config?.webhookSecret) {
    return res.status(503).json({ success: false, message: 'Webhook secret not configured' });
  }

  const signature = req.header('x-razorpay-signature');
  if (!req.rawBody || !verifyWebhookSignature(req.rawBody, signature, config.webhookSecret)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }

  const event: string | undefined = req.body?.event;
  const entity = req.body?.payload?.payment?.entity;

  try {
    if ((event === 'payment.captured' || event === 'order.paid') && entity?.order_id && entity?.id) {
      const payment = findPaymentByRazorpayOrderId(entity.order_id);
      if (payment && Number(entity.amount) !== payment.amount) {
        console.error(`❌ Webhook amount mismatch for ${entity.order_id}: got ${entity.amount}, expected ${payment.amount}`);
      } else if (payment) {
        markPaymentPaid({ razorpayOrderId: entity.order_id, razorpayPaymentId: entity.id, signature: null });
      }
    } else if (event === 'payment.failed' && entity?.order_id) {
      markPaymentFailed({
        razorpayOrderId: entity.order_id,
        razorpayPaymentId: entity.id,
        errorCode: entity.error_code,
        errorDescription: entity.error_description,
      });
    }
    // Acknowledge everything else (including orders we don't know) so Razorpay stops retrying.
    return res.json({ success: true });
  } catch (err: any) {
    console.error('❌ Webhook processing failed:', err);
    return res.status(500).json({ success: false, message: 'Webhook processing failed' });
  }
});

export default router;
