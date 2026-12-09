import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  MapPin, CreditCard, Truck, CheckCircle2, Plus, Shield, ShieldCheck, Lock,
  ArrowRight, ArrowLeft, Check, Sparkles, X, Tag, AlertCircle, LocateFixed, Loader2
} from 'lucide-react';
import { detectCurrentAddress } from '../lib/geolocation';
import { useCartStore, useAuthStore, useOrderStore, useProductStore, useUIStore, useCouponStore } from '../store';
import { ApiError, ordersAPI, paymentAPI } from '../api';
import type { PriceBreakdown } from '../api';
import { loadRazorpayCheckout } from '../lib/razorpayCheckout';
import type { RazorpaySuccessResponse } from '../lib/razorpayCheckout';
import type { Address, Order } from '../types';

type Step = 1 | 2 | 3;
type PaymentMethod = 'upi' | 'razorpay' | 'cod';

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  upi: 'UPI via Razorpay',
  razorpay: 'Card / NetBanking / Wallet via Razorpay',
  cod: 'Cash on Delivery',
};

// An online payment that has been started but not yet confirmed by the backend. Kept in
// localStorage so a closed tab or failed verification can be reconciled instead of paid twice.
const PENDING_PAYMENT_KEY = 'sportika-pending-payment';
const PENDING_PAYMENT_TTL_MS = 24 * 60 * 60 * 1000;

interface PendingPayment {
  razorpayOrderId: string;
  orderNumber: string;
  breakdown: PriceBreakdown;
  method: 'upi' | 'razorpay';
  address: Address;
  createdAt: number;
}

const readPendingPayment = (): PendingPayment | null => {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || 'null') as PendingPayment | null;
    if (pending?.razorpayOrderId && Date.now() - pending.createdAt < PENDING_PAYMENT_TTL_MS) return pending;
    localStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // storage unavailable
  }
  return null;
};

const savePendingPayment = (pending: PendingPayment) => {
  try {
    localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify(pending));
  } catch {
    // storage unavailable: verification still works, only reload recovery is lost
  }
};

const clearPendingPayment = () => {
  try {
    localStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // storage unavailable
  }
};

