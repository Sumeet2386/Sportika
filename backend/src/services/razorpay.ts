import crypto from 'crypto';
import Razorpay from 'razorpay';

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string | null;
}

// Values copied verbatim from .env.example are treated as "not configured".
const isPlaceholder = (value: string) => /your_/i.test(value);

/** Reads Razorpay credentials from the environment; null when online payments are disabled. */
export const getRazorpayConfig = (): RazorpayConfig | null => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret || isPlaceholder(keyId) || isPlaceholder(keySecret)) return null;

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  return {
    keyId,
    keySecret,
    webhookSecret: webhookSecret && !isPlaceholder(webhookSecret) ? webhookSecret : null,
  };
};

/** The subset of the Razorpay SDK this app uses (keeps tests free of network calls). */
export interface RazorpayOrdersClient {
  orders: {
    create(params: {
      amount: number;
      currency: string;
      receipt: string;
      payment_capture: boolean;
      notes?: Record<string, string>;
    }): Promise<{ id: string; amount: number | string; currency: string; status?: string }>;
    fetchPayments(orderId: string): Promise<{
      items: Array<{ id: string; order_id?: string | null; amount: number | string; currency: string; status: string }>;
    }>;
  };
}

let testClient: RazorpayOrdersClient | null = null;
let cached: { keyId: string; keySecret: string; client: RazorpayOrdersClient } | null = null;

export const getRazorpayClient = (config: RazorpayConfig): RazorpayOrdersClient => {
  if (testClient) return testClient;
  if (!cached || cached.keyId !== config.keyId || cached.keySecret !== config.keySecret) {
    const sdk = new Razorpay({ key_id: config.keyId, key_secret: config.keySecret });
    cached = { keyId: config.keyId, keySecret: config.keySecret, client: sdk as unknown as RazorpayOrdersClient };
  }
  return cached.client;
};

/** Test hook: replace the SDK client with a stub (pass null to restore). */
export const setRazorpayClientForTests = (client: RazorpayOrdersClient | null) => {
  testClient = client;
};

const hmacHex = (payload: string | Buffer, secret: string) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

const safeEqual = (expected: string, received: unknown): boolean => {
  if (typeof received !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** Checkout handler signature: HMAC-SHA256(`${order_id}|${payment_id}`, key_secret). */
export const verifyPaymentSignature = (
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: unknown,
  keySecret: string
): boolean => safeEqual(hmacHex(`${razorpayOrderId}|${razorpayPaymentId}`, keySecret), signature);

/** Webhook signature: HMAC-SHA256(raw request body, webhook secret). */
export const verifyWebhookSignature = (rawBody: Buffer | string, signature: unknown, webhookSecret: string): boolean =>
  safeEqual(hmacHex(rawBody, webhookSecret), signature);

/** Extracts a loggable message from SDK errors ({ statusCode, error: { code, description } }). */
export const describeRazorpayError = (err: any): string => {
  if (err?.error?.description) return `${err.statusCode ?? ''} ${err.error.code ?? ''}: ${err.error.description}`.trim();
  return err?.message || String(err);
};
