import db from '../config/database';
import { genId, generateOrderNumber, getOrderById, insertOrder } from './orderRecords';
import type { CheckoutAddress, CheckoutCustomer, CheckoutItem, PriceBreakdown } from './checkout';

export type OnlineMethod = 'razorpay' | 'upi';

export interface CheckoutSnapshot {
  items: CheckoutItem[];
  address: CheckoutAddress;
  customer: CheckoutCustomer;
  breakdown: PriceBreakdown;
  method: OnlineMethod;
}

export interface PaymentRow {
  id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  order_number: string;
  order_id: string | null;
  user_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'paid' | 'failed';
  checkout: string;
  error_code: string | null;
  error_description: string | null;
  created_at: string;
  updated_at: string;
}

export const createPaymentRecord = (input: {
  razorpayOrderId: string;
  orderNumber: string;
  userId: string | null;
  amount: number;
  currency: string;
  checkout: CheckoutSnapshot;
}): PaymentRow => {
  const id = genId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO payments (id, razorpay_order_id, order_number, user_id, amount, currency, status, checkout, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?, ?)`
  ).run(id, input.razorpayOrderId, input.orderNumber, input.userId, input.amount, input.currency,
    JSON.stringify(input.checkout), now, now);
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as PaymentRow;
};

export const findPaymentByRazorpayOrderId = (razorpayOrderId: string): PaymentRow | undefined =>
  db.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').get(razorpayOrderId) as PaymentRow | undefined;

interface MarkPaidInput {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string | null;
}

const markPaymentPaidTx = db.transaction((input: MarkPaidInput) => {
  const payment = findPaymentByRazorpayOrderId(input.razorpayOrderId);
  if (!payment) return null;

  if (payment.status === 'paid' && payment.order_id) {
    if (payment.razorpay_payment_id && payment.razorpay_payment_id !== input.razorpayPaymentId) {
      // Razorpay normally blocks a second payment on a paid order; if one slips through it needs a manual refund.
      console.error(
        `⚠️ Extra payment ${input.razorpayPaymentId} on already-paid order ${input.razorpayOrderId} ` +
        `(paid by ${payment.razorpay_payment_id}). Review and refund it from the Razorpay dashboard.`
      );
    }
    return { payment, order: getOrderById(payment.order_id), alreadyProcessed: true };
  }

  const snapshot = JSON.parse(payment.checkout) as CheckoutSnapshot;
  const { breakdown } = snapshot;
  const now = new Date().toISOString();

  // The number reserved at create-order time can (very rarely) be claimed by another order
  // while the customer was paying; never let that block a captured payment.
  const numberTaken = db.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(payment.order_number);
  const orderNumber = numberTaken ? generateOrderNumber() : payment.order_number;

  const order = insertOrder({
    orderNumber,
    userId: payment.user_id,
    items: snapshot.items,
    address: snapshot.address,
    payment: {
      method: snapshot.method,
      status: 'paid',
      amount: breakdown.total,
      currency: payment.currency,
      razorpayOrderId: input.razorpayOrderId,
      razorpayPaymentId: input.razorpayPaymentId,
      paidAt: now,
    },
    status: 'confirmed',
    subtotal: breakdown.subtotal,
    discount: breakdown.discount,
    shipping: breakdown.shipping,
    tax: breakdown.tax,
    total: breakdown.total,
    couponCode: breakdown.couponCode,
    couponDiscount: breakdown.discount,
    notes: snapshot.customer.email ? `Customer email: ${snapshot.customer.email}` : null,
    tracking: [
      {
        status: 'pending',
        label: 'Order Placed',
        description: 'Your order has been received.',
        timestamp: payment.created_at,
        completed: true,
      },
      {
        status: 'confirmed',
        label: 'Order Confirmed',
        description: `Payment received via Razorpay (${input.razorpayPaymentId}). Preparing your order.`,
        timestamp: now,
        completed: true,
      },
    ],
  });

  db.prepare(
    `UPDATE payments
       SET status = 'paid', razorpay_payment_id = ?, razorpay_signature = COALESCE(?, razorpay_signature),
           order_id = ?, order_number = ?, error_code = NULL, error_description = NULL, updated_at = ?
     WHERE id = ?`
  ).run(input.razorpayPaymentId, input.signature, order.id, orderNumber, now, payment.id);

  return { payment: findPaymentByRazorpayOrderId(input.razorpayOrderId)!, order, alreadyProcessed: false };
});

/**
 * Marks a payment as paid and creates the store order from its checkout snapshot.
 * Idempotent: the client verify call, the status check and the webhook may all arrive,
 * in any order, and only one order is ever created. Returns null for unknown Razorpay orders.
 */
export const markPaymentPaid = (input: MarkPaidInput) => markPaymentPaidTx(input);

/** Records a failed attempt. Never downgrades a paid payment (customers may retry and succeed). */
export const markPaymentFailed = (input: {
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
}) => {
  db.prepare(
    `UPDATE payments
       SET status = 'failed', razorpay_payment_id = COALESCE(?, razorpay_payment_id),
           error_code = ?, error_description = ?, updated_at = ?
     WHERE razorpay_order_id = ? AND status != 'paid'`
  ).run(
    input.razorpayPaymentId || null,
    input.errorCode || null,
    input.errorDescription ? String(input.errorDescription).slice(0, 500) : null,
    new Date().toISOString(),
    input.razorpayOrderId
  );
};
