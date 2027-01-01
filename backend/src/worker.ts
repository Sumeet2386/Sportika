/// <reference types="@cloudflare/workers-types" />

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET?: string;
  JWT_REFRESH_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  ADMIN_EMAIL?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  GOOGLE_SHEETS_WEBHOOK_URL?: string;
  MAINTENANCE_MODE?: string;
}

interface AuthUser {
  id: string;
  email: string;
  role: string;
}

const ADMIN_EMAILS = new Set(['rohanpawar4046@gmail.com', 'admin@sportika.in', 'rukeshpawar62@gmail.com']);
const FREE_SHIPPING_THRESHOLD = 999;
const SHIPPING_FEE = 99;
const GST_RATE = 0.05;

const COUPONS = [
  { code: 'SPORT20', type: 'percentage' as const, value: 20, minOrder: 799, maxDiscount: 500, expiresAt: '2027-12-31', active: true },
  { code: 'WELCOME10', type: 'percentage' as const, value: 10, minOrder: 499, maxDiscount: 300, expiresAt: '2027-12-31', active: true },
  { code: 'FLAT500', type: 'fixed' as const, value: 500, minOrder: 1999, expiresAt: '2027-12-31', active: true },
  { code: 'FREESHIP', type: 'fixed' as const, value: 99, minOrder: 399, expiresAt: '2027-12-31', active: true },
];

const ALLOWED_ORIGINS = new Set([
  'https://sportika.in',
  'https://www.sportika.in',
  'https://sportika.sportika-rohan.workers.dev',
  'http://localhost:5173',
]);

function withSecurityHeaders(res: Response, isApi = false): Response {
  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  headers.set('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=(self "https://checkout.razorpay.com")');
  headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://accounts.google.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https:",
      "connect-src 'self' https://utygwkhzivinvvdkntqn.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com https://accounts.google.com https://www.googleapis.com https://nominatim.openstreetmap.org",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com https://accounts.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  if (isApi) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    headers.set('Pragma', 'no-cache');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const errJson = (message: string, status = 400, extra?: Record<string, unknown>) =>
  json({ success: false, message, ...extra }, status);

const genId = () => crypto.randomUUID();

const toBase64Url = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (str: string): Uint8Array => {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds: number): Promise<string> {
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify({ ...payload, exp })));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`)));
  return `${header}.${body}.${toBase64Url(sig)}`;
}

async function verifyJwt(token: string, secret: string): Promise<Record<string, unknown> | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), new TextEncoder().encode(`${header}.${body}`));
  if (!ok) return null;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
  if (typeof payload.exp === 'number' && payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return `pbkdf2:${toBase64Url(salt)}:${toBase64Url(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored.startsWith('pbkdf2:')) return false;
  const [, saltB64, hashB64] = stored.split(':');
  if (!saltB64 || !hashB64) return false;
  const salt = fromBase64Url(saltB64);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  const computed = toBase64Url(new Uint8Array(bits));
  return computed === hashB64;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getAuthUser(req: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !env.JWT_SECRET) return null;
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload || typeof payload.id !== 'string') return null;
  const user = await env.DB.prepare('SELECT id, email, role FROM users WHERE id = ?').bind(payload.id).first<AuthUser>();
  return user || null;
}

async function getAddresses(db: D1Database, userId: string) {
  const { results } = await db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at ASC').bind(userId).all();
  return results.map((a: any) => ({ ...a, isDefault: Boolean(a.is_default) }));
}

async function sendResendOtp(env: Env, toEmail: string, otp: string, userName = 'Valued Athlete', type = 'registration') {
  if (!env.RESEND_API_KEY) return;
  const from = env.RESEND_FROM || 'Sportika Official <noreply@sportika.in>';
  const adminEmail = env.ADMIN_EMAIL || 'rohanpawar4046@gmail.com';
  const title = type === 'reset_password' ? 'Reset Your Sportika Password' : 'Verify Your Sportika Account';
  const subject = type === 'reset_password'
    ? `🔐 ${otp} is your Sportika password reset code`
    : `🔐 ${otp} is your Sportika verification code`;
  const intro = type === 'reset_password'
    ? 'We received a request to reset your Sportika password. Enter this 6-digit verification code to set a new password:'
    : 'Your 6-digit verification code is:';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [toEmail],
        reply_to: adminEmail,
        subject,
        html: `<div style="font-family:sans-serif;padding:24px;background:#0F172A;color:#fff;border-radius:12px;"><h2>${title}</h2><p>Hello ${escapeHtml(userName)}, ${intro}</p><h1 style="letter-spacing:8px;color:#FF6B35;">${escapeHtml(otp)}</h1><p>Valid for 10 minutes. If you did not request this, you can safely ignore this email.</p></div>`,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.error('Resend OTP failed:', res.status, txt);
    }
  } catch (err) {
    console.error('Resend OTP error:', err);
  }
}

function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function sendOrderInvoiceEmail(
  env: Env,
  ctx: ExecutionContext | undefined,
  params: {
    toEmail: string;
    customerName: string;
    orderNumber: string;
    items: any[];
    address: any;
    paymentMethod: string;
    paymentId?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    tax: number;
    total: number;
    createdAt: string;
  }
) {
  if (!env.RESEND_API_KEY || !params.toEmail) return;
  const from = env.RESEND_FROM || 'Sportika Official <noreply@sportika.in>';
  const adminEmail = env.ADMIN_EMAIL || 'rohanpawar4046@gmail.com';
  const rowsHtml = (params.items || [])
    .map(
      (it) =>
        `<tr>
          <td style="padding:10px 8px;border-bottom:1px solid #E2E8F0;">${escapeHtml(it.name)}<br><span style="color:#64748B;font-size:12px;">Size: ${escapeHtml(it.size)} · Color: ${escapeHtml(it.color)}</span></td>
          <td style="padding:10px 8px;border-bottom:1px solid #E2E8F0;text-align:center;">${Number(it.quantity)}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #E2E8F0;text-align:right;">₹${(Number(it.price) * Number(it.quantity)).toLocaleString('en-IN')}</td>
        </tr>`
    )
    .join('');

  const addrText = params.address
    ? `${escapeHtml(params.address.name)}<br>${escapeHtml(params.address.line1)}${params.address.line2 ? ', ' + escapeHtml(params.address.line2) : ''}<br>${escapeHtml(params.address.city)}, ${escapeHtml(params.address.state)} - ${escapeHtml(params.address.pincode)}<br>Phone: ${escapeHtml(params.address.phone)}`
    : '';

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#F8FAFF;font-family:Arial,sans-serif;color:#0F172A;">
    <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
      <div style="background:linear-gradient(135deg,#0A1128,#1565C0);padding:28px;color:#FFFFFF;">
        <div style="font-size:24px;font-weight:900;letter-spacing:1px;">SPORTI<span style="color:#FF6B35;">KA</span></div>
        <div style="font-size:13px;opacity:0.85;margin-top:4px;">Tax Invoice &amp; Order Confirmation</div>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 16px;">Hi <strong>${escapeHtml(params.customerName)}</strong>, thank you for your order!</p>
        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:20px;font-size:13px;">
          <strong>Invoice / Order #:</strong> ${escapeHtml(params.orderNumber)}<br>
          <strong>Date:</strong> ${escapeHtml(params.createdAt.slice(0, 10))}<br>
          <strong>Payment:</strong> ${escapeHtml(params.paymentMethod.toUpperCase())}${params.paymentId ? ` (${escapeHtml(params.paymentId)})` : ''}
        </div>
        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;margin-bottom:20px;">
          <thead>
            <tr style="background:#F1F5F9;text-align:left;">
              <th style="padding:10px 8px;">Item</th>
              <th style="padding:10px 8px;text-align:center;">Qty</th>
              <th style="padding:10px 8px;text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="border-top:2px solid #E2E8F0;padding-top:12px;font-size:14px;">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Subtotal:</span><span>₹${params.subtotal.toLocaleString('en-IN')}</span></div>
          ${params.discount > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#16A34A;"><span>Discount:</span><span>-₹${params.discount.toLocaleString('en-IN')}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Shipping:</span><span>${params.shipping === 0 ? 'FREE' : '₹' + params.shipping}</span></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>GST (5%):</span><span>₹${params.tax.toLocaleString('en-IN')}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:800;margin-top:10px;color:#0F172A;"><span>Total:</span><span>₹${params.total.toLocaleString('en-IN')}</span></div>
        </div>
        ${addrText ? `<div style="margin-top:22px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:13px;color:#475569;"><strong>Delivery Address:</strong><br>${addrText}</div>` : ''}
        <div style="margin-top:22px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;text-align:center;">
          <div style="font-size:13px;font-weight:700;color:#0F172A;margin-bottom:4px;">Track Your Shipment</div>
          <div style="font-size:12px;color:#64748B;margin-bottom:12px;">Tracking ID: <strong>${escapeHtml(params.orderNumber)}</strong> · Status: Order Placed</div>
          <a href="https://sportika.in/orders" style="display:inline-block;background:#FF6B35;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:10px 22px;border-radius:8px;">Track Shipment</a>
        </div>
        <p style="margin-top:24px;font-size:12px;color:#64748B;">Need help? Visit <a href="https://sportika.in/support">sportika.in/support</a> or reply to this email.</p>
      </div>
    </div>
  </body></html>`;

  const req = fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [params.toEmail],
      bcc: [adminEmail],
      reply_to: adminEmail,
      subject: `Sportika Invoice & Tracking #${params.orderNumber} — ₹${params.total.toLocaleString('en-IN')}`,
      html,
    }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        console.error('Resend invoice email failed:', res.status, txt);
      }
    })
    .catch((err) => console.error('Resend invoice email error:', err));
  if (ctx) ctx.waitUntil(req);
}

