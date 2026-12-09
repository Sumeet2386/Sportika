import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, RefreshCw, Shield, FileText, Mail, Phone,
  MapPin, HelpCircle, ChevronDown, ChevronUp, Check, Send
} from 'lucide-react';
import { useUIStore } from '../store';

// Shared Contact Information block for policy pages
function PolicyContactTable() {
  return (
    <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid #E2E8F8' }}>
      <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 10 }}>Contact Information</h2>
      <p style={{ marginBottom: 16 }}>
        For any questions, requests, or assistance regarding this policy, please contact Sportika using the details below:
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem' }}>
        <tbody>
          <tr>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A', width: '36%', background: '#F8FAFC' }}>Support Email</td>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>
              <a href="mailto:support@sportika.in" style={{ color: '#1565C0', fontWeight: 600 }}>support@sportika.in</a> / <a href="mailto:rohanpawar4046@gmail.com" style={{ color: '#1565C0', fontWeight: 600 }}>rohanpawar4046@gmail.com</a>
            </td>
          </tr>
          <tr>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A', background: '#F8FAFC' }}>Phone / WhatsApp</td>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>+91 1800-776-784 (Mon–Sat, 9 AM – 8 PM IST)</td>
          </tr>
          <tr>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A', background: '#F8FAFC' }}>Business Address</td>
            <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Plot 42, Sportika Logistics Park, Shivajinagar, Pune, Maharashtra 411005, India</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ── 1. SHIPPING, EXCHANGE & RETURN POLICY ──
export function ShippingPolicyPage() {
  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 900 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <Truck size={32} />
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2.2rem' }}>Shipping, Exchange &amp; Return Policy</h1>
          </div>
          <p style={{ opacity: 0.85, fontSize: '1rem' }}>
            Last Updated: December 2026 | Global Delivery, Size Exchange &amp; Print Quality Guarantee
          </p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 900, paddingTop: 40 }}>
        <div style={{ background: 'white', borderRadius: 24, padding: 40, border: '1px solid #E2E8F8', color: '#475569', lineHeight: 1.8, boxShadow: '0 2px 14px rgba(27,31,59,0.03)' }}>
          <p style={{ marginBottom: 24 }}>
            Sportika is committed to delivering high-quality sports and graphic apparel across the globe. Please review our shipping timelines, size exchange rules, and print defect coverage below.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 10 }}>1. Order Processing Time</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Made-to-Order &amp; Print Care:</strong> Every T-shirt, hoodie, sweatshirt, and cap is inspected and prepared with care. Standard orders are processed and dispatched within 2–4 business days.</li>
            <li><strong>Custom Printed Orders:</strong> Orders involving custom customer-submitted graphics may require an additional 1–2 business days for artwork verification and printing.</li>
            <li><strong>Tracking Notification:</strong> Once dispatched, you will receive a tracking link via email and/or SMS/WhatsApp to monitor your shipment in real time.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 10 }}>2. Domestic &amp; Global Shipping</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Domestic Deliveries (India):</strong> Typically delivered within 3–7 business days after dispatch, depending on your pin code and courier connectivity.</li>
            <li><strong>International / Global Deliveries:</strong> We ship worldwide to global sports fans and customers. International transit typically takes 7–15 business days after dispatch, depending on destination country and local customs clearance.</li>
            <li><strong>Shipping Charges:</strong> Shipping rates are calculated automatically at checkout based on order weight and delivery destination (Free domestic shipping on orders ₹999 and above; ₹99 flat standard fee below ₹999).</li>
            <li><strong>Customs, Duties &amp; Taxes:</strong> For international shipments, any import duties, customs fees, or local taxes levied by the destination country are payable by the customer upon delivery.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 10 }}>3. Size Exchange Policy (7 Days)</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Eligibility Window:</strong> If the size you ordered does not fit properly, you may request a size exchange within 7 days of receiving your order.</li>
            <li><strong>Condition Requirements:</strong> To qualify for a size exchange, the item must be completely unused, unwashed, unworn, free of stains/perfume/odor, and returned in its original packaging with all brand tags intact.</li>
            <li><strong>Stock Availability:</strong> Size exchanges are subject to availability of the requested replacement size. If the desired size is out of stock, we will offer store credit or an alternative product of equal value.</li>
            <li><strong>Custom Print Note:</strong> Custom-printed apparel made with your personal name, photo, or custom design is not eligible for size exchange unless damaged or misprinted—please check the <Link to="/size-guide" style={{ color: '#1565C0', fontWeight: 700 }}>Size Chart</Link> carefully before placing custom orders.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 10 }}>4. Damaged Product or Print/Design Defect Guarantee (48 Hours)</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Full Protection:</strong> If you receive an item with fabric damage, stitching defects, wrong product/size sent by us, or a print/design defect, Sportika will replace it at zero additional cost.</li>
            <li><strong>How to Report:</strong> Please contact our support team within 48 hours of delivery with your Order ID and clear photos or a continuous unboxing video clearly showing the issue and the shipping label.</li>
            <li><strong>Resolution:</strong> Once verified by our quality team, we will dispatch a fresh replacement piece promptly (or issue a full refund if a replacement cannot be fulfilled).</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 10 }}>5. Order Cancellations</h2>
          <p style={{ marginBottom: 24 }}>
            Orders may be cancelled within 12 hours of placement, provided printing or dispatch has not yet begun. Once an order enters print production or is handed over to the courier, it cannot be cancelled.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A', marginBottom: 12 }}>6. Summary Table — Quick Reference</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92rem', marginBottom: 12 }}>
            <thead>
              <tr style={{ background: '#0F172A', color: 'white', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px' }}>Scenario</th>
                <th style={{ padding: '12px 14px' }}>Window</th>
                <th style={{ padding: '12px 14px' }}>Resolution &amp; Conditions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A' }}>Order Cancellation</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Within 12 hours</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Full refund if printing/dispatch has not started</td>
              </tr>
              <tr>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A' }}>Size Exchange (Standard)</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Within 7 days of delivery</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Free/standard size swap; item must be unused with tags</td>
              </tr>
              <tr>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A' }}>Damaged / Print Defect</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Within 48 hours of delivery</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Free replacement or full refund with unboxing photo/video</td>
              </tr>
              <tr>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0', fontWeight: 700, color: '#0F172A' }}>Custom-Printed Items</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>48 hours (defects only)</td>
                <td style={{ padding: '12px 14px', border: '1px solid #E2E8F0' }}>Eligible only if damaged, misprinted, or wrong item sent</td>
              </tr>
            </tbody>
          </table>

          <PolicyContactTable />
        </div>
      </div>
    </div>
  );
}

