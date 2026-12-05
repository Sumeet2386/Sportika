# Sportika Global Sportswear — E-Commerce Platform

## 🏃 Project Overview
Full-stack e-commerce platform for Sportika Global Sportswear with React + Vite frontend and Node.js + Express + PostgreSQL backend.

---

## 📁 Project Structure
```
website/
├── frontend/       # React + Vite + TypeScript
│   ├── src/
│   │   ├── components/    # Navbar, Footer, ProductCard, CartSidebar, MobileMenu
│   │   ├── pages/         # HomePage, ProductsPage, ProductDetailPage, CartPage,
│   │   │                  # CheckoutPage, LoginPage, RegisterPage, OrdersPage,
│   │   │                  # WishlistPage, ProfilePage, AdminDashboard
│   │   ├── store/         # Zustand stores (auth, cart, wishlist, UI)
│   │   ├── types/         # TypeScript interfaces
│   │   └── data/          # Mock data for development
│   └── package.json
│
└── backend/        # Node.js + Express + PostgreSQL
    ├── src/
    │   ├── routes/        # auth, products, orders, payment, admin, users, coupons
    │   ├── middleware/    # auth (JWT), error handling
    │   └── config/        # database.ts, migrate.ts
    └── package.json
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- npm or yarn

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
# Opens at http://localhost:5173
```

### Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env with your PostgreSQL credentials and Razorpay keys
npm install
npm run db:migrate    # Create database tables
npm run dev           # Start API server at http://localhost:5000
```

---

## 🎯 Features

### Customer Features
- 🏠 **Homepage** — Hero banner, flash sale countdown, category cards, featured/new/bestseller products, testimonials
- 🛍️ **Product Catalogue** — Search, filters (category, size, color, price), sorting, pagination
- 📦 **Product Detail** — Image gallery, size/color selector, reviews, size guide
- 🛒 **Cart** — Persistent cart (localStorage), coupon codes, order summary
- ❤️ **Wishlist** — Save products, move to cart
- 🔐 **Auth** — Login/Register with JWT tokens
- 📋 **Orders** — History with tracking timeline, cancel, return request
- 👤 **Profile** — Personal info, addresses, password change, notifications
- 💳 **Checkout** — 3-step: address → payment → review; Razorpay/UPI/COD

### Admin Features
- 📊 **Dashboard** — Revenue, orders, customers, products stats + charts
- 📦 **Products** — Full CRUD with image management
- 📋 **Orders** — Status management, tracking updates
- 👥 **Customers** — View all customers and spending
- 🏷️ **Coupons** — Create/manage discount codes
- ⚙️ **Settings** — Store configuration

---

## 💳 Payment Integration

### How it works (Razorpay Standard Checkout)
1. **Checkout → `POST /api/payment/create-order`.** The backend validates the cart and prices it itself (shipping, 5% GST, coupon), creates a Razorpay order for that amount in paise, and stores a `payments` row. The browser's own totals are never used as the charge amount. If they differ from the server's (for example, a stale coupon discount), the API returns `409` and nothing is charged.
2. **Razorpay Checkout** (`checkout.js`, loaded from Razorpay's CDN) collects the UPI, card, netbanking or wallet payment. Sportika never handles card or UPI details.
3. **`POST /api/payment/verify`** checks the `razorpay_signature` (HMAC-SHA256 with the key secret, compared in constant time). Only then is the order saved as **confirmed + paid**. Repeating the call never creates a duplicate order.
4. **`POST /api/payment/status`** asks Razorpay directly whether an order was paid. The checkout uses it when step 3 never finished: the tab was closed (it's checked again on the next visit), or verification failed. While a payment is unconfirmed, the checkout shows "Check payment status" instead of a second Pay button.
5. **`POST /api/payment/webhook`** (recommended in production) confirms payments server-to-server. It uses the same idempotent code path.

If the keys aren't set, or the backend can't be reached, the checkout disables online payment and offers Cash on Delivery only (`GET /api/payment/config`).

### Razorpay Setup
1. Create account at https://razorpay.com
2. Get Test API keys from Dashboard > Account & Settings > API Keys
3. Add to `backend/.env`:
   ```
   RAZORPAY_KEY_ID=rzp_test_your_key
   RAZORPAY_KEY_SECRET=your_secret
   RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
   ```
4. Point the frontend at the API: the default is `http://localhost:3001/api`. Either run the backend with `PORT=3001`, or set `VITE_API_URL` in the frontend environment (for example, the Vercel project's env vars).
5. Configure a webhook (Dashboard > Webhooks), then switch to Live keys for production:
   - URL: `https://yourdomain.com/api/payment/webhook`
   - Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `payment.failed`, `order.paid`

### Tests
```bash
cd backend
npm test   # payment flow: pricing, create-order, signature verification, webhook (Razorpay API stubbed)
```

> **Known limitation:** the product catalog still lives only in the frontend store, so unit prices come from the submitted cart lines. The backend computes every total from those lines, but it can't yet check unit prices against a catalog. Once products live in the database, look prices up in `normalizeItems` (`backend/src/services/checkout.ts`).

### Test Cards (Razorpay)
- Card: `4111 1111 1111 1111` | Expiry: any future | CVV: any
- UPI: `success@razorpay`
- Net Banking: Any

---

## 🗄️ Database Setup

```sql
-- Create database
CREATE DATABASE sportika_db;

-- Then run migrations:
npm run db:migrate
```

---

## 🔐 Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Customer | any@email.com | 123456 (6+ chars) |
| Admin | admin@sportika.in | admin123 |

---

## 🌐 Deployment

### Frontend (Vercel/Netlify)
```bash
npm run build
# Deploy the dist/ folder
```

### Backend (Railway/Render/VPS)
```bash
npm run build
npm start
# Set environment variables in your hosting platform
```

### Environment Variables Required
| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret for access tokens |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens |
| `RAZORPAY_KEY_ID` | Razorpay Key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret |
| `RAZORPAY_WEBHOOK_SECRET` | Secret configured on the Razorpay webhook |
| `FRONTEND_URL` | Your frontend URL for CORS |

---

## 📱 Responsive Design
- ✅ Mobile (320px+)
- ✅ Tablet (768px+)
- ✅ Desktop (1200px+)
- ✅ Large Desktop (1400px+)

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TypeScript |
| State | Zustand (with localStorage persistence) |
| Styling | Vanilla CSS (custom design system) |
| Routing | React Router v6 |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL |
| Auth | JWT (access + refresh tokens) |
| Payments | Razorpay |
| Security | Helmet, CORS, Rate Limiting, bcrypt |

---

*Built with ❤️ for Sportika Global Sportswear*
