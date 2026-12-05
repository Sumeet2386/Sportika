import crypto from 'crypto';
import db from '../config/database';

export const genId = (): string => crypto.randomUUID();

const randomOrderNumber = (): string => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomInt(0, 10000).toString().padStart(4, '0');
  return `SPT-${date}-${rand}`;
};

/** Generates an order number not yet used by any order or pending payment. */
export const generateOrderNumber = (): string => {
  const taken = db.prepare(
    `SELECT 1 FROM orders WHERE order_number = ? UNION SELECT 1 FROM payments WHERE order_number = ?`
  );
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = randomOrderNumber();
    if (!taken.get(candidate, candidate)) return candidate;
  }
  // Practically unreachable; fall back to a longer, collision-free suffix.
  return `SPT-${Date.now()}-${crypto.randomInt(0, 10000).toString().padStart(4, '0')}`;
};

export interface TrackingEntry {
  status: string;
  label: string;
  description: string;
  timestamp: string;
  completed: boolean;
}

export interface NewOrderRecord {
  orderNumber?: string;
  userId: string | null;
  items: unknown[];
  address: unknown;
  payment: Record<string, unknown>;
  status: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  couponCode?: string | null;
  couponDiscount?: number;
  notes?: string | null;
  tracking: TrackingEntry[];
}

/** Inserts an order row and returns it in API (parsed JSON) form. */
export const insertOrder = (record: NewOrderRecord) => {
  const orderId = genId();
  const orderNumber = record.orderNumber || generateOrderNumber();
  const now = new Date().toISOString();
  const expectedDelivery = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  db.prepare(
    `INSERT INTO orders (id, order_number, user_id, items, address, payment, status, subtotal, discount, shipping, tax, total, coupon_code, coupon_discount, notes, tracking, expected_delivery, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    orderId, orderNumber, record.userId,
    JSON.stringify(record.items),
    JSON.stringify(record.address),
    JSON.stringify(record.payment),
    record.status,
    record.subtotal, record.discount, record.shipping, record.tax, record.total,
    record.couponCode || null, record.couponDiscount || 0,
    record.notes || null, JSON.stringify(record.tracking), expectedDelivery, now, now
  );

  return getOrderById(orderId)!;
};

export const parseOrderRow = (order: any) => ({
  ...order,
  items: JSON.parse(order.items || '[]'),
  address: JSON.parse(order.address || '{}'),
  payment: JSON.parse(order.payment || '{}'),
  tracking: JSON.parse(order.tracking || '[]'),
});

export const getOrderById = (id: string) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  return row ? parseOrderRow(row) : null;
};