async function syncToGoogleSheet(env: Env, ctx: ExecutionContext | undefined, payload: { type: 'user' | 'order'; data: Record<string, unknown> }) {
  if (!env.GOOGLE_SHEETS_WEBHOOK_URL) return;
  const req = fetch(env.GOOGLE_SHEETS_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
  if (ctx) ctx.waitUntil(req);
}

async function syncUserRowToSheet(env: Env, ctx: ExecutionContext | undefined, userId: string, fallbackAddress?: any) {
  if (!env.GOOGLE_SHEETS_WEBHOOK_URL) return;
  const user = await env.DB.prepare('SELECT id, name, email, phone, role, email_verified, created_at FROM users WHERE id = ?').bind(userId).first<any>();
  if (!user) return;
  const stats = await env.DB.prepare("SELECT COUNT(*) as order_count, COALESCE(SUM(total), 0) as total_spent FROM orders WHERE user_id = ? AND status != 'cancelled'").bind(userId).first<any>();
  const addresses = await getAddresses(env.DB, userId);
  const defAddr = addresses.find((a: any) => a.isDefault) || addresses[0] || fallbackAddress;
  await syncToGoogleSheet(env, ctx, {
    type: 'user',
    data: {
      ...user,
      phone: user.phone || defAddr?.phone || '',
      address: defAddr ? `${defAddr.line1}${defAddr.line2 ? ', ' + defAddr.line2 : ''}` : '',
      city: defAddr?.city || '',
      state: defAddr?.state || '',
      pincode: defAddr?.pincode || '',
      order_count: Number(stats?.order_count || 0),
      total_spent: Number(stats?.total_spent || 0),
    },
  });
}

async function priceOrder(db: D1Database, items: any[], couponCode?: string | null) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new Error('Invalid order items');
  }
  let subtotal = 0;
  for (const item of items) {
    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      throw new Error('Invalid item quantity');
    }
    let unitPrice = Number(item?.price);
    const prodId = item?.productId || item?.product?.id;
    if (prodId) {
      const dbProd = await db.prepare('SELECT price FROM products WHERE id = ?').bind(String(prodId)).first<any>();
      if (dbProd && Number.isFinite(Number(dbProd.price)) && Number(dbProd.price) > 0) {
        unitPrice = Number(dbProd.price);
        item.price = unitPrice;
      }
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice > 1_000_000) {
      throw new Error('Invalid item price');
    }
    subtotal += unitPrice * qty;
  }
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : SHIPPING_FEE;
  const tax = Math.round(subtotal * GST_RATE);
  let discount = 0;
  const code = couponCode ? String(couponCode).toUpperCase().trim() : '';
  if (code) {
    const dbCoupon = await db.prepare('SELECT * FROM coupons WHERE UPPER(code) = ?').bind(code).first<any>();
    let coupon: any = null;
    if (dbCoupon) {
      if (!dbCoupon.active) throw new Error(`Coupon "${code}" is currently inactive`);
      if (dbCoupon.expires_at && new Date(dbCoupon.expires_at).getTime() < Date.now()) {
        throw new Error(`Coupon "${code}" has expired`);
      }
      if (dbCoupon.usage_limit != null && Number(dbCoupon.used_count || 0) >= Number(dbCoupon.usage_limit)) {
        throw new Error(`Coupon "${code}" has reached its usage limit`);
      }
      coupon = {
        code: dbCoupon.code,
        type: dbCoupon.type,
        value: Number(dbCoupon.value),
        minOrder: Number(dbCoupon.min_order || 0),
        maxDiscount: dbCoupon.max_discount != null ? Number(dbCoupon.max_discount) : undefined,
      };
    } else {
      const anyDbCoupons = await db.prepare('SELECT COUNT(*) as cnt FROM coupons').first<any>();
      if (!anyDbCoupons || Number(anyDbCoupons.cnt) === 0) {
        coupon = COUPONS.find((c) => c.code === code && c.active);
      }
    }
    if (!coupon) throw new Error(`Coupon "${code}" is invalid or expired`);
    if (subtotal < coupon.minOrder) throw new Error(`Coupon "${code}" needs a minimum subtotal of ₹${coupon.minOrder}`);
    discount = coupon.type === 'percentage' ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  }
  const total = Math.max(0, subtotal + shipping + tax - discount);
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    shipping,
    tax,
    discount,
    total: Math.round(total * 100) / 100,
    couponCode: code || null,
  };
}

async function decrementD1ProductStock(db: D1Database, items: any[], couponCode?: string | null) {
  for (const item of items || []) {
    const prodId = item?.productId || item?.product?.id;
    const qty = Math.max(1, Number(item?.quantity) || 1);
    if (!prodId) continue;
    await db.prepare('UPDATE products SET stock = MAX(0, stock - ?), sold = sold + ?, updated_at = ? WHERE id = ?')
      .bind(qty, qty, new Date().toISOString(), String(prodId)).run();
  }
  if (couponCode) {
    await db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?')
      .bind(String(couponCode).toUpperCase().trim()).run();
  }
}