// ── 2. RETURN & REFUND POLICY ──
export function ReturnPolicyPage() {
  return <ShippingPolicyPage />;
}

// ── 3. PRIVACY POLICY ──
export function PrivacyPolicyPage() {
  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 900 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <Shield size={32} />
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2.2rem' }}>Privacy Policy</h1>
          </div>
          <p style={{ opacity: 0.85, fontSize: '1rem' }}>
            Last Updated: December 2026 | How Sportika Collects, Uses &amp; Protects Your Data
          </p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 900, paddingTop: 40 }}>
        <div style={{ background: 'white', borderRadius: 24, padding: 40, border: '1px solid #E2E8F8', color: '#475569', lineHeight: 1.8 }}>
          <p style={{ marginBottom: 24 }}>
            At Sportika ("we," "our," or "us"), we respect your privacy and are committed to safeguarding the personal information you share with us while browsing our store, placing global orders, or submitting custom printing artwork.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>1. Information We Collect</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Personal &amp; Contact Details:</strong> Name, email address, phone/WhatsApp number, billing address, and international/domestic shipping address provided during account registration or checkout.</li>
            <li><strong>Order &amp; Custom Design Files:</strong> Product selections, garment sizes, order history, and any custom artwork, images, logos, or text uploaded for custom printing.</li>
            <li><strong>Payment Information:</strong> Transaction references and payment method status. Note: Full card numbers, UPI PINs, and net banking credentials are processed securely via encrypted third-party payment gateways and are never stored on Sportika servers.</li>
            <li><strong>Device &amp; Browsing Data:</strong> IP address, browser type, device information, referring URLs, and cookie/analytics data collected automatically to improve website speed, security, and user experience.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>2. How We Use Your Information</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Order Fulfillment &amp; Custom Printing:</strong> To process payments, print your selected or custom designs, package items, and coordinate domestic or global courier deliveries.</li>
            <li><strong>Customer Support &amp; Exchanges:</strong> To handle size exchange requests, resolve damaged/defective print claims, and send order confirmation or tracking updates.</li>
            <li><strong>Site Optimization &amp; Security:</strong> To detect and prevent fraudulent transactions, optimize mobile/desktop store performance, and understand product preferences.</li>
            <li><strong>Marketing Communications (Optional):</strong> To share new sports apparel drops, offers, or promotions only if you have opted in; you may unsubscribe at any time.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>3. Custom Artwork Confidentiality</h2>
          <p style={{ marginBottom: 24 }}>
            Custom graphics, logos, or photos uploaded by you are used strictly for fulfilling your specific print order. Sportika does not sell, publish, or redistribute your private custom designs to third parties without your explicit permission.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>4. Sharing of Information with Third Parties</h2>
          <p style={{ marginBottom: 12 }}>
            We never sell or rent your personal data. We share necessary information with trusted operational partners required to run our business:
          </p>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Payment Gateways:</strong> Authorized payment processors supporting UPI, credit/debit cards, net banking, and international payments.</li>
            <li><strong>Shipping &amp; Logistics Partners:</strong> Domestic and international courier carriers and customs authorities to deliver your parcel.</li>
            <li><strong>Website &amp; Analytics Providers:</strong> Secure hosting, cloud storage, and analytics tools bound by strict confidentiality and data protection standards.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>5. Cookies &amp; Tracking Technologies</h2>
          <p style={{ marginBottom: 24 }}>
            Sportika uses cookies and similar technologies to keep items in your shopping cart, remember currency/region preferences, and analyze site traffic. You can disable cookies through your browser settings, though certain checkout features may be affected.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>6. Data Security &amp; Retention</h2>
          <p style={{ marginBottom: 24 }}>
            We implement industry-standard SSL encryption, secure access controls, and regular security monitoring to protect your data against unauthorized access or disclosure. We retain order records only as long as necessary for customer support, tax, accounting, and legal compliance.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>7. Your Privacy Rights</h2>
          <p style={{ marginBottom: 0 }}>
            Depending on your region (including India's DPDP Act, GDPR, or similar privacy laws), you have the right to request access to, correction of, or deletion of your personal data, or withdraw consent for marketing communications by contacting us.
          </p>

          <PolicyContactTable />
        </div>
      </div>
    </div>
  );
}

