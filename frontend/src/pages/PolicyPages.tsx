import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, RefreshCw, Shield, FileText, Mail, Phone,
  MapPin, HelpCircle, ChevronDown, ChevronUp, Check, Send, Download, ExternalLink, Lock
} from 'lucide-react';
import { useUIStore } from '../store';

function PolicyPdfDownloadPage({
  title,
  subtitle,
  pdfUrl,
  fileName,
  icon,
}: {
  title: string;
  subtitle: string;
  pdfUrl: string;
  fileName: string;
  icon: React.ReactNode;
}) {
  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 820 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            {icon}
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{title}</h1>
          </div>
          <p style={{ opacity: 0.85, fontSize: '0.98rem' }}>{subtitle}</p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 820, paddingTop: 40 }}>
        <div style={{
          background: 'white',
          borderRadius: 24,
          padding: '36px 28px',
          border: '1px solid #E2E8F8',
          boxShadow: '0 4px 20px rgba(27,31,59,0.05)',
          textAlign: 'center',
        }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: '#EFF6FF', color: '#1565C0',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 18px',
          }}>
            <Lock size={28} />
          </div>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.35rem', color: '#0F172A', marginBottom: 10 }}>
            Official Read-Only Document
          </h2>
          <p style={{ color: '#64748B', fontSize: '0.95rem', lineHeight: 1.7, maxWidth: 520, margin: '0 auto 28px' }}>
            For security and document integrity, this policy is not displayed or editable on the web page. You may download or read the official read-only PDF below.
          </p>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href={pdfUrl}
              download={fileName}
              className="btn btn-primary btn-lg"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
            >
              <Download size={18} /> Download Official PDF
            </a>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline btn-lg"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
            >
              <ExternalLink size={18} /> Read PDF
            </a>
          </div>

          <p style={{ marginTop: 28, fontSize: '0.82rem', color: '#94A3B8' }}>
            Questions? Contact <Link to="/support" style={{ color: '#1565C0', fontWeight: 600 }}>Sportika Support</Link> or email <a href="mailto:support@sportika.in" style={{ color: '#1565C0', fontWeight: 600 }}>support@sportika.in</a>.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── 1. SHIPPING, EXCHANGE & RETURN POLICY ──
export function ShippingPolicyPage() {
  return (
    <PolicyPdfDownloadPage
      title="Shipping, Exchange & Return Policy"
      subtitle="Official Sportika PDF Document (Read-Only)"
      pdfUrl="/docs/Sportika_Shipping_and_Exchange_Policy.pdf"
      fileName="Sportika_Shipping_and_Exchange_Policy.pdf"
      icon={<Truck size={32} />}
    />
  );
}

// ── 2. RETURN & REFUND POLICY ──
export function ReturnPolicyPage() {
  return <ShippingPolicyPage />;
}

// ── 3. PRIVACY POLICY ──
export function PrivacyPolicyPage() {
  return (
    <PolicyPdfDownloadPage
      title="Privacy Policy & Security"
      subtitle="Official Sportika PDF Document (Read-Only)"
      pdfUrl="/docs/Sportika_Privacy_Policy.pdf"
      fileName="Sportika_Privacy_Policy.pdf"
      icon={<Shield size={32} />}
    />
  );
}

// ── 4. TERMS OF SERVICE ──
export function TermsPage() {
  return (
    <PolicyPdfDownloadPage
      title="Terms and Conditions"
      subtitle="Official Sportika PDF Document (Read-Only)"
      pdfUrl="/docs/Sportika_Terms_and_Conditions.pdf"
      fileName="Sportika_Terms_and_Conditions.pdf"
      icon={<FileText size={32} />}
    />
  );
}