async function finalizeVerifiedPaymentOrder(
  env: Env,
  ctx: ExecutionContext | undefined,
  payment: any,
  razorpayOrderId: string,
  razorpayPaymentId: string
) {
  const snap = JSON.parse(payment.checkout);
  const orderId = genId();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO orders (id, order_number, user_id, items, address, payment, status, subtotal, discount, shipping, tax, total, coupon_code, coupon_discount, tracking, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    orderId, payment.order_number, payment.user_id, JSON.stringify(snap.items), JSON.stringify(snap.address),
    JSON.stringify({ method: snap.method, status: 'paid', amount: snap.breakdown.total, razorpayOrderId, razorpayPaymentId, paidAt: now }),
    snap.breakdown.subtotal, snap.breakdown.discount, snap.breakdown.shipping, snap.breakdown.tax, snap.breakdown.total,
    snap.breakdown.couponCode, snap.breakdown.discount,
    JSON.stringify([{ status: 'confirmed', label: 'Order Confirmed', description: `Paid via Razorpay (${razorpayPaymentId})`, timestamp: now, completed: true }]),
    now, now
  ).run();
  await env.DB.prepare('UPDATE payments SET order_id = ? WHERE id = ?').bind(orderId, payment.id).run();
  await decrementD1ProductStock(env.DB, snap.items, snap.breakdown.couponCode);

  const userRow = payment.user_id
    ? await env.DB.prepare('SELECT name, email FROM users WHERE id = ?').bind(payment.user_id).first<any>()
    : null;
  const customerEmail = snap.customer?.email || userRow?.email || '';
  const customerName = snap.customer?.name || snap.address?.name || userRow?.name || 'Valued Athlete';

  if (payment.user_id) {
    await syncUserRowToSheet(env, ctx, payment.user_id, snap.address);
  }
  await syncToGoogleSheet(env, ctx, {
    type: 'order',
    data: {
      order_number: payment.order_number,
      user_id: payment.user_id || '',
      customer_name: customerName,
      customer_email: customerEmail,
      items_summary: (snap.items || []).map((it: any) => `${it.name} x${it.quantity}`).join('; '),
      subtotal: snap.breakdown.subtotal,
      discount: snap.breakdown.discount,
      shipping: snap.breakdown.shipping,
      tax: snap.breakdown.tax,
      total: snap.breakdown.total,
      created_at: now,
    },
  });
  if (customerEmail) {
    await sendOrderInvoiceEmail(env, ctx, {
      toEmail: customerEmail,
      customerName,
      orderNumber: payment.order_number,
      items: snap.items,
      address: snap.address,
      paymentMethod: snap.method,
      paymentId: razorpayPaymentId,
      subtotal: snap.breakdown.subtotal,
      discount: snap.breakdown.discount,
      shipping: snap.breakdown.shipping,
      tax: snap.breakdown.tax,
      total: snap.breakdown.total,
      createdAt: now,
    });
  }
  return orderId;
}