// ── 4. TERMS OF SERVICE ──
export function TermsPage() {
  return (
    <div style={{ background: '#F8FAFF', minHeight: '85vh', paddingBottom: 64 }}>
      <div style={{ background: 'linear-gradient(135deg, #1565C0, #0D47A1)', color: 'white', padding: '48px 0 36px' }}>
        <div className="container" style={{ maxWidth: 900 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <FileText size={32} />
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '2.2rem' }}>Terms and Conditions</h1>
          </div>
          <p style={{ opacity: 0.85, fontSize: '1rem' }}>
            Last Updated: December 2026 | Applicable to Global Website &amp; Store Operations
          </p>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 900, paddingTop: 40 }}>
        <div style={{ background: 'white', borderRadius: 24, padding: 40, border: '1px solid #E2E8F8', color: '#475569', lineHeight: 1.8 }}>
          <p style={{ marginBottom: 24 }}>
            Welcome to Sportika ("we," "our," or "us"). By accessing, browsing, or purchasing products from our website, you acknowledge that you have read, understood, and agree to be bound by the following Terms and Conditions.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>1. General &amp; Eligibility</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Age &amp; Supervision:</strong> By using this website, you confirm that you are at least 18 years old or accessing the website under the supervision of a parent or legal guardian.</li>
            <li><strong>Right to Modify:</strong> We reserve the right to update, modify, or replace any part of these Terms and Conditions at any time without prior notice. Updated terms take effect immediately upon posting on the website.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>2. Products, Artwork &amp; Print Disclaimer</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Product Range:</strong> Sportika specializes in sports-themed and graphic-designed apparel, including T-shirts, hoodies, sweatshirts, caps, and related accessories, alongside custom printing services.</li>
            <li><strong>Color &amp; Print Variations:</strong> Product images and digital mockups displayed on the website are for visual reference. Due to screen display calibrations and printing processes, slight variations in fabric shade, print placement, or ink tone may occur.</li>
            <li><strong>Size Chart &amp; Measurements:</strong> Customers are advised to review the <Link to="/size-guide" style={{ color: '#1565C0', fontWeight: 700 }}>Size Chart</Link> carefully prior to placing an order. A minor tolerance of ±0.5 inches in garment measurements is standard in apparel production.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>3. Global Orders &amp; International Shipping</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Worldwide Availability:</strong> Sportika serves customers globally across international markets.</li>
            <li><strong>Customs &amp; Import Duties:</strong> International orders may be subject to customs duties, import taxes, VAT, or local clearance fees depending on the destination country. Unless explicitly stated otherwise at checkout, these charges are the responsibility of the buyer.</li>
            <li><strong>Delivery Estimates:</strong> Estimated delivery timelines are provided as a guide and may vary due to customs clearance, courier schedules, weather conditions, or regional transit disruptions.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>4. Custom Printing Terms</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Custom Orders:</strong> We offer custom printing services allowing customers to submit their own designs, logos, artwork, or text for printing on select apparel.</li>
            <li><strong>Copyright &amp; Authorization Responsibility:</strong> By submitting custom files, you represent and warrant that you own the intellectual property rights or hold valid authorization to use the submitted artwork, logo, or text, and that it does not infringe any third-party copyright, trademark, sports team, or brand rights.</li>
            <li><strong>Right to Refuse:</strong> Sportika reserves the right to decline or cancel any custom print request that is unlawful, offensive, defamatory, or infringes third-party intellectual property rights.</li>
            <li><strong>Return Restriction on Custom Items:</strong> Because custom-printed apparel is produced specifically to your individual specifications, custom orders are non-returnable unless a manufacturing defect or print damage occurs.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>5. Pricing &amp; Payments</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Checkout Pricing:</strong> All product prices, applicable taxes, and shipping charges are clearly displayed prior to final checkout.</li>
            <li><strong>Accepted Payment Methods:</strong> We accept a range of payment options including UPI, debit cards, credit cards, net banking, digital wallets, and other payment gateways enabled on our website.</li>
            <li><strong>Order Confirmation:</strong> Orders are confirmed and queued for production/dispatch only upon successful payment authorization.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>6. Exchanges, Returns &amp; Damaged/Defective Items</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Size Exchange:</strong> If the ordered size does not fit properly, Sportika provides a size exchange within 7 days of delivery, subject to stock availability and provided the garment is unused, unwashed, unworn, and returned with original tags and packaging intact.</li>
            <li><strong>Damaged or Print/Design Defects:</strong> If you receive an item with physical damage, misprinting, or a design/print defect, please notify us within 48 hours of delivery with clear photographs or an unboxing video so we can arrange a prompt replacement or exchange.</li>
            <li><strong>Inspection Standards:</strong> All returned or exchanged merchandise undergoes quality inspection. Items showing signs of wear, washing, stains, odor, or customer-inflicted damage will not qualify for a standard exchange.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>7. Intellectual Property Rights</h2>
          <ul style={{ paddingLeft: 22, marginBottom: 24 }}>
            <li><strong>Ownership:</strong> All Sportika brand names, logos, original sports graphics, illustrations, typography, product photography, and website content are the exclusive property of Sportika or its licensors.</li>
            <li><strong>Prohibited Use:</strong> Unauthorized copying, reproduction, redistribution, or commercial exploitation of Sportika designs or website assets without prior written consent is strictly prohibited.</li>
          </ul>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>8. Limitation of Liability</h2>
          <p style={{ marginBottom: 24 }}>
            To the fullest extent permitted by applicable law, Sportika shall not be liable for any indirect, incidental, special, or consequential damages arising out of or related to the use of our website or products. Our total aggregate liability for any claim shall not exceed the purchase price paid for the specific product in question.
          </p>

          <h2 style={{ fontFamily: 'Outfit', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>9. Governing Law &amp; Jurisdiction</h2>
          <p style={{ marginBottom: 0 }}>
            These Terms and Conditions are governed by and construed in accordance with the laws of India, without prejudice to mandatory consumer protection laws applicable in your jurisdiction. Any disputes arising hereunder shall be subject to the jurisdiction of the competent courts in Pune, Maharashtra, India.
          </p>

          <PolicyContactTable />
        </div>
      </div>
    </div>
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 32 }}>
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
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>Toll-Free Helpline</div>
                    <div style={{ color: '#64748B', fontSize: '0.85rem' }}>+91 1800-SPORTIKA (1800-776-784)</div>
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
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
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

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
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
