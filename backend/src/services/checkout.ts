/**
 * Server-side checkout validation and pricing.
 *
 * The charge amount sent to Razorpay is always computed here, never taken from
 * the client's totals. The rules mirror the storefront (CheckoutPage / cart store):
 *   - shipping: free from ₹999 subtotal, otherwise ₹99
 *   - GST: 5% of subtotal, rounded to the nearest rupee
 *   - coupon: percentage (capped by maxDiscount) or fixed amount, with a minimum order
 *
 * KNOWN LIMITATION: the product catalog currently lives only in the frontend
 * (Zustand store), so unit prices come from the submitted cart lines. Once the
 * backend owns a products table, look prices up by productId in `normalizeItems`.
 */

export class CheckoutError extends Error {}

export interface CheckoutItem {
  productId: string;
  name: string;
  image?: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  originalPrice?: number;
}

export interface PriceBreakdown {
  subtotal: number;
  shipping: number;
  tax: number;
  discount: number;
  total: number;
  couponCode: string | null;
}

interface CouponRule {
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount?: number;
  expiresAt: string; // inclusive, YYYY-MM-DD
  active: boolean;
}

// Mirrors DEFAULT_COUPONS in frontend/src/store/index.ts. Coupons created from the
// admin dashboard live only in that admin's browser, so customers never see them.
export const COUPONS: CouponRule[] = [
  { code: 'SPORT20', type: 'percentage', value: 20, minOrder: 799, maxDiscount: 500, expiresAt: '2027-12-31', active: true },
  { code: 'WELCOME10', type: 'percentage', value: 10, minOrder: 499, maxDiscount: 300, expiresAt: '2027-12-31', active: true },
  { code: 'FLAT500', type: 'fixed', value: 500, minOrder: 1999, expiresAt: '2027-12-31', active: true },
  { code: 'FREESHIP', type: 'fixed', value: 99, minOrder: 399, expiresAt: '2027-12-31', active: true },
];

export const FREE_SHIPPING_THRESHOLD = 999;
export const SHIPPING_FEE = 99;
export const GST_RATE = 0.05;

const MAX_LINES = 50;
const MAX_QUANTITY = 100;
const MAX_UNIT_PRICE = 1_000_000;

const str = (value: unknown, field: string, maxLength: number, required = true): string => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new CheckoutError(`${field} is required`);
    return '';
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new CheckoutError(`${field} must be a string`);
  }
  const s = String(value).trim();
  if (required && !s) throw new CheckoutError(`${field} is required`);
  if (s.length > maxLength) throw new CheckoutError(`${field} is too long`);
  return s;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Validates and normalizes submitted cart lines. Throws CheckoutError on bad input. */
export const normalizeItems = (raw: unknown): CheckoutItem[] => {
  if (!Array.isArray(raw) || raw.length === 0) throw new CheckoutError('Order items are required');
  if (raw.length > MAX_LINES) throw new CheckoutError(`An order can contain at most ${MAX_LINES} items`);

  return raw.map((entry: any, i) => {
    const label = `items[${i}]`;
    if (!entry || typeof entry !== 'object') throw new CheckoutError(`${label} is invalid`);

    const quantity = Number(entry.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new CheckoutError(`${label}.quantity must be a whole number between 1 and ${MAX_QUANTITY}`);
    }
    const price = Number(entry.price);
    if (!Number.isFinite(price) || price <= 0 || price > MAX_UNIT_PRICE) {
      throw new CheckoutError(`${label}.price is invalid`);
    }
    const originalPrice = Number(entry.originalPrice);

    return {
      productId: str(entry.productId, `${label}.productId`, 100),
      name: str(entry.name, `${label}.name`, 200),
      image: str(entry.image, `${label}.image`, 2000, false) || undefined,
      size: str(entry.size, `${label}.size`, 50),
      color: str(entry.color, `${label}.color`, 50),
      quantity,
      // Kept exactly as submitted so priceOrder reproduces the storefront's arithmetic.
      price,
      originalPrice: Number.isFinite(originalPrice) && originalPrice > 0 ? originalPrice : undefined,
    };
  });
};

export interface CheckoutAddress {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  type?: string;
}

/** Validates the delivery address snapshot stored with the order. */
export const normalizeAddress = (raw: unknown): CheckoutAddress => {
  if (!raw || typeof raw !== 'object') throw new CheckoutError('Delivery address is required');
  const a = raw as Record<string, unknown>;
  return {
    name: str(a.name, 'address.name', 100),
    phone: str(a.phone, 'address.phone', 20),
    line1: str(a.line1, 'address.line1', 200),
    line2: str(a.line2, 'address.line2', 200, false) || undefined,
    city: str(a.city, 'address.city', 100),
    state: str(a.state, 'address.state', 100),
    pincode: str(a.pincode, 'address.pincode', 12),
    country: str(a.country, 'address.country', 60, false) || 'India',
    type: str(a.type, 'address.type', 20, false) || undefined,
  };
};

export interface CheckoutCustomer {
  name?: string;
  email?: string;
  phone?: string;
}

/** Optional contact details (useful for guest checkouts and Razorpay prefill). */
export const normalizeCustomer = (raw: unknown): CheckoutCustomer => {
  const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    name: str(c.name, 'customer.name', 100, false) || undefined,
    email: str(c.email, 'customer.email', 200, false) || undefined,
    phone: str(c.phone, 'customer.phone', 20, false) || undefined,
  };
};

const findCoupon = (code: string, subtotal: number, now: Date): CouponRule => {
  const coupon = COUPONS.find((c) => c.code === code && c.active);
  if (!coupon || now > new Date(`${coupon.expiresAt}T23:59:59.999+05:30`)) {
    throw new CheckoutError(`Coupon "${code}" is invalid or expired`);
  }
  if (subtotal < coupon.minOrder) {
    throw new CheckoutError(`Coupon "${code}" needs a minimum subtotal of ₹${coupon.minOrder}`);
  }
  return coupon;
};

/**
 * Computes the order breakdown in rupees. Throws CheckoutError for an unusable coupon.
 * The arithmetic deliberately follows the storefront step by step (unrounded float subtotal,
 * then Math.round for tax/discount) so fractional prices produce the same paise on both sides.
 */
export const priceOrder = (items: CheckoutItem[], couponCode?: string | null, now = new Date()): PriceBreakdown => {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : SHIPPING_FEE;
  const tax = Math.round(subtotal * GST_RATE);

  let discount = 0;
  const code = couponCode ? String(couponCode).toUpperCase().trim() : '';
  if (code) {
    const coupon = findCoupon(code, subtotal, now);
    if (coupon.type === 'percentage') {
      discount = Math.round((subtotal * coupon.value) / 100);
      if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    } else {
      discount = coupon.value;
    }
  }

  const total = Math.max(0, subtotal + shipping + tax - discount);
  return { subtotal: round2(subtotal), shipping, tax, discount, total: round2(total), couponCode: code || null };
};

/** Rupees → paise, the unit Razorpay expects. */
export const toPaise = (rupees: number): number => Math.round(rupees * 100);