const generateOrderNumber = () => `SPT-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

async function handleApi(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const jwtSecret = env.JWT_SECRET;
  const refreshSecret = env.JWT_REFRESH_SECRET || env.JWT_SECRET;
  if (!jwtSecret || !refreshSecret) {
    return errJson('Server authentication configuration error', 500);
  }

  const makeTokens = async (user: { id: string; email: string; role: string }) => ({
    token: await signJwt({ id: user.id, email: user.email, role: user.role }, jwtSecret, 7 * 86400),
    refreshToken: await signJwt({ id: user.id }, refreshSecret, 30 * 86400),
  });

  const body = async <T = any>(): Promise<T> => {
    try {
      return (await req.json()) as T;
    } catch {
      return {} as T;
    }
  };

  // Enforce max body size (1 MB) on API requests
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > 1_048_576) {
    return errJson('Request payload too large', 413);
  }

  // Origin check for state-changing API calls (excluding external webhooks)
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && path !== '/api/payment/webhook') {
    const origin = req.headers.get('origin');
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return errJson('Forbidden origin', 403);
    }
  }

  // Health
  if ((method === 'GET' || method === 'HEAD') && path === '/api/health') {
    return json({ success: true, message: 'Sportika API is running on Cloudflare Workers + D1', timestamp: new Date().toISOString() });
  }

  // Auto-detect approximate or reverse-geocoded location via Nominatim + Cloudflare request.cf
  if (method === 'GET' && path === '/api/location/detect') {
    const lat = url.searchParams.get('lat');
    const lon = url.searchParams.get('lon');
    if (lat && lon) {
      try {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&addressdetails=1`,
          { headers: { 'User-Agent': 'SportikaApp/1.0 (https://sportika.in)', Accept: 'application/json' } }
        );
        if (nomRes.ok) {
          const data: any = await nomRes.json();
          const addr = data?.address || {};
          const line1 = [addr.house_number, addr.building, addr.road].filter(Boolean).join(', ');
          const line2 = [addr.suburb || addr.neighbourhood || addr.quarter, addr.city_district].filter(Boolean).join(', ');
          const city = addr.city || addr.town || addr.village || addr.state_district || '';
          const state = addr.state || '';
          const pincode = addr.postcode ? String(addr.postcode).replace(/\s+/g, '').slice(0, 6) : '';
          if (city || state || pincode) {
            return json({ success: true, data: { line1, line2, city, state, pincode } });
          }
        }
      } catch {
        // Fall through to Cloudflare request.cf
      }
    }

    const cf = (req as any).cf || {};
    const city = typeof cf.city === 'string' ? cf.city : '';
    const state = typeof cf.region === 'string' ? cf.region : '';
    const pincode = typeof cf.postalCode === 'string' ? cf.postalCode.replace(/\s+/g, '').slice(0, 6) : '';
    if (city || state || pincode) {
      return json({ success: true, data: { line1: '', line2: '', city, state, pincode } });
    }
    return errJson('Could not detect location', 404);
  }

  // Support Inquiry -> Resend to ADMIN_EMAIL
  if (method === 'POST' && path === '/api/support') {
    const { name, email, phone, subject, message } = await body();
    if (!name || !email || !message) {
      return errJson('Name, email, and message are required', 400);
    }
    if (env.RESEND_API_KEY) {
      const from = env.RESEND_FROM || 'Sportika Official <noreply@sportika.in>';
      const adminEmail = env.ADMIN_EMAIL || 'rohanpawar4046@gmail.com';
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [adminEmail],
          reply_to: String(email).trim(),
          subject: `[Sportika Support] ${subject || 'Customer Inquiry'} — ${name}`,
          html: `<div style="font-family:sans-serif;padding:20px;"><h3>New Support Message</h3><p><strong>Name:</strong> ${escapeHtml(name)}<br><strong>Email:</strong> ${escapeHtml(email)}<br><strong>Phone:</strong> ${escapeHtml(phone || 'N/A')}<br><strong>Subject:</strong> ${escapeHtml(subject || 'General')}</p><p style="white-space:pre-wrap;background:#F8FAFC;padding:12px;border-radius:8px;">${escapeHtml(message)}</p></div>`,
        }),
      }).catch(() => {});
    }
    return json({ success: true, message: 'Your support request has been received! We will reply shortly.' });
  }

  // ── AUTH ──
  if (method === 'POST' && path === '/api/auth/register') {
    const { name, email, password, phone } = await body();
    if (!name || !email || !password || String(password).length < 6) {
      return errJson('Name, valid email, and password (6+ chars) are required', 400);
    }
    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(cleanEmail).first();
    if (existing) return errJson('An account with this email already exists.', 409);

    const id = genId();
    const now = new Date().toISOString();
    const role = ADMIN_EMAILS.has(cleanEmail) ? 'admin' : 'customer';
    const pwHash = await hashPassword(String(password));
    await env.DB.prepare(
      'INSERT INTO users (id, name, email, password_hash, phone, role, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)'
    ).bind(id, String(name).trim(), cleanEmail, pwHash, phone || null, role, now, now).run();

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await env.DB.prepare('INSERT OR REPLACE INTO otps (email, code, expires_at) VALUES (?, ?, ?)').bind(cleanEmail, otp, Date.now() + 600000).run();
    await sendResendOtp(env, cleanEmail, otp, String(name), 'registration');

    const user = await env.DB.prepare('SELECT id, name, email, phone, avatar, role, email_verified, created_at FROM users WHERE id = ?').bind(id).first<any>();
    const tokens = await makeTokens(user);
    await syncToGoogleSheet(env, ctx, { type: 'user', data: { ...user, order_count: 0, total_spent: 0 } });
    return json({ success: true, message: `Welcome to Sportika, ${String(name).split(' ')[0]}!`, data: { user: { ...user, addresses: [] }, ...tokens } }, 201);
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const { email, password } = await body();
    if (!email || !password) return errJson('Invalid email or password', 400);
    const cleanEmail = String(email).toLowerCase().trim();
    const user = await env.DB.prepare('SELECT id, name, email, phone, password_hash, role, avatar, created_at FROM users WHERE email = ?').bind(cleanEmail).first<any>();
    if (!user) return errJson('Invalid email or password', 401);

    const isValid = await verifyPassword(String(password), user.password_hash);
    if (!isValid) return errJson('Invalid email or password', 401);

    const { password_hash: _, ...safeUser } = user;
    const addresses = await getAddresses(env.DB, user.id);
    const tokens = await makeTokens(user);
    return json({ success: true, message: 'Login successful!', data: { user: { ...safeUser, addresses }, ...tokens } });
  }

  if (method === 'POST' && path === '/api/auth/google') {
    let { email, name, avatar, credential, accessToken } = await body();
    if (credential) {
      const tr = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (!tr.ok) return errJson('Invalid Google ID token', 401);
      const p = (await tr.json()) as any;
      if (env.GOOGLE_CLIENT_ID && p.aud !== env.GOOGLE_CLIENT_ID) return errJson('Google token audience mismatch', 401);
      if (!p.email || p.email_verified === 'false') return errJson('Google email not verified', 401);
      email = p.email;
      name = p.name || name;
      avatar = p.picture || avatar;
    } else if (accessToken) {
      const ur = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!ur.ok) return errJson('Invalid Google access token', 401);
      const p = (await ur.json()) as any;
      if (!p.email || p.email_verified === false) return errJson('Google email not verified', 401);
      email = p.email;
      name = p.name || name;
      avatar = p.picture || avatar;
    } else if (env.GOOGLE_CLIENT_ID) {
      return errJson('Google OAuth token is required', 400);
    }

    if (!email) return errJson('Google account email is required', 400);
    const cleanEmail = String(email).toLowerCase().trim();
    let user = await env.DB.prepare('SELECT id, name, email, phone, role, avatar, email_verified, created_at FROM users WHERE email = ?').bind(cleanEmail).first<any>();

    if (!user) {
      const id = genId();
      const now = new Date().toISOString();
      const displayName = name || cleanEmail.split('@')[0];
      const userAvatar = avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}`;
      const role = ADMIN_EMAILS.has(cleanEmail) ? 'admin' : 'customer';
      await env.DB.prepare(
        'INSERT INTO users (id, name, email, password_hash, phone, role, avatar, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?, 1, ?, ?)'
      ).bind(id, displayName, cleanEmail, 'google_oauth_verified', role, userAvatar, now, now).run();
      user = await env.DB.prepare('SELECT id, name, email, phone, role, avatar, email_verified, created_at FROM users WHERE id = ?').bind(id).first<any>();
    } else {
      const role = ADMIN_EMAILS.has(cleanEmail) ? 'admin' : user.role;
      await env.DB.prepare('UPDATE users SET email_verified = 1, role = ?, avatar = COALESCE(?, avatar), updated_at = ? WHERE id = ?')
        .bind(role, avatar || null, new Date().toISOString(), user.id).run();
      user.role = role;
      user.email_verified = 1;
    }

    const addresses = await getAddresses(env.DB, user.id);
    const tokens = await makeTokens(user);
    const defAddr = addresses.find((a: any) => a.isDefault) || addresses[0];
    await syncToGoogleSheet(env, ctx, {
      type: 'user',
      data: {
        ...user,
        address: defAddr ? `${defAddr.line1}${defAddr.line2 ? ', ' + defAddr.line2 : ''}` : '',
        city: defAddr?.city || '',
        state: defAddr?.state || '',
        pincode: defAddr?.pincode || '',
      },
    });
    return json({ success: true, message: `Signed in with Google as ${user.name}!`, data: { user: { ...user, addresses }, ...tokens } });
  }

  if (method === 'POST' && path === '/api/auth/send-otp') {
    const { email } = await body();
    if (!email) return errJson('Email address is required', 400);
    const cleanEmail = String(email).toLowerCase().trim();
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    await env.DB.prepare('INSERT OR REPLACE INTO otps (email, code, expires_at, attempts) VALUES (?, ?, ?, 0)').bind(cleanEmail, code, Date.now() + 600000).run();
    await sendResendOtp(env, cleanEmail, code, cleanEmail.split('@')[0], 'login');
    return json({ success: true, message: `Verification code sent to ${cleanEmail}` });
  }

  if (method === 'POST' && path === '/api/auth/verify-otp') {
    const { email, code } = await body();
    if (!email || !code) return errJson('Email and verification code are required', 400);
    const cleanEmail = String(email).toLowerCase().trim();
    const stored = await env.DB.prepare('SELECT * FROM otps WHERE email = ?').bind(cleanEmail).first<any>();
    if (!stored || Date.now() > Number(stored.expires_at)) {
      if (stored) await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();
      return errJson('Invalid or expired verification code', 400);
    }
    if (stored.code !== String(code).trim()) {
      const nextAttempts = Number(stored.attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();
        return errJson('Too many invalid attempts. Please request a new verification code.', 429);
      }
      await env.DB.prepare('UPDATE otps SET attempts = ? WHERE email = ?').bind(nextAttempts, cleanEmail).run();
      return errJson('Invalid or expired verification code', 400);
    }
    await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();
    await env.DB.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE email = ?').bind(new Date().toISOString(), cleanEmail).run();
    const user = await env.DB.prepare('SELECT id, name, email, phone, avatar, role, email_verified, created_at FROM users WHERE email = ?').bind(cleanEmail).first<any>();
    if (!user) return json({ success: true, message: 'Email verified!' });
    const addresses = await getAddresses(env.DB, user.id);
    const tokens = await makeTokens(user);
    return json({ success: true, message: 'Email successfully verified!', data: { user: { ...user, addresses }, ...tokens } });
  }

  if (method === 'POST' && path === '/api/auth/forgot-password') {
    const { email } = await body();
    if (!email || !String(email).includes('@')) return errJson('Valid email is required', 400);
    const cleanEmail = String(email).toLowerCase().trim();
    const user = await env.DB.prepare('SELECT id, name, email FROM users WHERE email = ?').bind(cleanEmail).first<any>();
    if (!user) return errJson('No account found with this email address. Please register.', 404);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    await env.DB.prepare('INSERT OR REPLACE INTO otps (email, code, expires_at, attempts) VALUES (?, ?, ?, 0)').bind(cleanEmail, code, Date.now() + 600000).run();
    await sendResendOtp(env, cleanEmail, code, user.name || cleanEmail.split('@')[0], 'reset_password');
    return json({ success: true, message: `A 6-digit password reset code has been sent to ${cleanEmail}` });
  }

  if (method === 'POST' && path === '/api/auth/reset-password') {
    const { email, code, newPassword } = await body();
    if (!email || !code || !newPassword || String(newPassword).length < 6) {
      return errJson('Valid email, 6-digit reset code, and new password (6+ chars) are required', 400);
    }
    const cleanEmail = String(email).toLowerCase().trim();
    const stored = await env.DB.prepare('SELECT * FROM otps WHERE email = ?').bind(cleanEmail).first<any>();
    if (!stored) return errJson('Reset code expired or not requested. Please request a new code.', 400);
    if (Date.now() > Number(stored.expires_at)) {
      await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();
      return errJson('Reset code has expired. Please request a new code.', 400);
    }
    if (stored.code !== String(code).trim()) {
      const nextAttempts = Number(stored.attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();
        return errJson('Too many failed attempts. Please request a new reset code.', 429);
      }
      await env.DB.prepare('UPDATE otps SET attempts = ? WHERE email = ?').bind(nextAttempts, cleanEmail).run();
      return errJson('Invalid verification code. Please check and try again.', 400);
    }
    const user = await env.DB.prepare('SELECT id, name, email, phone, avatar, role FROM users WHERE email = ?').bind(cleanEmail).first<any>();
    if (!user) return errJson('User not found', 404);

    const pwHash = await hashPassword(String(newPassword));
    await env.DB.prepare('UPDATE users SET password_hash = ?, email_verified = 1, updated_at = ? WHERE email = ?')
      .bind(pwHash, new Date().toISOString(), cleanEmail).run();
    await env.DB.prepare('DELETE FROM otps WHERE email = ?').bind(cleanEmail).run();

    const addresses = await getAddresses(env.DB, user.id);
    const tokens = await makeTokens(user);
    return json({
      success: true,
      message: 'Password reset successful! Logging you in...',
      data: { user: { ...user, addresses, email_verified: 1 }, ...tokens },
    });
  }

  if (method === 'GET' && (path === '/api/auth/me' || path === '/api/users/profile')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const user = await env.DB.prepare('SELECT id, name, email, phone, avatar, role, created_at FROM users WHERE id = ?').bind(authUser.id).first<any>();
    const addresses = await getAddresses(env.DB, authUser.id);
    return json({ success: true, data: { ...user, addresses } });
  }

  if (method === 'PUT' && (path === '/api/auth/profile' || path === '/api/users/profile')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const { name, phone, avatar } = await body();
    await env.DB.prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone), avatar = COALESCE(?, avatar), updated_at = ? WHERE id = ?')
      .bind(name || null, phone || null, avatar || null, new Date().toISOString(), authUser.id).run();
    const updated = await env.DB.prepare('SELECT id, name, email, phone, avatar, role, created_at FROM users WHERE id = ?').bind(authUser.id).first<any>();
    const addresses = await getAddresses(env.DB, authUser.id);
    await syncUserRowToSheet(env, ctx, authUser.id);
    return json({ success: true, message: 'Profile updated!', data: { ...updated, addresses } });
  }

  if (method === 'PUT' && (path === '/api/auth/password' || path === '/api/users/password')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const { currentPassword, newPassword } = await body();
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return errJson('Current password and new password (6+ chars) are required', 400);
    }
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(authUser.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(String(currentPassword), row.password_hash))) {
      return errJson('Current password is incorrect', 400);
    }
    const newHash = await hashPassword(String(newPassword));
    await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(newHash, new Date().toISOString(), authUser.id).run();
    return json({ success: true, message: 'Password changed successfully!' });
  }

  if (method === 'POST' && (path === '/api/auth/addresses' || path === '/api/users/addresses')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const { name, phone, line1, line2, city, state, pincode, country, isDefault, type } = await body();
    if (isDefault) await env.DB.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').bind(authUser.id).run();
    const id = genId();
    await env.DB.prepare(
      'INSERT INTO addresses (id, user_id, name, phone, line1, line2, city, state, pincode, country, is_default, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(id, authUser.id, name, phone, line1, line2 || null, city, state, pincode, country || 'India', isDefault ? 1 : 0, type || 'home').run();
    const addr = await env.DB.prepare('SELECT * FROM addresses WHERE id = ?').bind(id).first<any>();
    await syncUserRowToSheet(env, ctx, authUser.id);
    return json({ success: true, message: 'Address added!', data: { ...addr, isDefault: Boolean(addr.is_default) } }, 201);
  }

  if (method === 'DELETE' && (path.startsWith('/api/auth/addresses/') || path.startsWith('/api/users/addresses/'))) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const id = path.split('/').pop()!;
    await env.DB.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').bind(id, authUser.id).run();
    return json({ success: true, message: 'Address removed' });
  }

  // ── CART ──
  if (path.startsWith('/api/cart')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const fetchCart = async () => {
      const { results } = await env.DB.prepare('SELECT * FROM cart_items WHERE user_id = ? ORDER BY created_at ASC').bind(authUser.id).all();
      return results.map((r: any) => ({
        id: r.id, productId: r.product_id, size: r.size, color: r.color, quantity: r.quantity, price: r.price,
        product: JSON.parse(r.product_data || '{}'),
      }));
    };

    if (method === 'GET' && path === '/api/cart') return json({ success: true, data: await fetchCart() });
    if (method === 'DELETE' && path === '/api/cart') {
      await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ?').bind(authUser.id).run();
      return json({ success: true, message: 'Cart cleared', data: [] });
    }
    if (method === 'POST' && path === '/api/cart') {
      const { productId, product, size = 'M', color = 'Standard', quantity = 1, price } = await body();
      await env.DB.prepare(
        `INSERT INTO cart_items (user_id, product_id, size, color, quantity, price, product_data) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, product_id, size, color) DO UPDATE SET quantity = quantity + excluded.quantity, price = excluded.price, product_data = excluded.product_data, updated_at = datetime('now')`
      ).bind(authUser.id, productId, size, color, quantity, price || product?.price || 0, JSON.stringify(product || {})).run();
      return json({ success: true, message: 'Item added to cart', data: await fetchCart() });
    }
    if (method === 'PUT' && path === '/api/cart/quantity') {
      const { productId, size, color, quantity } = await body();
      if (quantity <= 0) {
        await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ? AND size = ? AND color = ?').bind(authUser.id, productId, size, color).run();
      } else {
        await env.DB.prepare("UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ? AND size = ? AND color = ?")
          .bind(quantity, authUser.id, productId, size, color).run();
      }
      return json({ success: true, message: 'Cart updated', data: await fetchCart() });
    }
    if (method === 'DELETE' && path === '/api/cart/item') {
      const { productId, size, color } = await body();
      await env.DB.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ? AND size = ? AND color = ?').bind(authUser.id, productId, size, color).run();
      return json({ success: true, message: 'Item removed', data: await fetchCart() });
    }
    if (method === 'POST' && path === '/api/cart/sync') {
      const { items = [] } = await body();
      for (const it of items) {
        const pId = it.productId || it.product?.id;
        if (pId) {
          await env.DB.prepare(
            `INSERT INTO cart_items (user_id, product_id, size, color, quantity, price, product_data) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, product_id, size, color) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = datetime('now')`
          ).bind(authUser.id, pId, it.size || 'M', it.color || 'Standard', it.quantity || 1, it.price || it.product?.price || 0, JSON.stringify(it.product || {})).run();
        }
      }
      return json({ success: true, message: 'Cart synced', data: await fetchCart() });
    }
  }

  // ── ORDERS ──
  if (method === 'POST' && path === '/api/orders') {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const b = await body();
    if (!b.items?.length) return errJson('Order items are required', 400);
    let breakdown;
    try {
      breakdown = await priceOrder(env.DB, b.items, b.couponCode);
    } catch (e: any) {
      return errJson(e.message || 'Invalid order', 400);
    }
    const id = genId();
    const orderNumber = generateOrderNumber();
    const now = new Date().toISOString();
    const tracking = [{ status: 'pending', label: 'Order Placed', description: 'Your order has been received.', timestamp: now, completed: true }];
    await env.DB.prepare(
      `INSERT INTO orders (id, order_number, user_id, items, address, payment, status, subtotal, discount, shipping, tax, total, coupon_code, coupon_discount, notes, tracking, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, orderNumber, authUser.id, JSON.stringify(b.items), JSON.stringify(b.address || {}), JSON.stringify({ method: b.paymentMethod || 'cod' }),
      breakdown.subtotal, breakdown.discount, breakdown.shipping, breakdown.tax, breakdown.total, breakdown.couponCode, breakdown.discount, b.notes || null, JSON.stringify(tracking), now, now
    ).run();
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<any>();
    await decrementD1ProductStock(env.DB, b.items, breakdown.couponCode);
    const u = await env.DB.prepare('SELECT name, email FROM users WHERE id = ?').bind(authUser.id).first<any>();
    await syncToGoogleSheet(env, ctx, {
      type: 'order',
      data: {
        order_number: orderNumber,
        user_id: authUser.id,
        customer_name: u?.name || b.address?.name || '',
        customer_email: u?.email || authUser.email,
        items_summary: (b.items || []).map((it: any) => `${it.name} x${it.quantity}`).join('; '),
        subtotal: breakdown.subtotal,
        discount: breakdown.discount,
        shipping: breakdown.shipping,
        tax: breakdown.tax,
        total: breakdown.total,
        created_at: now,
      },
    });
    await syncUserRowToSheet(env, ctx, authUser.id, b.address);
    await sendOrderInvoiceEmail(env, ctx, {
      toEmail: u?.email || authUser.email,
      customerName: u?.name || b.address?.name || 'Valued Athlete',
      orderNumber,
      items: b.items,
      address: b.address,
      paymentMethod: b.paymentMethod || 'cod',
      subtotal: breakdown.subtotal,
      discount: breakdown.discount,
      shipping: breakdown.shipping,
      tax: breakdown.tax,
      total: breakdown.total,
      createdAt: now,
    });
    return json({ success: true, message: `Order ${orderNumber} placed successfully!`, data: { ...order, items: b.items, address: b.address, payment: { method: b.paymentMethod }, tracking } }, 201);
  }

  if (method === 'GET' && path === '/api/orders') {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const { results } = await env.DB.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').bind(authUser.id).all();
    return json({
      success: true,
      data: results.map((o: any) => ({
        ...o, items: JSON.parse(o.items || '[]'), address: JSON.parse(o.address || '{}'), payment: JSON.parse(o.payment || '{}'), tracking: JSON.parse(o.tracking || '[]'),
      })),
    });
  }

  if (method === 'GET' && path === '/api/orders/admin/all') {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const { results } = await env.DB.prepare(
      'SELECT o.*, u.name as customer_name, u.email as customer_email FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 100'
    ).all();
    return json({
      success: true,
      data: results.map((o: any) => ({
        ...o, items: JSON.parse(o.items || '[]'), address: JSON.parse(o.address || '{}'), payment: JSON.parse(o.payment || '{}'), tracking: JSON.parse(o.tracking || '[]'),
      })),
    });
  }

  if (method === 'GET' && path.startsWith('/api/orders/') && path !== '/api/orders/admin/all') {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const orderId = path.slice('/api/orders/'.length);
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').bind(orderId, authUser.id).first<any>();
    if (!o) return errJson('Order not found', 404);
    return json({
      success: true,
      data: { ...o, items: JSON.parse(o.items || '[]'), address: JSON.parse(o.address || '{}'), payment: JSON.parse(o.payment || '{}'), tracking: JSON.parse(o.tracking || '[]') },
    });
  }

  if (method === 'PATCH' && path.startsWith('/api/orders/') && path.endsWith('/status')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const orderId = path.slice('/api/orders/'.length, -'/status'.length);
    const { status, note } = await body();
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<any>();
    if (!o) return errJson('Order not found', 404);
    const tracking = JSON.parse(o.tracking || '[]');
    tracking.push({ status, label: status, description: note || `Order status updated to ${status}`, timestamp: new Date().toISOString(), completed: true });
    await env.DB.prepare('UPDATE orders SET status = ?, tracking = ?, updated_at = ? WHERE id = ?')
      .bind(status, JSON.stringify(tracking), new Date().toISOString(), orderId).run();
    return json({ success: true, message: `Order updated to ${status}` });
  }

  if (method === 'POST' && path.startsWith('/api/orders/') && path.endsWith('/cancel')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Authentication required', 401);
    const orderId = path.slice('/api/orders/'.length, -'/cancel'.length);
    const { reason } = await body();
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<any>();
    if (!o) return errJson('Order not found', 404);
    if (o.user_id !== authUser.id && authUser.role !== 'admin') return errJson('Unauthorized', 403);
    if (!['pending', 'confirmed'].includes(o.status)) {
      return errJson('Order cannot be cancelled at this stage', 400);
    }
    const now = new Date().toISOString();
    const tracking = JSON.parse(o.tracking || '[]');
    tracking.push({ status: 'cancelled', label: 'Cancelled', description: reason || 'Cancelled at customer request', timestamp: now, completed: true });
    await env.DB.prepare("UPDATE orders SET status = 'cancelled', tracking = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(tracking), now, orderId).run();
    return json({ success: true, message: 'Order cancelled successfully' });
  }

  // ── PAYMENT (Razorpay) ──
  if (method === 'GET' && path === '/api/payment/config') {
    const enabled = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && !env.RAZORPAY_KEY_ID.includes('your_'));
    return json({ success: true, data: { enabled, keyId: enabled ? env.RAZORPAY_KEY_ID : null, currency: 'INR' } });
  }

  if (method === 'POST' && path === '/api/payment/create-order') {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return errJson('Online payments are not available right now. Please choose Cash on Delivery.', 503, { code: 'PAYMENTS_DISABLED' });
    }
    const authUser = await getAuthUser(req, env);
    const b = await body();
    try {
      const breakdown = await priceOrder(env.DB, b.items || [], b.couponCode);
      const amount = Math.round(breakdown.total * 100);
      if (b.expectedTotal !== undefined && Math.round(Number(b.expectedTotal) * 100) !== amount) {
        return errJson(`Order total updated to ₹${breakdown.total}`, 409, { code: 'TOTAL_MISMATCH', data: { breakdown } });
      }
      const orderNumber = generateOrderNumber();
      const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount, currency: 'INR', receipt: orderNumber, payment_capture: true }),
      });
      if (!rzRes.ok) return errJson('Could not start payment', 502, { code: 'GATEWAY_ERROR' });
      const rzOrder = (await rzRes.json()) as { id: string };
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO payments (id, razorpay_order_id, order_number, user_id, amount, currency, status, checkout, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'INR', 'created', ?, ?, ?)`
      ).bind(genId(), rzOrder.id, orderNumber, authUser?.id || null, amount, JSON.stringify({ items: b.items, address: b.address, customer: b.customer || {}, breakdown, method: b.method || 'razorpay' }), now, now).run();
      return json({ success: true, data: { keyId: env.RAZORPAY_KEY_ID, razorpayOrderId: rzOrder.id, amount, currency: 'INR', orderNumber, breakdown } }, 201);
    } catch (e: any) {
      return errJson(e.message || 'Invalid order', 400);
    }
  }

  if (method === 'POST' && path === '/api/payment/verify') {
    if (!env.RAZORPAY_KEY_SECRET) return errJson('Payments disabled', 503);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await body();
    if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === 'string' && v.length > 0)) {
      return errJson('razorpay_order_id, razorpay_payment_id and razorpay_signature are required', 400);
    }
    const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (!timingSafeEqualHex(expected, razorpay_signature)) {
      return errJson('Payment signature verification failed.', 400, { code: 'SIGNATURE_MISMATCH' });
    }

    const payment = await env.DB.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').bind(razorpay_order_id).first<any>();
    if (!payment) return errJson('Payment order not found', 404);
    if (payment.user_id) {
      const authUser = await getAuthUser(req, env);
      if (!authUser || (authUser.id !== payment.user_id && authUser.role !== 'admin')) {
        return errJson('Unauthorized', 403);
      }
    }
    if (payment.status === 'paid' && payment.order_id) {
      const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(payment.order_id).first<any>();
      return json({ success: true, data: { orderNumber: payment.order_number, razorpayOrderId: razorpay_order_id, razorpayPaymentId: payment.razorpay_payment_id, order } });
    }

    const now = new Date().toISOString();
    const lockRes = await env.DB.prepare("UPDATE payments SET status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?, updated_at = ? WHERE id = ? AND status != 'paid'")
      .bind(razorpay_payment_id, razorpay_signature, now, payment.id).run();
    if (!lockRes.meta.changes) {
      const latest = await env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(payment.id).first<any>();
      const order = latest?.order_id ? await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(latest.order_id).first<any>() : null;
      return json({ success: true, data: { orderNumber: payment.order_number, razorpayOrderId: razorpay_order_id, razorpayPaymentId: latest?.razorpay_payment_id, order } });
    }

    const orderId = await finalizeVerifiedPaymentOrder(env, ctx, payment, razorpay_order_id, razorpay_payment_id);
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<any>();
    return json({ success: true, data: { orderNumber: payment.order_number, razorpayOrderId: razorpay_order_id, razorpayPaymentId: razorpay_payment_id, order } });
  }

  if (method === 'POST' && path === '/api/payment/status') {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return errJson('Payments disabled', 503);
    const { razorpay_order_id } = await body();
    if (typeof razorpay_order_id !== 'string' || !razorpay_order_id) return errJson('razorpay_order_id is required', 400);
    const payment = await env.DB.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').bind(razorpay_order_id).first<any>();
    if (!payment) return errJson('Payment order not found', 404);
    if (payment.user_id) {
      const authUser = await getAuthUser(req, env);
      if (!authUser || (authUser.id !== payment.user_id && authUser.role !== 'admin')) {
        return errJson('Unauthorized', 403);
      }
    }

    let paid = payment.status === 'paid';
    let paymentId = payment.razorpay_payment_id;
    if (!paid) {
      const rzRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}/payments`, {
        headers: { Authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}` },
      });
      if (rzRes.ok) {
        const rzData = (await rzRes.json()) as { items?: Array<{ id: string; status: string; amount: number }> };
        const captured = (rzData.items || []).find((p) => p.status === 'captured' && Number(p.amount) === Number(payment.amount));
        if (captured) {
          paid = true;
          paymentId = captured.id;
          const now = new Date().toISOString();
          const lockRes = await env.DB.prepare("UPDATE payments SET status = 'paid', razorpay_payment_id = ?, updated_at = ? WHERE id = ? AND status != 'paid'")
            .bind(captured.id, now, payment.id).run();
          if (lockRes.meta.changes) {
            await finalizeVerifiedPaymentOrder(env, ctx, payment, razorpay_order_id, captured.id);
          }
        }
      }
    }
    return json({ success: true, data: { paid, status: paid ? 'paid' : payment.status, orderNumber: payment.order_number, razorpayOrderId: razorpay_order_id, razorpayPaymentId: paid ? paymentId : null } });
  }

  if (method === 'POST' && path === '/api/payment/webhook') {
    if (!env.RAZORPAY_WEBHOOK_SECRET) return errJson('Webhook secret not configured', 503);
    const signature = req.headers.get('x-razorpay-signature') || '';
    const rawBody = await req.text();
    const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
    if (!timingSafeEqualHex(expected, signature)) return errJson('Invalid webhook signature', 400);

    const payload = JSON.parse(rawBody || '{}');
    const event = payload?.event;
    const entity = payload?.payload?.payment?.entity;
    if ((event === 'payment.captured' || event === 'order.paid') && entity?.order_id && entity?.id) {
      const payment = await env.DB.prepare('SELECT * FROM payments WHERE razorpay_order_id = ?').bind(entity.order_id).first<any>();
      if (payment && Number(entity.amount) === Number(payment.amount)) {
        const now = new Date().toISOString();
        const lockRes = await env.DB.prepare("UPDATE payments SET status = 'paid', razorpay_payment_id = ?, updated_at = ? WHERE id = ? AND status != 'paid'")
          .bind(entity.id, now, payment.id).run();
        if (lockRes.meta.changes) {
          await finalizeVerifiedPaymentOrder(env, ctx, payment, entity.order_id, entity.id);
        }
      }
    }
    return json({ success: true });
  }

  // ── PRODUCTS & UPLOADED IMAGES (D1) ──
  if (method === 'GET' && path === '/api/products') {
    const { results } = await env.DB.prepare('SELECT * FROM products WHERE active = 1 ORDER BY created_at DESC').all();
    return json({
      success: true,
      data: results.map((p: any) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand || 'Sportika',
        description: p.description || '',
        category: p.category || 'men',
        subcategory: p.subcategory || 'tshirts',
        sport: p.sport || 'Training',
        images: JSON.parse(p.images || '[]'),
        price: Number(p.price) || 0,
        originalPrice: Number(p.original_price) || 0,
        discount: Number(p.discount) || 0,
        sizes: JSON.parse(p.sizes || '[]'),
        colors: JSON.parse(p.colors || '[]'),
        rating: Number(p.rating) || 4.8,
        reviewCount: Number(p.review_count) || 0,
        stock: Number(p.stock) || 0,
        sold: Number(p.sold) || 0,
        tags: JSON.parse(p.tags || '[]'),
        featured: Boolean(p.featured),
        newArrival: Boolean(p.new_arrival),
        bestseller: Boolean(p.bestseller),
        active: Boolean(p.active),
        createdAt: p.created_at,
      })),
    });
  }

  if (method === 'POST' && path === '/api/products') {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const p = await body();
    if (!p?.id || !p?.name) return errJson('Product id and name are required', 400);
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT OR REPLACE INTO products (id, name, slug, brand, description, category, subcategory, sport, images, price, original_price, discount, sizes, colors, rating, review_count, stock, sold, tags, featured, new_arrival, bestseller, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      String(p.id), String(p.name), String(p.slug || p.id), String(p.brand || 'Sportika'), String(p.description || ''),
      String(p.category || 'men'), String(p.subcategory || 'tshirts'), String(p.sport || 'Training'),
      JSON.stringify(p.images || []), Number(p.price) || 0, Number(p.originalPrice) || Number(p.price) || 0, Number(p.discount) || 0,
      JSON.stringify(p.sizes || []), JSON.stringify(p.colors || []),
      Number(p.rating) || 4.8, Number(p.reviewCount) || 0, Number(p.stock) || 0, Number(p.sold) || 0,
      JSON.stringify(p.tags || []), p.featured ? 1 : 0, p.newArrival ? 1 : 0, p.bestseller ? 1 : 0, p.active === false ? 0 : 1,
      String(p.createdAt || now), now
    ).run();
    return json({ success: true, data: p });
  }

  if (method === 'DELETE' && path.startsWith('/api/products/')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const id = decodeURIComponent(path.slice('/api/products/'.length));
    await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
    return json({ success: true });
  }

  if (method === 'POST' && path === '/api/admin/upload-image') {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const { contentType, base64 } = await body();
    if (!contentType || !base64 || typeof base64 !== 'string') return errJson('Image data is required', 400);
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(contentType)) return errJson('Unsupported image type', 400);
    if (base64.length > 2_000_000) return errJson('Compressed image is too large (max ~1.5 MB)', 413);
    const imgId = genId();
    await env.DB.prepare('INSERT INTO product_images (id, content_type, data, created_at) VALUES (?, ?, ?, ?)')
      .bind(imgId, contentType, base64, new Date().toISOString()).run();
    return json({ success: true, data: { url: `/api/images/${imgId}` } }, 201);
  }

  if (method === 'GET' && path.startsWith('/api/images/')) {
    const imgId = decodeURIComponent(path.slice('/api/images/'.length));
    const row = await env.DB.prepare('SELECT content_type, data FROM product_images WHERE id = ?').bind(imgId).first<any>();
    if (!row) return errJson('Image not found', 404);
    const bin = atob(row.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': row.content_type,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  // ── REVIEWS, COUPONS & STORE SETTINGS (D1) ──
  if (method === 'GET' && path.startsWith('/api/products/') && path.endsWith('/reviews')) {
    const productId = decodeURIComponent(path.slice('/api/products/'.length, -'/reviews'.length));
    const { results } = await env.DB.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC LIMIT 50').bind(productId).all();
    return json({
      success: true,
      data: results.map((r: any) => ({
        id: r.id,
        productId: r.product_id,
        userName: r.user_name,
        rating: Number(r.rating),
        comment: r.comment,
        verified: Boolean(r.verified),
        createdAt: r.created_at,
      })),
    });
  }

  if (method === 'POST' && path.startsWith('/api/products/') && path.endsWith('/reviews')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser) return errJson('Please sign in to submit a review', 401);
    const productId = decodeURIComponent(path.slice('/api/products/'.length, -'/reviews'.length));
    const { rating, comment } = await body();
    const numRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    if (!comment || String(comment).trim().length < 5) return errJson('Review comment must be at least 5 characters', 400);
    const u = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(authUser.id).first<any>();
    const { results: userOrders } = await env.DB.prepare("SELECT items FROM orders WHERE user_id = ? AND status != 'cancelled'").bind(authUser.id).all();
    const verified = userOrders.some((o: any) => {
      try {
        return JSON.parse(o.items || '[]').some((it: any) => String(it.productId || it.product?.id) === productId);
      } catch {
        return false;
      }
    });
    const revId = genId();
    const now = new Date().toISOString();
    const userName = u?.name || authUser.email.split('@')[0];
    await env.DB.prepare(
      'INSERT INTO reviews (id, product_id, user_id, user_name, rating, comment, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(revId, productId, authUser.id, userName, numRating, String(comment).trim(), verified ? 1 : 0, now).run();
    const agg = await env.DB.prepare('SELECT AVG(rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE product_id = ?').bind(productId).first<any>();
    if (agg) {
      await env.DB.prepare('UPDATE products SET rating = ?, review_count = ? WHERE id = ?')
        .bind(Math.round(Number(agg.avg_r || numRating) * 10) / 10, Number(agg.cnt || 1), productId).run();
    }
    return json({
      success: true,
      data: { id: revId, productId, userName, rating: numRating, comment: String(comment).trim(), verified, createdAt: now },
    }, 201);
  }

  if (method === 'GET' && path === '/api/coupons') {
    const authUser = await getAuthUser(req, env);
    const isAdmin = authUser?.role === 'admin';
    const { results } = await env.DB.prepare(isAdmin ? 'SELECT * FROM coupons ORDER BY created_at DESC' : 'SELECT * FROM coupons WHERE active = 1 ORDER BY created_at DESC').all();
    return json({
      success: true,
      data: results.map((c: any) => ({
        id: c.id,
        code: c.code,
        type: c.type,
        value: Number(c.value),
        minOrder: Number(c.min_order || 0),
        maxDiscount: c.max_discount != null ? Number(c.max_discount) : undefined,
        usageLimit: Number(c.usage_limit || 500),
        usedCount: Number(c.used_count || 0),
        expiresAt: c.expires_at || '2027-12-31',
        active: Boolean(c.active),
      })),
    });
  }

  if (method === 'POST' && path === '/api/coupons') {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const c = await body();
    if (!c?.code || !c?.value) return errJson('Coupon code and value are required', 400);
    const id = c.id || genId();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT OR REPLACE INTO coupons (id, code, type, value, min_order, max_discount, usage_limit, used_count, expires_at, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      String(id), String(c.code).toUpperCase().trim(), c.type === 'fixed' ? 'fixed' : 'percentage', Number(c.value),
      Number(c.minOrder || 0), c.maxDiscount != null ? Number(c.maxDiscount) : null, Number(c.usageLimit || 500),
      Number(c.usedCount || 0), c.expiresAt || '2027-12-31', c.active === false ? 0 : 1, now
    ).run();
    return json({ success: true, data: { ...c, id, code: String(c.code).toUpperCase().trim() } }, 201);
  }

  if (method === 'PATCH' && path.startsWith('/api/coupons/')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const id = decodeURIComponent(path.slice('/api/coupons/'.length));
    const { active } = await body();
    await env.DB.prepare('UPDATE coupons SET active = ? WHERE id = ?').bind(active ? 1 : 0, id).run();
    return json({ success: true });
  }

  if (method === 'DELETE' && path.startsWith('/api/coupons/')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const id = decodeURIComponent(path.slice('/api/coupons/'.length));
    await env.DB.prepare('DELETE FROM coupons WHERE id = ?').bind(id).run();
    return json({ success: true });
  }

  if (method === 'GET' && path === '/api/settings') {
    const { results } = await env.DB.prepare('SELECT key, value FROM store_settings').all();
    const out: Record<string, string> = {};
    for (const r of results as any[]) out[r.key] = r.value;
    return json({ success: true, data: out });
  }

  if (method === 'PUT' && path === '/api/settings') {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    const data = await body();
    const now = new Date().toISOString();
    for (const [k, v] of Object.entries(data || {})) {
      if (typeof v === 'string' || typeof v === 'number') {
        await env.DB.prepare('INSERT OR REPLACE INTO store_settings (key, value, updated_at) VALUES (?, ?, ?)').bind(k, String(v), now).run();
      }
    }
    return json({ success: true, message: 'Store settings saved!' });
  }

  // ── ADMIN ──
  if (method === 'GET' && (path === '/api/admin/dashboard' || path === '/api/admin/users' || path === '/api/users')) {
    const authUser = await getAuthUser(req, env);
    if (!authUser || authUser.role !== 'admin') return errJson('Admin access required', 403);
    if (path === '/api/admin/dashboard') {
      const rev = await env.DB.prepare("SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE status != 'cancelled'").first<any>();
      const ord = await env.DB.prepare('SELECT COUNT(*) as total FROM orders').first<any>();
      const cust = await env.DB.prepare("SELECT COUNT(*) as total FROM users WHERE role = 'customer'").first<any>();
      const { results: recentOrders } = await env.DB.prepare('SELECT o.*, u.name as customer_name FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 10').all();
      return json({ success: true, data: { revenue: Number(rev?.total || 0), totalOrders: Number(ord?.total || 0), totalCustomers: Number(cust?.total || 0), recentOrders } });
    }
    const { results: users } = await env.DB.prepare(
      'SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at, COUNT(o.id) as order_count, COALESCE(SUM(o.total), 0) as total_spent FROM users u LEFT JOIN orders o ON o.user_id = u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 50'
    ).all();
    return json({ success: true, data: users });
  }

  return errJson(`Route ${path} not found`, 404);
}

const MAINTENANCE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sportika — Scheduled Maintenance</title>
  <style>
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #0A1128 0%, #1565C0 100%); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #FFFFFF; padding: 24px; }
    .card { max-width: 520px; width: 100%; background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 20px; padding: 40px 32px; text-align: center; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.45); }
    .brand { font-size: 28px; font-weight: 900; letter-spacing: 2px; font-style: italic; margin-bottom: 18px; }
    .brand span { color: #FF6B35; }
    h1 { font-size: 24px; margin: 0 0 12px; }
    p { color: #CBD5E1; line-height: 1.6; margin: 0 0 20px; font-size: 15px; }
    .pill { display: inline-block; padding: 6px 14px; border-radius: 999px; background: rgba(255, 107, 53, 0.16); color: #FF8A5B; font-size: 12px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 16px; }
    a { color: #FF8A5B; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">SPORTI<span>KA</span></div>
    <div class="pill">Under Maintenance</div>
    <h1>We'll be right back!</h1>
    <p>Sportika is currently undergoing scheduled maintenance and upgrades. Please check back shortly.</p>
    <p style="font-size: 13px; color: #94A3B8; margin-bottom: 0;">Need urgent help? Email <a href="mailto:rohanpawar4046@gmail.com">rohanpawar4046@gmail.com</a></p>
  </div>
</body>
</html>`;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith('/api/');

    if (env.MAINTENANCE_MODE === 'true' && url.pathname !== '/api/health') {
      const res = isApi
        ? errJson('Sportika is currently under maintenance. Please try again shortly.', 503)
        : new Response(MAINTENANCE_HTML, {
            status: 503,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Retry-After': '3600',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          });
      return withSecurityHeaders(res, isApi);
    }

    const res = isApi
      ? await handleApi(request, env, ctx)
      : await env.ASSETS.fetch(request);
    return withSecurityHeaders(res, isApi);
  },
};