export default function CheckoutPage() {
  const [step, setStep] = useState<Step>(1);
  const [selectedAddressIndex, setSelectedAddressIndex] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');

  // Online payments (Razorpay) are offered only when the backend reports them as configured.
  const [onlineStatus, setOnlineStatus] = useState<'checking' | 'available' | 'unavailable'>('checking');
  const [paymentIssue, setPaymentIssue] = useState<string | null>(null);
  const [placedPaymentId, setPlacedPaymentId] = useState('');
  // A payment Razorpay may have taken that we couldn't confirm yet; while set, no new payment can start.
  const [unconfirmed, setUnconfirmed] = useState<PendingPayment | null>(null);
  const paymentCompletedRef = useRef(false);

  // New Address Inline Modal
  const [isAddAddressOpen, setIsAddAddressOpen] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [newAddr, setNewAddr] = useState<Omit<Address, 'id'>>({
    name: '',
    phone: '',
    line1: '',
    line2: '',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    country: 'India',
    isDefault: false,
    type: 'home',
  });

  // Placed Order info
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [placedOrderNumber, setPlacedOrderNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Stores
  const { items, getSubtotal, couponCode, couponDiscount, clearCart, applyCoupon, removeCoupon } = useCartStore();
  const availableCoupons = useCouponStore((state) => state.coupons);
  const { user, addAddress } = useAuthStore();
  const { createOrder } = useOrderStore();
  const { decrementStock } = useProductStore();
  const { addNotification } = useUIStore();
  const navigate = useNavigate();

  const [checkoutCouponInput, setCheckoutCouponInput] = useState('');
  const [checkoutCouponError, setCheckoutCouponError] = useState('');
  const [checkoutCouponSuccess, setCheckoutCouponSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    paymentAPI.getConfig().then((config) => {
      if (cancelled) return;
      if (config.enabled) {
        setOnlineStatus('available');
        loadRazorpayCheckout(); // warm up so the payment window opens instantly

        // Finish an order whose payment went through but was never confirmed (tab closed, network drop).
        const pending = readPendingPayment();
        if (pending) {
          paymentAPI.status(pending.razorpayOrderId).then((result) => {
            if (cancelled || !result.paid || !result.razorpayPaymentId) return;
            if (useCartStore.getState().items.length > 0) {
              completeOnlineOrder(pending, result.orderNumber, result.razorpayPaymentId);
            } else {
              clearPendingPayment();
              addNotification('success', `Your payment for order #${result.orderNumber} was confirmed.`);
            }
          }).catch(() => {
            // Not reachable now; the next payment attempt checks again before charging.
          });
        }
      } else {
        setOnlineStatus('unavailable');
        setPaymentMethod('cod');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const subtotal = getSubtotal();
  const shipping = subtotal >= 999 || subtotal === 0 ? 0 : 99;
  const tax = Math.round(subtotal * 0.05);
  const total = Math.max(0, subtotal + shipping + tax - couponDiscount);

  const handleApplyCheckoutCoupon = (codeToApply?: string) => {
    const code = (codeToApply || checkoutCouponInput).toUpperCase().trim();
    if (!code) {
      setCheckoutCouponError('Please enter a coupon code.');
      return;
    }
    const found = availableCoupons.find((c) => c.code === code && c.active);
    if (!found) {
      setCheckoutCouponError(`Coupon "${code}" is invalid or expired.`);
      setCheckoutCouponSuccess('');
      return;
    }
    if (subtotal < found.minOrder) {
      setCheckoutCouponError(`Min. cart subtotal of ₹${found.minOrder.toLocaleString('en-IN')} required for ${code}.`);
      setCheckoutCouponSuccess('');
      return;
    }
    let discount = 0;
    if (found.type === 'percentage') {
      discount = Math.round((subtotal * found.value) / 100);
      if (found.maxDiscount) discount = Math.min(discount, found.maxDiscount);
    } else {
      discount = found.value;
    }
    applyCoupon(code, discount);
    setCheckoutCouponError('');
    setCheckoutCouponSuccess(`Coupon "${code}" applied! You save ₹${discount.toLocaleString('en-IN')}`);
    setCheckoutCouponInput('');
  };

  const addresses = user?.addresses || [];
  const currentAddress = addresses[selectedAddressIndex] || addresses[0];

  const handleAddNewAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddr.name || !newAddr.phone || !newAddr.line1 || !newAddr.city || !newAddr.pincode) {
      addNotification('error', 'Please fill in all required address fields.');
      return;
    }
    const created = addAddress(newAddr);
    addNotification('success', 'Address added and selected for delivery!');
    setIsAddAddressOpen(false);
    setSelectedAddressIndex(addresses.length);
  };

  const buildOrderItems = (): Order['items'] =>
    items.map((i) => ({
      productId: i.productId,
      product: i.product,
      name: i.product.name,
      image: i.product.images[0] || 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=800&auto=format&fit=crop&q=80',
      size: i.size,
      color: i.color,
      quantity: i.quantity,
      price: i.price,
      originalPrice: i.product.originalPrice || i.price,
    }));

  // Records the order locally (Orders page / admin dashboard), updates stock and empties the cart.
  const finalizeOrder = (online?: { pending?: PendingPayment; orderNumber: string; razorpayPaymentId?: string }) => {
    const amounts = online?.pending?.breakdown;
    const placed = createOrder({
      items: buildOrderItems(),
      address: online?.pending?.address ?? currentAddress,
      paymentMethod: online?.pending?.method ?? paymentMethod,
      subtotal: amounts?.subtotal ?? subtotal,
      discount: amounts?.discount ?? couponDiscount,
      shipping: amounts?.shipping ?? shipping,
      tax: amounts?.tax ?? tax,
      total: amounts?.total ?? total,
      couponCode: (amounts ? amounts.couponCode : couponCode) || undefined,
      userId: user?.id,
      orderNumber: online?.orderNumber,
      razorpayOrderId: online?.pending?.razorpayOrderId,
      razorpayPaymentId: online?.razorpayPaymentId,
    });

    items.forEach((i) => {
      decrementStock(i.productId, i.quantity);
    });
    clearCart();

    setPlacedOrderNumber(placed.orderNumber);
    setPlacedPaymentId(online?.razorpayPaymentId || '');
    setOrderPlaced(true);
    setLoading(false);
    addNotification(
      'success',
      online ? `Payment successful! Order #${placed.orderNumber} confirmed 🎉` : `Order #${placed.orderNumber} placed successfully! 🎉`
    );
  };

  // The backend has confirmed the payment: settle the pending payment and show the confirmation.
  const completeOnlineOrder = (pending: PendingPayment, orderNumber: string, razorpayPaymentId: string) => {
    clearPendingPayment();
    setUnconfirmed(null);
    setPaymentIssue(null);
    setPaymentMethod(pending.method);
    try {
      finalizeOrder({ pending, orderNumber, razorpayPaymentId });
    } catch (err) {
      // The payment is already confirmed server-side; a local storage error must not look like a payment failure.
      console.error('Could not record the order locally:', err);
      setPlacedOrderNumber(orderNumber);
      setPlacedPaymentId(razorpayPaymentId);
      setOrderPlaced(true);
      setLoading(false);
    }
  };

  // Asks the backend to reconcile with Razorpay. Resolves true if the payment was taken (order completed).
  const resolvePendingPayment = async (pending: PendingPayment): Promise<boolean> => {
    const result = await paymentAPI.status(pending.razorpayOrderId);
    if (result.paid && result.razorpayPaymentId) {
      completeOnlineOrder(pending, result.orderNumber, result.razorpayPaymentId);
      return true;
    }
    return false;
  };

  // Called by Razorpay Checkout after a successful payment. The order is only confirmed
  // once the backend has verified the payment signature.
  const confirmPayment = async (response: RazorpaySuccessResponse, pending: PendingPayment) => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await paymentAPI.verify({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
        completeOnlineOrder(pending, result.orderNumber, result.razorpayPaymentId);
        return;
      } catch (err) {
        lastError = err;
        // A bad signature or unknown order won't fix itself; network errors, 5xx and 429 might.
        if (err instanceof ApiError && err.status < 500 && err.status !== 429) break;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }

    // Money may have been taken: block new payments until this one is resolved.
    setLoading(false);
    setUnconfirmed(pending);
    const reason = lastError instanceof ApiError ? `${lastError.message} ` : '';
    setPaymentIssue(
      `We couldn't confirm your payment yet (Payment ID: ${response.razorpay_payment_id}). ${reason}` +
      "Please don't pay again: use \"Check payment status\" in a moment, or contact support with this Payment ID."
    );
    addNotification('error', 'Payment not confirmed yet. Please check the payment status before trying again.');
  };

  const handleCheckPaymentStatus = async () => {
    if (!unconfirmed) return;
    setLoading(true);
    try {
      if (!(await resolvePendingPayment(unconfirmed))) {
        setLoading(false);
        addNotification('info', 'No completed payment found yet. If money was debited, wait a minute and check again.');
      }
    } catch {
      setLoading(false);
      addNotification('error', 'Could not check the payment status. Please try again.');
    }
  };

  const handleDiscardUnconfirmed = () => {
    clearPendingPayment();
    setUnconfirmed(null);
    setPaymentIssue(null);
  };

  const startOnlinePayment = async () => {
    if (onlineStatus === 'unavailable') {
      addNotification('error', 'Online payments are unavailable right now. Please choose Cash on Delivery.');
      return;
    }

    setLoading(true);
    setPaymentIssue(null);
    paymentCompletedRef.current = false;

    // An earlier attempt may have been paid after its window closed (e.g. a UPI request approved in the app).
    const previous = readPendingPayment();
    if (previous) {
      try {
        if (await resolvePendingPayment(previous)) return;
      } catch {
        // Can't reach the server right now; creating a new order below will surface that error.
      }
      clearPendingPayment();
    }

    const orderItems = buildOrderItems();
    const method: 'upi' | 'razorpay' = paymentMethod === 'upi' ? 'upi' : 'razorpay';

    try {
      const [scriptReady, rzpOrder] = await Promise.all([
        loadRazorpayCheckout(),
        paymentAPI.createOrder({
          items: orderItems.map(({ productId, name, image, size, color, quantity, price, originalPrice }) => ({
            productId, name, image, size, color, quantity, price, originalPrice,
          })),
          address: currentAddress,
          couponCode,
          method,
          customer: { name: user?.name || currentAddress.name, email: user?.email, phone: currentAddress.phone || user?.phone },
          expectedTotal: total,
        }),
      ]);

      if (!scriptReady || !window.Razorpay) {
        throw new Error('Could not load the Razorpay payment window. Check your connection (or ad-blocker) and try again.');
      }

      const pending: PendingPayment = {
        razorpayOrderId: rzpOrder.razorpayOrderId,
        orderNumber: rzpOrder.orderNumber,
        breakdown: rzpOrder.breakdown,
        method,
        address: currentAddress,
        createdAt: Date.now(),
      };
      savePendingPayment(pending);

      const checkout = new window.Razorpay({
        key: rzpOrder.keyId,
        order_id: rzpOrder.razorpayOrderId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: 'Sportika Global Sportswear',
        description: `Order ${rzpOrder.orderNumber}`,
        prefill: {
          name: currentAddress.name || user?.name,
          email: user?.email,
          contact: currentAddress.phone || user?.phone,
          ...(method === 'upi' ? { method: 'upi' as const } : {}),
        },
        notes: { order_number: rzpOrder.orderNumber },
        theme: { color: '#1565C0' },
        handler: (response) => {
          paymentCompletedRef.current = true;
          void confirmPayment(response, pending);
        },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (paymentCompletedRef.current) return;
            setLoading(false);
            addNotification('info', 'Payment cancelled. Your cart is saved — you can try again anytime.');
          },
        },
      });
      // With retries enabled, Razorpay keeps its window open so the customer can try another method.
      checkout.on('payment.failed', (res) => {
        addNotification('error', res.error?.description || 'Payment failed. Please try again.');
      });
      checkout.open();
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError && err.body?.code === 'TOTAL_MISMATCH') {
        // Usually a stale coupon discount after the cart changed: adopt the server's figure and let the customer re-confirm.
        const serverBreakdown: PriceBreakdown | undefined = err.body.data?.breakdown;
        if (serverBreakdown && couponCode) applyCoupon(couponCode, serverBreakdown.discount);
        addNotification('info', err.message);
        return;
      }
      if (err instanceof ApiError && err.status === 400 && couponCode && /coupon/i.test(err.message)) {
        removeCoupon();
        setCheckoutCouponSuccess('');
        addNotification('error', `${err.message}. The coupon was removed — please review your total.`);
        return;
      }
      if (err instanceof ApiError && err.body?.code === 'PAYMENTS_DISABLED') {
        setOnlineStatus('unavailable');
        setPaymentMethod('cod');
      }
      // fetch() rejects with TypeError when offline and AbortError on timeout; don't show those raw messages.
      const networkFailure = !(err instanceof Error) || err instanceof TypeError || err.name === 'AbortError';
      addNotification(
        'error',
        networkFailure ? 'Could not reach the payment server. Please check your connection and try again.' : (err as Error).message
      );
    }
  };

  const handlePlaceOrder = async () => {
    if (!currentAddress) {
      addNotification('error', 'Please add or select a delivery address first.');
      setStep(1);
      return;
    }

    if (!acceptedTerms) {
      addNotification('error', 'Please accept the Terms & Conditions before processing payment.');
      return;
    }

    if (paymentMethod !== 'cod') {
      await startOnlinePayment();
      return;
    }

    setLoading(true);
    try {
      const res = (await ordersAPI.create({
        items: buildOrderItems(),
        address: currentAddress,
        paymentMethod: 'cod',
        couponCode: couponCode || undefined,
      })) as any;
      const serverOrderNumber = res?.data?.order_number || res?.data?.orderNumber;
      finalizeOrder(serverOrderNumber ? { orderNumber: serverOrderNumber } : undefined);
    } catch (err: any) {
      setLoading(false);
      addNotification('error', err?.message || 'Could not place order. Please sign in and try again.');
    }
  };

  // If order was successfully placed
  if (orderPlaced) {
    return (
      <div style={{ minHeight: '85vh', background: '#F8FAFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{
          background: 'white', borderRadius: 28, padding: 48, maxWidth: 540, width: '100%',
          textAlign: 'center', boxShadow: '0 12px 50px rgba(21,101,192,0.12)', border: '1px solid #E2E8F8'
        }}>
          <div style={{
            width: 84, height: 84, background: '#DCFCE7', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px',
            color: '#16A34A', boxShadow: '0 4px 16px rgba(22,163,74,0.2)'
          }}>
            <CheckCircle2 size={48} />
          </div>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2rem', marginBottom: 8, color: '#0F172A' }}>
            Order Confirmed! 🎉
          </h2>
          <p style={{ color: '#64748B', marginBottom: 12, fontSize: '0.95rem' }}>
            Thank you for choosing Sportika Global Sportswear!
          </p>
          <div style={{ display: 'inline-block', background: '#EFF6FF', borderRadius: 50, padding: '6px 18px', color: '#1565C0', fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.05rem', marginBottom: 24 }}>
            Order #{placedOrderNumber}
          </div>

          <div style={{ background: '#F8FAFC', borderRadius: 16, padding: 20, marginBottom: 28, fontSize: '0.875rem', color: '#475569', lineHeight: 1.7, textAlign: 'left', border: '1px solid #E2E8F8' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>Delivery To:</span>
              <strong style={{ color: '#0F172A' }}>{currentAddress?.name} ({currentAddress?.city})</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, gap: 12 }}>
              <span>Payment Mode:</span>
              <strong style={{ color: '#0F172A', textAlign: 'right' }}>{PAYMENT_LABELS[paymentMethod]}</strong>
            </div>
            {placedPaymentId && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, gap: 12 }}>
                <span>Payment ID:</span>
                <strong style={{ color: '#16A34A', fontFamily: 'monospace', wordBreak: 'break-all', textAlign: 'right' }}>{placedPaymentId}</strong>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Estimated Delivery:</span>
              <strong style={{ color: '#16A34A' }}>3-4 Business Days via BlueDart</strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Link to="/orders" className="btn btn-primary btn-lg" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              Track My Live Shipment <ArrowRight size={18} />
            </Link>
            <Link to="/products" className="btn btn-ghost">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Guard against empty checkout
  if (items.length === 0 && !orderPlaced) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#F8FAFF', padding: 48 }}>
        <div style={{ fontSize: '4.5rem', marginBottom: 16 }}>🛍️</div>
        <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.6rem', marginBottom: 10 }}>Your Checkout Bag is Empty</h2>
        <p style={{ color: '#64748B', marginBottom: 24 }}>Add some high-performance sportswear to begin checkout.</p>
        <Link to="/products" className="btn btn-primary btn-lg">Browse Collection</Link>
      </div>
    );
  }

  const steps = [
    { num: 1, label: 'Delivery Address', subtitle: 'Shipping destination' },
    { num: 2, label: 'Payment Options', subtitle: 'UPI, Cards, or COD' },
    { num: 3, label: 'Review & Place', subtitle: 'Verify & dispatch' },
  ];

  return (
    <div style={{ background: '#F8FAFF', minHeight: '100vh', paddingBottom: 64 }}>
      {/* Top Banner */}
      <div className="checkout-header-banner">
        <div className="container" style={{ maxWidth: 1140 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(52,211,153,0.3)',
                padding: '4px 12px', borderRadius: 50,
                fontSize: '0.75rem', fontWeight: 700, color: '#6EE7B7', marginBottom: 10
              }}>
                <Lock size={12} color="#34D399" />
                <span>256-Bit Bank-Grade Encrypted</span>
              </div>
              <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: 'clamp(1.75rem, 3.5vw, 2.3rem)', margin: 0, letterSpacing: '-0.02em' }}>
                Express Secure Checkout
              </h1>
              <p style={{ color: '#CBD5E1', fontSize: '0.9rem', margin: '6px 0 0' }}>
                Complete your order in 3 simple steps · Fast dispatch within 24-48 hrs
              </p>
            </div>

            <Link
              to="/cart"
              className="btn btn-outline"
              style={{ borderColor: 'rgba(255,255,255,0.3)', color: 'white', fontSize: '0.825rem', padding: '8px 16px' }}
            >
              ← Back to Cart
            </Link>
          </div>

          {/* Stepper */}
          <div className="checkout-steps">
            {steps.map((s, i) => (
              <React.Fragment key={s.num}>
                <div
                  className={`checkout-step ${step === s.num ? 'active' : step > s.num ? 'completed' : ''} ${step > s.num ? 'clickable' : ''}`}
                  onClick={() => step > s.num && setStep(s.num as Step)}
                >
                  <div className="step-number">
                    {step > s.num ? <Check size={18} strokeWidth={3} /> : s.num}
                  </div>
                  <div className="step-info">
                    <span className="step-title">
                      {s.label}
                    </span>
                    <span className="step-subtitle">
                      {s.subtitle}
                    </span>
                  </div>
                </div>
                {i < steps.length - 1 && (
                  <div className={`step-connector ${step > s.num ? 'completed' : ''}`} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 1140, paddingTop: 32 }}>
        <div className="checkout-page-layout">
          {/* Main Checkout Box */}
          <div>
            {/* ─── STEP 1: ADDRESS ─── */}
            {step === 1 && (
              <div style={{ background: 'white', borderRadius: 24, padding: 32, border: '1px solid #E2E8F8', boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                  <div>
                    <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <MapPin size={22} color="#1565C0" /> 1. Select Delivery Address
                    </h2>
                    <p style={{ color: '#64748B', fontSize: '0.85rem' }}>Where should we deliver your Sportika athletic gear?</p>
                  </div>
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setNewAddr({
                        name: user?.name || '',
                        phone: user?.phone || '',
                        line1: '',
                        line2: '',
                        city: 'Pune',
                        state: 'Maharashtra',
                        pincode: '411001',
                        country: 'India',
                        isDefault: addresses.length === 0,
                        type: 'home',
                      });
                      setIsAddAddressOpen(true);
                    }}
                    id="checkout-add-address-btn"
                  >
                    <Plus size={14} /> Add New Address
                  </button>
                </div>

                {addresses.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px 20px', background: '#F8FAFC', borderRadius: 16, border: '1.5px dashed #CBD5E1', marginBottom: 20 }}>
                    <p style={{ color: '#64748B', marginBottom: 16 }}>No delivery address found on your account.</p>
                    <button className="btn btn-primary" onClick={() => setIsAddAddressOpen(true)}>+ Enter Address</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24 }}>
                    {addresses.map((addr, i) => (
                      <div
                        key={addr.id}
                        className={`payment-option ${selectedAddressIndex === i ? 'active' : ''}`}
                        onClick={() => setSelectedAddressIndex(i)}
                        style={{ cursor: 'pointer', padding: 18, borderRadius: 16 }}
                      >
                        <input
                          type="radio"
                          name="addressRadio"
                          checked={selectedAddressIndex === i}
                          onChange={() => setSelectedAddressIndex(i)}
                          style={{ marginTop: 4 }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1rem', color: '#0F172A' }}>
                              {addr.name}
                            </span>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {addr.isDefault && <span className="badge badge-primary">Default</span>}
                              <span style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: '#E2E8F0', color: '#475569' }}>
                                {addr.type}
                              </span>
                            </div>
                          </div>
                          <p style={{ fontSize: '0.875rem', color: '#475569', lineHeight: 1.6, margin: 0 }}>
                            {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}<br />
                            {addr.city}, {addr.state} — <strong>{addr.pincode}</strong><br />
                            📞 Contact: {addr.phone}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  className="btn btn-primary btn-lg"
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  onClick={() => setStep(2)}
                  disabled={addresses.length === 0}
                  id="continue-to-payment-btn"
                >
                  Proceed to Payment Options <ArrowRight size={18} />
                </button>
              </div>
            )}

            {/* ─── STEP 2: PAYMENT ─── */}
            {step === 2 && (
              <div style={{ background: 'white', borderRadius: 24, padding: 32, border: '1px solid #E2E8F8', boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
                <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.35rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CreditCard size={22} color="#1565C0" /> 2. Choose Payment Method
                </h2>
                <p style={{ color: '#64748B', fontSize: '0.85rem', marginBottom: 24 }}>
                  Online payments are processed by Razorpay (PCI-DSS Level 1). Sportika never sees or stores your card or UPI details.
                </p>

                {onlineStatus === 'unavailable' && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, background: '#FFFBEB', border: '1px solid #FCD34D', color: '#92400E', borderRadius: 14, padding: '12px 16px', marginBottom: 18, fontSize: '0.85rem' }}>
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>Online payments are temporarily unavailable. You can still place your order with Cash on Delivery.</span>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24 }}>
                  {([
                    {
                      id: 'upi' as const,
                      icon: '📱',
                      title: 'UPI (GPay / PhonePe / Paytm / BHIM)',
                      subtitle: 'Pay instantly from any UPI app or by scanning a QR code',
                    },
                    {
                      id: 'razorpay' as const,
                      icon: '💳',
                      title: 'Cards, NetBanking & Wallets',
                      subtitle: 'Visa, Mastercard, RuPay, 50+ banks and popular wallets with 3-D Secure',
                    },
                  ]).map((option) => {
                    const disabled = onlineStatus === 'unavailable';
                    const selected = paymentMethod === option.id;
                    return (
                      <React.Fragment key={option.id}>
                        <div
                          className={`payment-option ${selected ? 'active' : ''}`}
                          onClick={() => !disabled && setPaymentMethod(option.id)}
                          aria-disabled={disabled}
                          style={{ cursor: disabled ? 'not-allowed' : 'pointer', padding: 18, borderRadius: 16, opacity: disabled ? 0.55 : 1 }}
                          id={`payment-option-${option.id}`}
                        >
                          <input type="radio" checked={selected} disabled={disabled} onChange={() => setPaymentMethod(option.id)} />
                          <span style={{ fontSize: '1.6rem' }}>{option.icon}</span>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1rem', color: '#0F172A' }}>
                              {option.title}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                              {option.subtitle}
                            </div>
                          </div>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#1565C0', background: '#EFF6FF', borderRadius: 6, padding: '3px 8px', whiteSpace: 'nowrap' }}>
                            via Razorpay
                          </span>
                        </div>

                        {selected && !disabled && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#F8FAFC', borderRadius: 16, padding: '14px 18px', border: '1px solid #E2E8F8', marginLeft: 28, fontSize: '0.825rem', color: '#475569' }}>
                            <ShieldCheck size={18} color="#16A34A" style={{ flexShrink: 0 }} />
                            <span>
                              {onlineStatus === 'checking'
                                ? 'Checking online payment availability…'
                                : "After you review your order, Razorpay's secure payment window will open to complete the payment."}
                            </span>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Option: COD */}
                  <div
                    className={`payment-option ${paymentMethod === 'cod' ? 'active' : ''}`}
                    onClick={() => setPaymentMethod('cod')}
                    style={{ cursor: 'pointer', padding: 18, borderRadius: 16 }}
                  >
                    <input type="radio" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                    <span style={{ fontSize: '1.6rem' }}>💵</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1rem', color: '#0F172A' }}>
                        Cash on Delivery (COD)
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                        Pay cash or UPI upon package handover at your doorstep
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12 }}>
                  <button className="btn btn-ghost" onClick={() => setStep(1)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ArrowLeft size={16} /> Back to Address
                  </button>
                  <button
                    className="btn btn-primary btn-lg"
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    onClick={() => setStep(3)}
                    id="continue-to-review-btn"
                  >
                    Review Order Summary <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}

            {/* ─── STEP 3: REVIEW & PLACE ─── */}
            {step === 3 && (
              <div style={{ background: 'white', borderRadius: 24, padding: 32, border: '1px solid #E2E8F8', boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
                <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.35rem', marginBottom: 20 }}>
                  3. Review Order & Place
                </h2>

                {/* Items Breakdown */}
                <div style={{ marginBottom: 24 }}>
                  <h4 style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.95rem', color: '#0F172A', marginBottom: 12 }}>
                    Items in Shipment ({items.length})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {items.map((item) => (
                      <div
                        key={`${item.productId}-${item.size}-${item.color}`}
                        style={{ display: 'flex', gap: 14, padding: '12px 16px', background: '#F8FAFC', borderRadius: 14, border: '1px solid #F1F5F9' }}
                      >
                        <img
                          src={item.product.images[0]}
                          alt={item.product.name}
                          style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover' }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.9rem', color: '#0F172A' }}>
                            {item.product.name}
                          </div>
                          <div style={{ fontSize: '0.775rem', color: '#64748B', marginTop: 2 }}>
                            Size: <strong style={{ color: '#0F172A' }}>{item.size}</strong> · Color: {item.color} · Qty: {item.quantity}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#1565C0', fontSize: '1rem' }}>
                            ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Delivery & Payment verification */}
                <div className="responsive-grid-2" style={{ gap: 16, marginBottom: 28 }}>
                  <div style={{ background: '#F8FAFC', borderRadius: 14, padding: 16, border: '1px solid #E2E8F8' }}>
                    <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '0.85rem', color: '#1565C0', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} /> Delivering To
                    </div>
                    <div style={{ fontSize: '0.825rem', color: '#475569', lineHeight: 1.5 }}>
                      <strong>{currentAddress?.name}</strong><br />
                      {currentAddress?.line1}, {currentAddress?.city}<br />
                      {currentAddress?.state} — {currentAddress?.pincode}
                    </div>
                  </div>

                  <div style={{ background: '#F8FAFC', borderRadius: 14, padding: 16, border: '1px solid #E2E8F8' }}>
                    <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '0.85rem', color: '#1565C0', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CreditCard size={14} /> Payment Choice
                    </div>
                    <div style={{ fontSize: '0.825rem', color: '#475569', lineHeight: 1.5 }}>
                      Mode: <strong>{PAYMENT_LABELS[paymentMethod]}</strong><br />
                      {paymentMethod === 'cod' ? 'Pay upon delivery' : 'Prepaid securely online'}
                    </div>
                  </div>
                </div>

                {paymentIssue && (
                  <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', borderRadius: 14, padding: '12px 16px', marginBottom: 18, fontSize: '0.85rem', lineHeight: 1.5 }}>
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div>{paymentIssue}</div>
                      {unconfirmed && (
                        <button
                          type="button"
                          onClick={handleDiscardUnconfirmed}
                          disabled={loading}
                          style={{ marginTop: 8, background: 'none', border: 'none', padding: 0, color: '#991B1B', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
                          id="discard-unconfirmed-payment-btn"
                        >
                          I wasn't charged, start a new payment
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Terms & Conditions Acceptance */}
                <label
                  htmlFor="accept-terms-checkbox"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '14px 16px',
                    borderRadius: 12,
                    background: acceptedTerms ? '#F0FDF4' : '#F8FAFF',
                    border: `1.5px solid ${acceptedTerms ? '#86EFAC' : '#E2E8F8'}`,
                    marginBottom: 18,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    color: '#334155',
                    lineHeight: 1.5,
                  }}
                >
                  <input
                    id="accept-terms-checkbox"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    style={{ marginTop: 3, width: 16, height: 16, accentColor: '#1565C0', cursor: 'pointer' }}
                  />
                  <span>
                    I have read and agree to the{' '}
                    <Link to="/terms" target="_blank" style={{ color: '#1565C0', fontWeight: 700, textDecoration: 'underline' }}>
                      Terms &amp; Conditions
                    </Link>{' '}
                    and{' '}
                    <Link to="/privacy" target="_blank" style={{ color: '#1565C0', fontWeight: 700, textDecoration: 'underline' }}>
                      Privacy Policy
                    </Link>{' '}
                    before processing payment.
                  </span>
                </label>

                {/* Place Order CTA */}
                <div style={{ display: 'flex', gap: 12 }}>
                  <button className="btn btn-ghost" onClick={() => setStep(2)}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  {unconfirmed ? (
                    <button
                      className="btn btn-primary btn-lg"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: '1.05rem', fontWeight: 800 }}
                      onClick={handleCheckPaymentStatus}
                      disabled={loading}
                      id="check-payment-status-btn"
                    >
                      {loading ? '⏳ Checking payment...' : '🔄 Check payment status'}
                    </button>
                  ) : (
                  <button
                    className="btn btn-secondary btn-lg"
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      opacity: !acceptedTerms && !loading ? 0.6 : 1,
                      cursor: !acceptedTerms && !loading ? 'not-allowed' : 'pointer',
                    }}
                    onClick={handlePlaceOrder}
                    disabled={loading || !acceptedTerms}
                    id="place-order-submit-btn"
                  >
                    {loading ? (
                      <span>{paymentMethod === 'cod' ? '⏳ Processing Order...' : '⏳ Waiting for payment...'}</span>
                    ) : paymentMethod === 'cod' ? (
                      <>⚡ Place Order · ₹{total.toLocaleString('en-IN')}</>
                    ) : (
                      <><Lock size={18} /> Pay ₹{total.toLocaleString('en-IN')} Securely</>
                    )}
                  </button>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16, color: '#64748B', fontSize: '0.775rem' }}>
                  <Shield size={14} color="#16A34A" /> 100% Purchase Protection · 7-Day Easy Returns
                </div>
              </div>
            )}
          </div>

          {/* Right Summary Card */}
          <div style={{ position: 'sticky', top: 88 }}>
            <div style={{ background: 'white', borderRadius: 24, padding: 26, border: '1px solid #E2E8F8', boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
              <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.15rem', marginBottom: 18 }}>Order Summary</h3>

              {/* Items List preview */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                {items.map((item) => (
                  <div key={`${item.productId}-${item.size}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', color: '#475569' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                      {item.product.name} ({item.size}) × {item.quantity}
                    </span>
                    <strong style={{ color: '#0F172A' }}>₹{(item.price * item.quantity).toLocaleString('en-IN')}</strong>
                  </div>
                ))}
              </div>

              {/* Coupon Code Section */}
              <div style={{ borderTop: '1px solid #E2E8F8', paddingTop: 14, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: '0.825rem', fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Tag size={14} color="#1565C0" /> Promo & Admin Coupons
                  </span>
                  {couponCode && (
                    <button
                      type="button"
                      onClick={() => {
                        removeCoupon();
                        setCheckoutCouponSuccess('');
                        setCheckoutCouponError('');
                      }}
                      style={{ fontSize: '0.75rem', color: '#DC2626', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Remove
                    </button>
                  )}
                </div>

                {couponCode ? (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: '#ECFDF5',
                    border: '1px dashed #059669',
                    color: '#065F46',
                    fontSize: '0.825rem',
                    fontWeight: 600
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Check size={14} color="#059669" /> Coupon <strong>{couponCode}</strong> applied!
                    </span>
                    <span style={{ color: '#059669', fontWeight: 800 }}>-₹{couponDiscount.toLocaleString('en-IN')}</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      placeholder="Enter code (e.g. SPORT20)"
                      value={checkoutCouponInput}
                      onChange={(e) => {
                        setCheckoutCouponInput(e.target.value.toUpperCase());
                        setCheckoutCouponError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCheckoutCoupon();
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: checkoutCouponError ? '1px solid #EF4444' : '1px solid #CBD5E1',
                        fontSize: '0.825rem',
                        textTransform: 'uppercase',
                        fontWeight: 600,
                        outline: 'none',
                        letterSpacing: '0.5px'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCheckoutCoupon()}
                      style={{
                        padding: '8px 16px',
                        borderRadius: 10,
                        background: '#0F172A',
                        color: 'white',
                        border: 'none',
                        fontSize: '0.825rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Apply
                    </button>
                  </div>
                )}

                {checkoutCouponError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#DC2626', fontSize: '0.75rem', marginTop: 6, fontWeight: 500 }}>
                    <AlertCircle size={13} /> {checkoutCouponError}
                  </div>
                )}
                {checkoutCouponSuccess && !couponCode && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#16A34A', fontSize: '0.75rem', marginTop: 6, fontWeight: 500 }}>
                    <Check size={13} /> {checkoutCouponSuccess}
                  </div>
                )}

                {/* Available Admin Coupons Pills */}
                {availableCoupons.filter((c) => c.active).length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, marginBottom: 6 }}>
                      Admin Coupons (click to apply):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {availableCoupons
                        .filter((c) => c.active)
                        .map((c) => {
                          const isApplied = couponCode === c.code;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => handleApplyCheckoutCoupon(c.code)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: 6,
                                border: isApplied ? '1px solid #16A34A' : '1px dashed #94A3B8',
                                background: isApplied ? '#F0FDF4' : '#F8FAFC',
                                color: isApplied ? '#16A34A' : '#334155',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4
                              }}
                              title={c.type === 'percentage' ? `${c.value}% OFF (min ₹${c.minOrder})` : `₹${c.value} OFF (min ₹${c.minOrder})`}
                            >
                              <span>{c.code}</span>
                              <span style={{ color: '#0284C7', fontWeight: 600, fontSize: '0.68rem' }}>
                                ({c.type === 'percentage' ? `${c.value}% OFF` : `₹${c.value} OFF`})
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Price Calculations */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid #E2E8F8', paddingTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span style={{ color: '#64748B' }}>Bag Subtotal</span>
                  <span style={{ fontWeight: 600 }}>₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span style={{ color: '#64748B' }}>Delivery Courier</span>
                  <span style={{ fontWeight: 700, color: shipping === 0 ? '#16A34A' : '#0F172A' }}>
                    {shipping === 0 ? 'FREE 🎉' : `₹${shipping}`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span style={{ color: '#64748B' }}>Standard GST (5%)</span>
                  <span style={{ fontWeight: 600 }}>₹{tax.toLocaleString('en-IN')}</span>
                </div>
                {couponDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', color: '#16A34A', fontWeight: 700 }}>
                    <span>Coupon ({couponCode})</span>
                    <span>-₹{couponDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Grand Total */}
              <div style={{ borderTop: '1.5px solid #E2E8F8', marginTop: 14, paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1rem', color: '#0F172A' }}>Total Payable</span>
                <span style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '1.4rem', color: '#1565C0' }}>
                  ₹{total.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── MODAL: INLINE ADD ADDRESS ─── */}
      {isAddAddressOpen && (
        <div className="modal-overlay" onClick={() => setIsAddAddressOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem' }}>New Delivery Address</h3>
              <button onClick={() => setIsAddAddressOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddNewAddress}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <button
                  type="button"
                  disabled={detectingLocation}
                  onClick={async () => {
                    setDetectingLocation(true);
                    try {
                      const detected = await detectCurrentAddress();
                      setNewAddr((f) => ({
                        ...f,
                        line1: detected.line1 || f.line1,
                        line2: detected.line2 || f.line2,
                        city: detected.city || f.city,
                        state: detected.state || f.state,
                        pincode: detected.pincode || f.pincode,
                      }));
                      addNotification('success', 'Location detected and filled!');
                    } catch (err: any) {
                      addNotification('error', err.message || 'Could not detect location.');
                    } finally {
                      setDetectingLocation(false);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1.5px dashed #3D52D5',
                    background: '#F0F4FF',
                    color: '#3D52D5',
                    fontFamily: 'Outfit',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: detectingLocation ? 'wait' : 'pointer',
                  }}
                >
                  {detectingLocation ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <LocateFixed size={16} />}
                  <span>{detectingLocation ? 'Detecting your location...' : 'Auto-Detect Current Location'}</span>
                </button>

                <div className="responsive-grid-2" style={{ gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Full Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAddr.name}
                      onChange={(e) => setNewAddr((f) => ({ ...f, name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone *</label>
                    <input
                      type="tel"
                      className="form-input"
                      value={newAddr.phone}
                      onChange={(e) => setNewAddr((f) => ({ ...f, phone: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Flat / House No. / Building *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={newAddr.line1}
                    onChange={(e) => setNewAddr((f) => ({ ...f, line1: e.target.value }))}
                    placeholder="e.g. Flat 301, Marvel Residency"
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Landmark / Street (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    value={newAddr.line2}
                    onChange={(e) => setNewAddr((f) => ({ ...f, line2: e.target.value }))}
                    placeholder="e.g. Opposite City Sports Club"
                  />
                </div>

                <div className="responsive-grid-3" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">City *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAddr.city}
                      onChange={(e) => setNewAddr((f) => ({ ...f, city: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">State *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAddr.state}
                      onChange={(e) => setNewAddr((f) => ({ ...f, state: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">PIN Code *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAddr.pincode}
                      onChange={(e) => setNewAddr((f) => ({ ...f, pincode: e.target.value }))}
                      maxLength={6}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setIsAddAddressOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" id="save-checkout-address-btn">Save & Deliver Here</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
