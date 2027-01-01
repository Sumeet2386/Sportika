import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight, Zap, ArrowRight, Star, TrendingUp, Award, Shield,
  Truck, RefreshCw, Play, ChevronLeft, Headphones, Tag, CreditCard, Layers
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import SportikaLogo from '../components/SportikaLogo';
import { useProductStore, useCouponStore, useUIStore } from '../store';

/* ─── Real-Time Countdown Hook ─── */
function useCountdown(targetMs: number) {
  const [t, setT] = useState({ d: 0, h: 0, m: 0, s: 0 });
  useEffect(() => {
    const tick = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setT({ d: 0, h: 0, m: 0, s: 0 });
        return;
      }
      setT({
        d: Math.floor(diff / 86400000),
        h: Math.floor(diff / 3600000) % 24,
        m: Math.floor(diff / 60000) % 60,
        s: Math.floor(diff / 1000) % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetMs]);
  return t;
}

/* ─── Hero Slides ─── */
const SLIDES = [
  {
    id: 1,
    tag: 'NEW SEASON 2024',
    headline: ['THE FINAL', 'MOVE'],
    accent: 'GLOBALLY.',
    sub: 'Engineered for champions. Built for every athlete who refuses to slow down.',
    cta: { label: "Shop Men's", to: '/products?category=men', secondary: "Shop Women's", toSecondary: '/products?category=women' },
    img: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=1400&q=80',
    badge: { text: 'Up to 40% OFF', color: '#FF6B35' },
  },
  {
    id: 2,
    tag: 'FLASH COLLECTION',
    headline: ['RUN FASTER.', 'TRAIN HARDER.'],
    accent: 'LOOK ICONIC.',
    sub: "Women's performance wear crafted for power, comfort, and unstoppable style.",
    cta: { label: "Shop Women's", to: '/products?category=women', secondary: 'New Arrivals', toSecondary: '/products?filter=new' },
    img: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=1400&q=80',
    badge: { text: 'New Arrivals', color: '#22C55E' },
  },
  {
    id: 3,
    tag: 'BESTSELLER DROP',
    headline: ['PERFORMANCE', 'MEETS STYLE.'],
    accent: 'EXCLUSIVELY.',
    sub: "From the track to the street, Sportika's premium gear moves with you.",
    cta: { label: 'Shop Bestsellers', to: '/products?filter=bestselling', secondary: 'View Sale', toSecondary: '/products?filter=sale' },
    img: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=1400&q=80',
    badge: { text: '🔥 Hot Picks', color: '#EF4444' },
  },
];

/* ─── Gender Categories ─── */
const GENDER_CATS = [
  { label: 'MEN', img: 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=800&q=80', to: '/products?category=men', bg: '#E8EEF8' },
  { label: 'WOMEN', img: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80', to: '/products?category=women', bg: '#F8E8EE' },
  { label: 'KIDS', img: 'https://images.unsplash.com/photo-1535572290543-960a8046f5af?w=600&q=80', to: '/products', bg: '#FFF3E0' },
  { label: 'ACCESSORIES', img: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80', to: '/products?sub=accessories', bg: '#F0F0F8' },
];



export default function HomePage() {
  const [slide, setSlide] = useState(0);
  const [selectedCouponIdx, setSelectedCouponIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const [activeFilter, setActiveFilter] = useState<'featured' | 'new' | 'bestselling'>('featured');
  const allProducts = useProductStore(state => state.products);
  const { coupons, fetchCoupons } = useCouponStore();
  const { addNotification } = useUIStore();

  useEffect(() => {
    void fetchCoupons();
  }, [fetchCoupons]);

  const activeCoupons = coupons.filter((c) => {
    if (!c.active) return false;
    if (!c.expiresAt) return true;
    const exp = new Date(`${c.expiresAt}T23:59:59`).getTime();
    return Number.isNaN(exp) || exp > Date.now();
  });
  const featuredCoupon = activeCoupons[selectedCouponIdx] || activeCoupons[0] || null;
  const targetMs = featuredCoupon?.expiresAt
    ? new Date(`${featuredCoupon.expiresAt}T23:59:59`).getTime()
    : Date.now();
  const countdown = useCountdown(Number.isNaN(targetMs) ? Date.now() : targetMs);
  const featuredProducts = allProducts.filter(p => p.featured).slice(0, 4);
  const newArrivals = allProducts.filter(p => p.newArrival).slice(0, 4);
  const bestsellers = allProducts.filter(p => p.bestseller).slice(0, 4);

  const displayProducts = activeFilter === 'featured' ? featuredProducts
    : activeFilter === 'new' ? newArrivals
    : bestsellers;

  const resetTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5000);
  };

  const goTo = (idx: number) => {
    setSlide(idx);
    resetTimer();
  };

  const handleNext = () => {
    setSlide((prev) => (prev + 1) % SLIDES.length);
    resetTimer();
  };

  const handlePrev = () => {
    setSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
    resetTimer();
  };

  // Auto-scroll right every 5 seconds
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setSlide((prev) => (prev + 1) % SLIDES.length);
    }, 5000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return (
    <div>
      {/* ══════════════════════════════════════════════
          HERO — Full-width cinematic slider (5s auto right-scroll)
      ══════════════════════════════════════════════ */}
      <section style={{ position: 'relative', overflow: 'hidden' }}>
        {/* Sliding Viewport */}
        <div style={{ position: 'relative', minHeight: '88vh', overflow: 'hidden' }}>
          {/* Horizontal Track that smoothly scrolls to the right */}
          <div
            style={{
              display: 'flex',
              width: `${SLIDES.length * 100}%`,
              transform: `translateX(-${(slide * 100) / SLIDES.length}%)`,
              transition: 'transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)',
              minHeight: '88vh',
            }}
          >
            {SLIDES.map((s) => (
              <div
                key={s.id}
                style={{
                  position: 'relative',
                  width: `${100 / SLIDES.length}%`,
                  minHeight: '88vh',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  overflow: 'hidden',
                }}
              >
                {/* Background image */}
                <img
                  src={s.img}
                  alt={s.headline.join(' ')}
                  style={{
                    position: 'absolute', inset: 0, width: '100%', height: '100%',
                    objectFit: 'cover', objectPosition: 'center 25%',
                  }}
                />
                {/* Overlay */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(to right, rgba(27,31,59,0.92) 0%, rgba(27,31,59,0.65) 50%, rgba(27,31,59,0.2) 100%)',
                }} />

                {/* Content */}
                <div className="container hero-container" style={{ position: 'relative', zIndex: 2, minHeight: '88vh', display: 'flex', alignItems: 'center' }}>
                  <div className="hero-content-box" style={{ maxWidth: 680, padding: '80px 0', width: '100%' }}>
                    {/* Headline */}
                    <h1 style={{
                      fontFamily: "'Barlow Condensed', sans-serif",
                      fontWeight: 900,
                      fontStyle: 'italic',
                      color: 'white',
                      lineHeight: 0.92,
                      textTransform: 'uppercase',
                      margin: '0 0 20px',
                      fontSize: 'clamp(3.5rem, 9vw, 7.5rem)',
                      letterSpacing: '-0.01em',
                    }}>
                      {s.headline[0]}<br />
                      <span style={{
                        background: 'linear-gradient(90deg, #FF6B35 0%, #FFD60A 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        backgroundClip: 'text',
                      }}>
                        {s.headline[1]}
                      </span>
                    </h1>

                    {/* Subtext */}
                    <p style={{
                      color: 'rgba(255,255,255,0.78)',
                      fontSize: '1.05rem',
                      lineHeight: 1.7,
                      marginBottom: 36,
                      maxWidth: 500,
                    }}>
                      {s.sub}
                    </p>

                    {/* CTAs */}
                    <div className="hero-ctas">
                      <Link to={s.cta.to} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 10,
                        background: 'white', color: '#1B1F3B',
                        fontFamily: 'Outfit', fontWeight: 800, fontSize: '0.95rem',
                        padding: '14px 32px', borderRadius: 50, textDecoration: 'none',
                        boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
                        transition: 'all 0.2s',
                      }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#FF6B35'; e.currentTarget.style.color = 'white'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'white'; e.currentTarget.style.color = '#1B1F3B'; e.currentTarget.style.transform = 'none'; }}
                      >
                        {s.cta.label} <ArrowRight size={17} />
                      </Link>
                      <Link to={s.cta.toSecondary} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 10,
                        background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(10px)',
                        color: 'white', fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.95rem',
                        padding: '14px 28px', borderRadius: 50, textDecoration: 'none',
                        border: '1.5px solid rgba(255,255,255,0.3)',
                        transition: 'all 0.2s',
                      }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.2)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.transform = 'none'; }}
                      >
                        {s.cta.secondary}
                      </Link>
                    </div>

                    {/* Stats */}
                    <div className="hero-stats">
                      {[
                        { val: '100%', lbl: 'Authentic Gear' },
                        { val: `${allProducts.length}+`, lbl: 'Styles' },
                        { val: '7 Days', lbl: 'Easy Returns' },
                        { val: 'PAN India', lbl: 'Delivery' },
                      ].map(stat => (
                        <div key={stat.lbl}>
                          <div className="hero-stat-val">{stat.val}</div>
                          <div className="hero-stat-lbl">{stat.lbl}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Slider controls */}
          <div className="hero-controls">
            <button className="hero-arrow" onClick={handlePrev} aria-label="Previous slide">
              <ChevronLeft size={18} />
            </button>
            {SLIDES.map((_, i) => (
              <button
                key={i}
                className={`hero-dot ${i === slide ? 'active' : ''}`}
                onClick={() => goTo(i)}
                aria-label={`Slide ${i + 1}`}
              >
                {i === slide && <span key={slide} className="hero-dot-fill" />}
              </button>
            ))}
            <button className="hero-arrow" onClick={handleNext} aria-label="Next slide">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════
          BENEFITS BAR
      ══════════════════════════════════════════════ */}
      <div className="benefits-bar">
        <div className="benefits-inner">
          {[
            { icon: <Truck size={18} />, title: 'Free Shipping', sub: 'On all orders', color: '#22C55E' },
            { icon: <Tag size={18} />, title: 'Cash on Delivery', sub: 'On all orders', color: '#3D52D5' },
            { icon: <RefreshCw size={18} />, title: 'Easy Returns', sub: 'For 7 days', color: '#FF6B35' },
            { icon: <Shield size={18} />, title: 'High-Tech Fabric', sub: 'For everyday comfort', color: '#FFD60A' },
          ].map(item => (
            <div key={item.title} className="benefit-item">
              <div className="benefit-icon" style={{ color: item.color }}>{item.icon}</div>
              <div className="benefit-text">
                <strong>{item.title}</strong>
                <span>{item.sub}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ══════════════════════════════════════════════
          GENDER CATEGORY CARDS — 4 column grid
      ══════════════════════════════════════════════ */}
      <section style={{ background: '#F5F6FA', padding: '56px 0' }}>
        <div className="container">
          <div className="gender-grid">
            {GENDER_CATS.map(cat => (
              <Link key={cat.to} to={cat.to} className="gender-card" style={{ background: cat.bg }}>
                <img src={cat.img} alt={cat.label} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', position: 'absolute', inset: 0 }} />
                <div className="gender-card-content">
                  <div className="gender-card-title">{cat.label}</div>
                  <div className="gender-card-btn">
                    Shop Now <ChevronRight size={14} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>


      {/* ══════════════════════════════════════════════
          LIVE COUPON OFFER BANNER
      ══════════════════════════════════════════════ */}
      {featuredCoupon && (
        <section className="flash-sale-section">
          <div className="container">
            <div className="flash-sale-inner">
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div className="flash-tag">
                  <Zap size={12} fill="#FF6B35" /> LIVE OFFER — VALID TILL {new Date(`${featuredCoupon.expiresAt}T23:59:59`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
                <h2 className="flash-title">
                  {featuredCoupon.type === 'percentage' ? (
                    <>Flat <span className="highlight">{featuredCoupon.value}% OFF</span></>
                  ) : (
                    <>Flat <span className="highlight">₹{featuredCoupon.value} OFF</span></>
                  )}
                  <br />With Code <span style={{ color: '#FFD60A', letterSpacing: 2 }}>{featuredCoupon.code}</span>
                </h2>
                <p className="flash-desc" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center' }}>
                  <span>
                    {featuredCoupon.minOrder > 0
                      ? `Min. Order: ₹${featuredCoupon.minOrder.toLocaleString('en-IN')}`
                      : 'No minimum order required'}
                  </span>
                  {featuredCoupon.type === 'percentage' && featuredCoupon.maxDiscount ? (
                    <span>· Max Discount: ₹{featuredCoupon.maxDiscount.toLocaleString('en-IN')}</span>
                  ) : null}
                  <span>· Valid until {featuredCoupon.expiresAt}</span>
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Link to="/products" style={{
                    display: 'inline-flex', alignItems: 'center', gap: 10,
                    background: 'linear-gradient(135deg, #FF6B35, #FFD60A)',
                    color: '#1B1F3B', fontFamily: 'Outfit', fontWeight: 900,
                    padding: '13px 32px', borderRadius: 50, textDecoration: 'none', fontSize: '1rem',
                    boxShadow: '0 8px 24px rgba(255,107,53,0.35)', transition: 'all 0.2s',
                  }}>
                    Shop Now <ArrowRight size={18} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(featuredCoupon.code).catch(() => {});
                      addNotification('success', `Coupon "${featuredCoupon.code}" copied!`);
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8,
                      background: 'rgba(255,255,255,0.1)',
                      color: '#FFD60A', fontFamily: 'Outfit', fontWeight: 800,
                      padding: '12px 20px', borderRadius: 50, border: '1.5px dashed rgba(255,214,10,0.55)',
                      cursor: 'pointer', fontSize: '0.9rem', letterSpacing: 1.2,
                    }}
                  >
                    <Tag size={15} /> Copy: {featuredCoupon.code}
                  </button>
                </div>

                {activeCoupons.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18 }}>
                    {activeCoupons.map((c, idx) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCouponIdx(idx)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 50,
                          border: idx === selectedCouponIdx ? '1.5px solid #FFD60A' : '1px solid rgba(255,255,255,0.2)',
                          background: idx === selectedCouponIdx ? 'rgba(255,214,10,0.15)' : 'rgba(255,255,255,0.06)',
                          color: idx === selectedCouponIdx ? '#FFD60A' : 'rgba(255,255,255,0.75)',
                          fontFamily: 'Outfit',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                        }}
                      >
                        {c.code} · {c.type === 'percentage' ? `${c.value}% OFF` : `₹${c.value} OFF`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Real-Time Coupon Expiry Countdown */}
              <div style={{ textAlign: 'center', position: 'relative', zIndex: 1 }}>
                <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.45)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 12 }}>
                  Offer Ends In
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
                  {[
                    ...(countdown.d > 0 ? [{ v: String(countdown.d).padStart(2, '0'), l: 'DAYS' }] : []),
                    { v: String(countdown.h).padStart(2, '0'), l: 'HRS' },
                    { v: String(countdown.m).padStart(2, '0'), l: 'MIN' },
                    { v: String(countdown.s).padStart(2, '0'), l: 'SEC' },
                  ].map((unit, i) => (
                    <React.Fragment key={unit.l}>
                      {i > 0 && <div className="countdown-sep">:</div>}
                      <div className="countdown-box">
                        <div className="countdown-val">{unit.v}</div>
                        <div className="countdown-lbl">{unit.l}</div>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════
          FEATURED / BESTSELLERS — Tabbed
      ══════════════════════════════════════════════ */}
      <section className="section" style={{ background: '#F5F6FA' }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32, flexWrap: 'wrap', gap: 16 }}>
            <div className="filter-tabs">
              {[
                { key: 'featured', label: 'Featured' },
                { key: 'new', label: 'New Arrivals' },
                { key: 'bestselling', label: 'Bestsellers' },
              ].map(tab => (
                <button
                  key={tab.key}
                  className={`filter-tab ${activeFilter === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveFilter(tab.key as any)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <Link to="/products" className="btn btn-outline">View All <ChevronRight size={15} /></Link>
          </div>
          <div className="products-grid" style={{ animation: 'fadeIn 0.35s ease' }}>
            {displayProducts.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </div>
      </section>


      {/* ══════════════════════════════════════════════
          WHY SPORTIKA
      ══════════════════════════════════════════════ */}
      <section className="why-section">
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 48 }}>
            <div className="why-title-pill">
              WHY SPORTIKA?
            </div>
          </div>

          <div className="why-grid">
            {[
              { icon: <Truck size={28} />, title: 'Free Shipping', desc: 'Complimentary delivery on all orders, no minimum required.', color: '#22C55E' },
              { icon: <CreditCard size={28} />, title: 'Cash on Delivery', desc: 'Pay when your order arrives, no upfront worries.', color: '#3D52D5' },
              { icon: <RefreshCw size={28} />, title: 'Easy Returns', desc: 'Changed your mind? Return within 7 days, hassle-free.', color: '#FF6B35' },
              { icon: <Layers size={28} />, title: 'High-Tech Fabric', desc: 'Performance fabrics engineered for your everyday comfort.', color: '#8B5CF6' },
            ].map(w => (
              <div key={w.title} className="why-card">
                <div
                  className="why-card-icon"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 64,
                    height: 64,
                    borderRadius: '50%',
                    background: `${w.color}15`,
                    color: w.color,
                    margin: '0 auto 16px',
                  }}
                >
                  {w.icon}
                </div>
                <div className="why-card-title">{w.title}</div>
                <div className="why-card-desc">{w.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════
          PERFORMANCE STANDARDS
      ══════════════════════════════════════════════ */}
      <section className="section" style={{ background: 'white' }}>
        <div className="container">
          <div className="section-header">
            <div className="section-eyebrow"><Award size={13} /> Sportika Standard</div>
            <h2 className="section-title h1">Built for Every Athlete</h2>
            <p className="section-subtitle">Engineered performance apparel designed for Indian weather and daily training</p>
          </div>

          <div className="responsive-grid-3" style={{ gap: 20 }}>
            {[
              { title: 'Moisture-Wicking Fabric', tag: 'Breathable Tech', text: 'Lightweight quick-dry weaves pull sweat away from the skin so you stay cool and focused through long runs and intense gym sessions.' },
              { title: '4-Way Stretch Comfort', tag: 'Unrestricted Fit', text: 'Ergonomic flatlock seams and flexible athletic cuts move naturally with your body without chafing or losing shape after washes.' },
              { title: 'Fast PAN-India Dispatch', tag: 'Pune Fulfillment', text: 'Every order is quality-checked and packed directly from our Pune hub with live order tracking and 7-day hassle-free size exchanges.' },
            ].map(r => (
              <div key={r.title} className="testimonial-card">
                <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.75rem', color: '#FF6B35', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>{r.tag}</div>
                <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.1rem', color: '#1B1F3B', marginBottom: 10 }}>{r.title}</div>
                <p style={{ color: '#4A5280', lineHeight: 1.75, fontSize: '0.875rem', margin: 0 }}>{r.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>



      <style>{`
        @keyframes fadeInLeft {
          from { opacity: 0; transform: translateX(-28px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fadeInRight {
          from { opacity: 0; transform: translateX(28px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}