// ── 5. CONTACT US ──
export function ContactPage() {
  const { addNotification } = useUIStore();
  const [sent, setSent] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', subject: 'Order Inquiry', message: '' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const apiBase =
        (import.meta as any).env?.VITE_API_URL ||
        (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
          ? '/api'
          : 'http://localhost:3001/api');
      await fetch(`${apiBase}/support`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
    } catch {
      // keep friendly confirmation if offline
    }
    setSent(true);
    addNotification('success', 'Your inquiry has been received! We will reply within 4 hours.');
  };

  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 1000 }}>
          <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2.2rem', marginBottom: 8 }}>Get in Touch with Sportika</h1>
          <p style={{ opacity: 0.85, fontSize: '1rem' }}>We're here to help athletes, coaches, and sports lovers perform at their best.</p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 1000, paddingTop: 40 }}>
        <div className="responsive-support-layout" style={{ gap: 32 }}>
          {/* Contact Details */}
          <div>
            <div style={{ background: 'white', borderRadius: 24, padding: 32, border: '1px solid #E2E8F8', marginBottom: 24, boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
              <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', marginBottom: 20 }}>Support Channels</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ display: 'flex', gap: 14 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 12, background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1565C0', flexShrink: 0 }}>
                    <Mail size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Customer Support</div>
                    <div style={{ color: '#64748B', fontSize: '0.85rem' }}>support@sportika.in</div>
                    <div style={{ color: '#16A34A', fontSize: '0.75rem', fontWeight: 600 }}>Avg. response: &lt; 2 hours</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 14 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 12, background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1565C0', flexShrink: 0 }}>
                    <Phone size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Support Phone / WhatsApp</div>
                    <div style={{ color: '#64748B', fontSize: '0.85rem' }}>
                      <a href="tel:+918975494046" style={{ color: '#1565C0', fontWeight: 600, textDecoration: 'none' }}>+91 8975494046</a>
                    </div>
                    <div style={{ color: '#64748B', fontSize: '0.75rem' }}>Mon - Sat: 9:00 AM - 8:00 PM IST</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 14 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 12, background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1565C0', flexShrink: 0 }}>
                    <MapPin size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Central Logistics & HQ</div>
                    <div style={{ color: '#64748B', fontSize: '0.85rem', lineHeight: 1.5 }}>
                      Plot 42, Sportika Logistics Park<br />
                      Shivajinagar, Pune, Maharashtra 411005
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Inquiry Form */}
          <div style={{ background: 'white', borderRadius: 24, padding: 36, border: '1px solid #E2E8F8', boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
            {sent ? (
              <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                <div style={{ width: 64, height: 64, background: '#DCFCE7', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16A34A', margin: '0 auto 16px' }}>
                  <Check size={32} />
                </div>
                <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.4rem', marginBottom: 8 }}>Message Sent!</h3>
                <p style={{ color: '#64748B', marginBottom: 20 }}>Our customer support team is reviewing your message and will reach out shortly.</p>
                <button className="btn btn-outline btn-sm" onClick={() => setSent(false)}>Send Another Message</button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', marginBottom: 4 }}>Send Us a Message</h3>
                <div className="responsive-grid-2" style={{ gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Your Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      value={contactForm.name}
                      onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email Address *</label>
                    <input
                      type="email"
                      className="form-input"
                      value={contactForm.email}
                      onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="responsive-grid-2" style={{ gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Mobile Number</label>
                    <input
                      type="tel"
                      className="form-input"
                      value={contactForm.phone}
                      onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Subject</label>
                    <select
                      className="form-input"
                      value={contactForm.subject}
                      onChange={(e) => setContactForm((f) => ({ ...f, subject: e.target.value }))}
                    >
                      <option value="Order Inquiry">Order & Delivery Status</option>
                      <option value="Size Exchange">Size Exchange or Return</option>
                      <option value="Bulk Order">Bulk / Team Uniforms</option>
                      <option value="Feedback">Feedback / Suggestions</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Your Message *</label>
                  <textarea
                    className="form-input"
                    rows={4}
                    value={contactForm.message}
                    onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="Tell us how we can assist you..."
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-lg" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Send size={16} /> Submit Inquiry
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 6. FAQ PAGE ──
export function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs = [
    {
      q: 'How do I track my order once placed?',
      a: 'As soon as your order is confirmed, you will receive a tracking link via SMS. You can also visit our My Orders portal at any time to view a live vertical progress timeline with courier updates.',
    },
    {
      q: 'What is your size exchange policy?',
      a: 'We offer free, 7-day hassle-free size exchanges. If your athletic apparel is slightly tight or loose, go to your Orders page, click on Return / Exchange, and our team will arrange a doorstep replacement.',
    },
    {
      q: 'What payment modes are accepted on Sportika?',
      a: 'We support all major payment methods including Google Pay, PhonePe, Paytm, BHIM UPI, Visa, Mastercard, RuPay cards, and Cash on Delivery (COD).',
    },
    {
      q: 'Are your fabrics sweat-wicking and suitable for high-intensity training?',
      a: 'Yes! Every Sportika product is engineered with active microfiber technology featuring 4-way stretch, anti-odor silver ion coating, and rapid moisture-wicking properties tested by professional athletes.',
    },
    {
      q: 'How do I apply a discount coupon code?',
      a: 'You can apply promo coupons such as SPORT20, WELCOME10, or FLAT500 directly in your Cart Drawer, the Cart Page, or during Step 3 of Checkout.',
    },
  ];

  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 840 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <HelpCircle size={32} />
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2.2rem' }}>Frequently Asked Questions</h1>
          </div>
          <p style={{ opacity: 0.85, fontSize: '1rem' }}>
            Find quick answers to common questions about orders, payments, sizing, and delivery.
          </p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 840, paddingTop: 40 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                style={{
                  background: 'white', borderRadius: 18, border: `1.5px solid ${isOpen ? '#1565C0' : '#E2E8F8'}`,
                  overflow: 'hidden', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                }}
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  style={{
                    width: '100%', padding: '20px 24px', background: 'none', border: 'none',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    cursor: 'pointer', textAlign: 'left'
                  }}
                >
                  <span style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '1.05rem', color: isOpen ? '#1565C0' : '#0F172A' }}>
                    {faq.q}
                  </span>
                  {isOpen ? <ChevronUp size={20} color="#1565C0" /> : <ChevronDown size={20} color="#64748B" />}
                </button>
                {isOpen && (
                  <div style={{ padding: '0 24px 22px', color: '#475569', fontSize: '0.925rem', lineHeight: 1.7, borderTop: '1px solid #F1F5F9', paddingTop: 14 }}>
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
