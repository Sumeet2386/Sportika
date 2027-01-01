import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, ShoppingBag, Users, Tag, Settings,
  DollarSign, ShoppingCart, LogOut, Plus,
  Edit3, Trash2, Eye, Search, ChevronDown, Bell,
  ArrowUpRight, ArrowDownRight, Menu, X, Check, AlertTriangle, Printer, ExternalLink, Upload, Loader2
} from 'lucide-react';
import { useAuthStore, useProductStore, useOrderStore, useCouponStore, useUIStore } from '../store';
import { productsAPI, settingsAPI, adminUsersAPI } from '../api';
import type { Product, Order, OrderStatus, Coupon } from '../types';

type AdminTab = 'dashboard' | 'products' | 'orders' | 'customers' | 'coupons' | 'settings';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');

  // Stores
  const { logout, user } = useAuthStore();
  const { products, addProduct, updateProduct, deleteProduct } = useProductStore();
  const { orders, updateOrderStatus, fetchOrders } = useOrderStore();
  const { coupons, addCoupon, updateCoupon, deleteCoupon, toggleCoupon, fetchCoupons } = useCouponStore();
  const [storeSettings, setStoreSettings] = useState({
    email: 'support@sportika.in',
    phone: '+91 8975494046',
    gstin: '',
    freeShippingMin: '999',
    hub: 'Plot 42, Sportika Logistics Park, Pune 411001',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [adminCustomers, setAdminCustomers] = useState<Array<{
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: string;
    created_at: string;
    order_count: number;
    total_spent: number;
  }>>([]);

  useEffect(() => {
    void fetchOrders(true);
    void fetchCoupons();
    settingsAPI.get().then((res: any) => {
      if (res?.success && res.data && Object.keys(res.data).length > 0) {
        setStoreSettings((prev) => ({ ...prev, ...res.data }));
      }
    }).catch(() => {});
    adminUsersAPI.getAll().then((res: any) => {
      if (res?.success && Array.isArray(res.data)) {
        setAdminCustomers(res.data);
      }
    }).catch(() => {});
  }, [fetchOrders, fetchCoupons]);
  const { addNotification } = useUIStore();
  const navigate = useNavigate();

  // Modals state
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isAddCouponOpen, setIsAddCouponOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'];
  const PRESET_COLORS = [
    { name: 'Black', hex: '#111111' },
    { name: 'White', hex: '#F5F5F5' },
    { name: 'Navy Blue', hex: '#1B2A4A' },
    { name: 'Royal Blue', hex: '#1565C0' },
    { name: 'Red', hex: '#DC2626' },
    { name: 'Green', hex: '#16A34A' },
    { name: 'Orange', hex: '#FF6B35' },
    { name: 'Grey', hex: '#607D8B' },
    { name: 'Purple', hex: '#6A1B9A' },
  ];
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#1565C0');
  const [customColorCode, setCustomColorCode] = useState('#1565C0');
  const [uploadingColorIdx, setUploadingColorIdx] = useState<number | null>(null);

  const normalizeHexColor = (val: string): string | null => {
    const raw = val.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
      return `#${raw.split('').map((ch) => ch + ch).join('').toUpperCase()}`;
    }
    return null;
  };

  const handleAddCustomColor = () => {
    const validHex = normalizeHexColor(customColorCode) || customColorHex;
    if (!validHex) {
      addNotification('error', 'Please enter a valid hex colour code (e.g. #1565C0)');
      return;
    }
    const trimmed = customColorName.trim() || validHex;
    if (productForm.colors.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      addNotification('error', `Color "${trimmed}" is already added`);
      return;
    }
    setProductForm((f) => ({
      ...f,
      colors: [...f.colors, { name: trimmed, hex: validHex, stock: 20, images: [] }],
    }));
    setCustomColorName('');
  };

  // Form states
  const [productForm, setProductForm] = useState({
    name: '',
    category: 'men' as Product['category'],
    subcategory: 'tshirts' as any,
    sport: 'Running & Training',
    price: 999,
    originalPrice: 1499,
    discount: 33,
    stock: 50,
    sizes: ['S', 'M', 'L', 'XL'] as string[],
    colors: [
      { name: 'Navy Blue', hex: '#1B2A4A', stock: 25, images: [] },
      { name: 'Black', hex: '#111111', stock: 25, images: [] },
    ] as Array<{ name: string; hex: string; stock: number; images: string[] }>,
    images: ['https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=800&auto=format&fit=crop&q=80'] as string[],
    description: 'High-performance athletic apparel with moisture-wicking technology.',
    featured: false,
  });

  const [couponForm, setCouponForm] = useState({
    code: '',
    type: 'percentage' as 'percentage' | 'fixed',
    value: 15,
    minOrder: 799,
    maxDiscount: 300,
    usageLimit: 500,
    expiresAt: '2026-12-31',
    active: true,
  });

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Live Metrics
  const stats = useMemo(() => {
    const totalRev = orders.reduce((sum, o) => (o.status !== 'cancelled' ? sum + o.total : sum), 0);
    const totalOrdersCount = orders.length;
    const lowStockCount = products.filter((p) => p.stock < 20).length;
    const uniqueCustomers = adminCustomers.length > 0
      ? adminCustomers.filter((u) => u.role !== 'admin').length
      : new Set(orders.map((o) => o.userId || o.address?.phone || o.address?.name).filter(Boolean)).size;
    return {
      revenue: totalRev,
      orders: totalOrdersCount,
      customers: uniqueCustomers,
      products: products.length,
      lowStock: lowStockCount,
    };
  }, [orders, products, adminCustomers]);

  const toggleProductSize = (size: string) => {
    setProductForm((f) => ({
      ...f,
      sizes: f.sizes.includes(size) ? f.sizes.filter((s) => s !== size) : [...f.sizes, size],
    }));
  };

  const handleAddCustomSize = () => {
    const trimmed = customSizeInput.trim();
    if (!trimmed) return;
    if (!productForm.sizes.includes(trimmed)) {
      setProductForm((f) => ({ ...f, sizes: [...f.sizes, trimmed] }));
    }
    setCustomSizeInput('');
  };

  // Handlers for Products
  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      addNotification('error', 'Product name is required');
      return;
    }
    if (productForm.sizes.length === 0) {
      addNotification('error', 'Please select at least one size');
      return;
    }

    const formattedColors = productForm.colors
      .filter((c) => c.name.trim())
      .map((c) => {
        const cleanImgs = (c.images || []).map((u) => u.trim()).filter(Boolean);
        return {
          name: c.name.trim(),
          hex: c.hex || '#111111',
          stock: Math.max(0, Number(c.stock) || 0),
          ...(cleanImgs.length > 0 ? { image: cleanImgs[0], images: cleanImgs } : {}),
        };
      });

    const colorStockSum = formattedColors.reduce((sum, c) => sum + c.stock, 0);
    const totalStock = formattedColors.length > 0 ? colorStockSum : Math.max(1, Number(productForm.stock) || 1);
    const perSizeStock = Math.max(1, Math.round(totalStock / productForm.sizes.length));
    const formattedSizes = productForm.sizes.map((sz) => {
      const existing = editingProduct?.sizes?.find((s) => s.size === sz);
      return { size: sz, stock: existing ? existing.stock : perSizeStock };
    });

    const mergedImages = Array.from(
      new Set([...productForm.images, ...formattedColors.flatMap((c) => c.images || [])].filter(Boolean))
    );
    if (mergedImages.length === 0) {
      addNotification('error', 'Please upload or add at least one product image');
      return;
    }

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        name: productForm.name,
        category: productForm.category,
        subcategory: productForm.subcategory,
        sport: productForm.sport,
        price: Number(productForm.price),
        originalPrice: Number(productForm.originalPrice),
        discount: Math.round(((Number(productForm.originalPrice) - Number(productForm.price)) / Number(productForm.originalPrice)) * 100),
        stock: totalStock,
        sizes: formattedSizes,
        ...(formattedColors.length > 0 ? { colors: formattedColors } : {}),
        images: mergedImages,
        description: productForm.description,
        featured: productForm.featured,
      });
      addNotification('success', `Product "${productForm.name}" updated!`);
      setEditingProduct(null);
    } else {
      addProduct({
        name: productForm.name,
        category: productForm.category,
        subcategory: productForm.subcategory,
        sport: productForm.sport,
        price: Number(productForm.price),
        originalPrice: Number(productForm.originalPrice),
        discount: Math.round(((Number(productForm.originalPrice) - Number(productForm.price)) / Number(productForm.originalPrice)) * 100),
        stock: totalStock,
        sizes: formattedSizes,
        ...(formattedColors.length > 0 ? { colors: formattedColors } : {}),
        images: mergedImages,
        description: productForm.description,
        featured: productForm.featured,
      });
      addNotification('success', `Product "${productForm.name}" created!`);
      setIsAddProductOpen(false);
    }
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setCustomSizeInput('');
    setProductForm({
      name: p.name,
      category: p.category,
      subcategory: p.subcategory,
      sport: p.sport || 'Training',
      price: p.price,
      originalPrice: p.originalPrice,
      discount: p.discount,
      stock: p.stock,
      sizes: (p.sizes || []).map((s) => s.size),
      colors: (p.colors || []).map((c) => ({
        name: c.name,
        hex: c.hex,
        stock: c.stock,
        images: c.images?.length ? c.images : (c.image ? [c.image] : []),
      })),
      images: (p.images || []).filter(Boolean),
      description: p.description,
      featured: p.featured,
    });
  };

  const handleDeleteProduct = (p: Product) => {
    if (window.confirm(`Are you sure you want to delete "${p.name}"?`)) {
      deleteProduct(p.id);
      addNotification('info', `Product "${p.name}" deleted.`);
    }
  };

  // Handlers for Coupons
  const handleOpenCreateCoupon = () => {
    setEditingCoupon(null);
    setCouponForm({
      code: '',
      type: 'percentage',
      value: 15,
      minOrder: 799,
      maxDiscount: 300,
      usageLimit: 500,
      expiresAt: '2026-12-31',
      active: true,
    });
    setIsAddCouponOpen(true);
  };

  const handleOpenEditCoupon = (c: Coupon) => {
    setEditingCoupon(c);
    setCouponForm({
      code: c.code,
      type: c.type,
      value: c.value,
      minOrder: c.minOrder,
      maxDiscount: c.maxDiscount ?? 300,
      usageLimit: c.usageLimit ?? 500,
      expiresAt: c.expiresAt,
      active: c.active,
    });
    setIsAddCouponOpen(true);
  };

  const handleSaveCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponForm.code.trim()) {
      addNotification('error', 'Coupon code is required');
      return;
    }
    if (editingCoupon) {
      updateCoupon(editingCoupon.id, couponForm);
      addNotification('success', `Coupon ${couponForm.code.toUpperCase()} updated!`);
    } else {
      addCoupon(couponForm);
      addNotification('success', `Coupon ${couponForm.code.toUpperCase()} created!`);
    }
    setEditingCoupon(null);
    setIsAddCouponOpen(false);
    setCouponForm({
      code: '',
      type: 'percentage',
      value: 15,
      minOrder: 799,
      maxDiscount: 300,
      usageLimit: 500,
      expiresAt: '2026-12-31',
      active: true,
    });
  };

  // Nav items
  const navItems: { key: AdminTab; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { key: 'products', label: 'Products', icon: <Package size={18} /> },
    { key: 'orders', label: 'Orders', icon: <ShoppingBag size={18} /> },
    { key: 'customers', label: 'Customers', icon: <Users size={18} /> },
    { key: 'coupons', label: 'Coupons', icon: <Tag size={18} /> },
    { key: 'settings', label: 'Settings', icon: <Settings size={18} /> },
  ];

  const filteredOrders = orders.filter((o) => {
    const matchesFilter = orderFilter === 'all' || o.status === orderFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      (o.orderNumber || '').toLowerCase().includes(q) ||
      (o.address?.name || '').toLowerCase().includes(q) ||
      (o.items || []).some((i) => (i.name || i.product?.name || '').toLowerCase().includes(q));
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className="admin-sidebar" style={{ width: sidebarOpen ? 260 : 72, transition: 'width 0.3s' }}>
        <div className="admin-sidebar-header">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {sidebarOpen && (
              <div style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '1.25rem', color: 'white' }}>
                SPORTI<span style={{ color: '#FF6F00' }}>KA</span>
                <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.5)', fontWeight: 400, letterSpacing: 1, textTransform: 'uppercase', marginTop: 2 }}>Admin Portal</div>
              </div>
            )}
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8, padding: 8, color: 'rgba(255,255,255,0.6)', cursor: 'pointer' }}
              aria-label="Toggle Sidebar"
            >
              {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        <nav className="admin-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              className={`admin-nav-item ${activeTab === item.key ? 'active' : ''}`}
              onClick={() => setActiveTab(item.key)}
              title={!sidebarOpen ? item.label : undefined}
              id={`admin-nav-${item.key}`}
            >
              {item.icon}
              {sidebarOpen && <span>{item.label}</span>}
              {item.key === 'orders' && orders.some((o) => o.status === 'confirmed' || o.status === 'pending') && (
                <span style={{ marginLeft: 'auto', background: '#FF6F00', color: 'white', borderRadius: 50, padding: '2px 7px', fontSize: '0.7rem', fontWeight: 800 }}>
                  {orders.filter((o) => o.status === 'confirmed' || o.status === 'pending').length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ padding: '16px 12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          {sidebarOpen && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: 'linear-gradient(135deg, #1565C0, #FF6F00)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontWeight: 700, fontSize: '0.875rem'
              }}>A</div>
              <div>
                <div style={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.8rem', color: 'white' }}>{user?.name || 'Administrator'}</div>
                <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)' }}>{user?.email || 'rohanpawar4046@gmail.com'}</div>
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="admin-nav-item"
            style={{ width: '100%', color: '#FC8181' }}
            id="admin-logout"
          >
            <LogOut size={18} />
            {sidebarOpen && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="admin-content">
        {/* Top Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.6rem', marginBottom: 4, color: '#0F172A' }}>
              {navItems.find((n) => n.key === activeTab)?.label}
            </h1>
            <p style={{ color: '#64748B', fontSize: '0.875rem' }}>
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                style={{ paddingLeft: 38, width: 220, fontSize: '0.85rem' }}
                id="admin-search"
              />
            </div>
            <Link to="/" target="_blank" className="btn btn-outline btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ExternalLink size={14} /> View Storefront
            </Link>
          </div>
        </div>

        {/* ─── TAB: DASHBOARD ─── */}
        {activeTab === 'dashboard' && (
          <div>
            {/* KPI Cards */}
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon stat-icon-blue"><DollarSign size={24} /></div>
                <div>
                  <div className="stat-value">₹{stats.revenue.toLocaleString('en-IN')}</div>
                  <div className="stat-label">Total Revenue</div>
                  <div className="stat-change positive"><ArrowUpRight size={12} /> Live from {orders.length} orders</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon stat-icon-orange"><ShoppingCart size={24} /></div>
                <div>
                  <div className="stat-value">{stats.orders}</div>
                  <div className="stat-label">Total Orders</div>
                  <div className="stat-change positive"><ArrowUpRight size={12} /> Active Storefront</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon stat-icon-purple"><Package size={24} /></div>
                <div>
                  <div className="stat-value">{stats.products}</div>
                  <div className="stat-label">Products Active</div>
                  <div className="stat-change" style={{ color: stats.lowStock > 0 ? '#E74C3C' : '#16A34A' }}>
                    {stats.lowStock > 0 ? `⚠️ ${stats.lowStock} Low Stock` : '✅ Stock Healthy'}
                  </div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon stat-icon-green"><Users size={24} /></div>
                <div>
                  <div className="stat-value">{stats.customers}</div>
                  <div className="stat-label">Total Customers</div>
                  <div className="stat-change positive"><ArrowUpRight size={12} /> +18% this month</div>
                </div>
              </div>
            </div>

            {/* Quick Actions & Low Stock Banner */}
            {stats.lowStock > 0 && (
              <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 14, padding: '14px 20px', marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <AlertTriangle size={20} color="#D97706" />
                  <span style={{ fontSize: '0.875rem', color: '#92400E', fontWeight: 600 }}>
                    {stats.lowStock} products are running low on stock (under 20 units). Check inventory to avoid stockouts.
                  </span>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => setActiveTab('products')}>
                  Manage Stock
                </button>
              </div>
            )}

            {/* Recent Orders Overview */}
            <div style={{ background: 'white', borderRadius: 20, padding: 24, border: '1px solid #E2E8F8', marginBottom: 24, boxShadow: '0 2px 12px rgba(27,31,59,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.15rem' }}>Recent Orders</h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748B' }}>Latest orders placed by customers across India</p>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 5).map((order) => (
                      <tr key={order.id}>
                        <td style={{ fontFamily: 'Outfit', fontWeight: 700, color: '#1565C0' }}>#{order.orderNumber}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#0F172A' }}>{order.address.name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{order.address.city}, {order.address.state}</div>
                        </td>
                        <td>{order.items.length} item{order.items.length > 1 ? 's' : ''}</td>
                        <td style={{ fontWeight: 700 }}>₹{order.total.toLocaleString('en-IN')}</td>
                        <td>
                          <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#EEF2FF', color: '#1565C0' }}>
                            {order.payment.method}
                          </span>
                        </td>
                        <td>
                          <span style={{
                            padding: '4px 10px', borderRadius: 50, fontSize: '0.75rem', fontWeight: 700,
                            background: order.status === 'delivered' ? 'rgba(34,197,94,0.1)' : order.status === 'shipped' ? 'rgba(59,130,246,0.1)' : order.status === 'cancelled' ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                            color: order.status === 'delivered' ? '#16A34A' : order.status === 'shipped' ? '#2563EB' : order.status === 'cancelled' ? '#DC2626' : '#D97706'
                          }}>
                            {order.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 8px' }}
                            onClick={() => setSelectedOrder(order)}
                            title="View Order Details"
                          >
                            <Eye size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB: PRODUCTS ─── */}
        {activeTab === 'products' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.1rem' }}>{products.length} Products in Catalog</span>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setEditingProduct(null);
                  setProductForm({
                    name: '',
                    category: 'men',
                    subcategory: 'tshirts',
                    sport: 'Running & Gym',
                    price: 999,
                    originalPrice: 1499,
                    discount: 33,
                    stock: 50,
                    sizes: ['S', 'M', 'L', 'XL'],
                    colors: [
                      { name: 'Navy Blue', hex: '#1B2A4A', stock: 25, images: [] },
                      { name: 'Black', hex: '#111111', stock: 25, images: [] },
                    ],
                    images: ['https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=800&auto=format&fit=crop&q=80'],
                    description: 'Engineered with quick-dry breathable performance fabric.',
                    featured: false,
                  });
                  setIsAddProductOpen(true);
                }}
                id="admin-add-product-btn"
              >
                <Plus size={16} /> Add New Product
              </button>
            </div>

            <div style={{ background: 'white', borderRadius: 20, border: '1px solid #E2E8F8', overflow: 'hidden', boxShadow: '0 2px 12px rgba(27,31,59,0.02)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Sales</th>
                    <th>Rating</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products
                    .filter((p) => !searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map((product) => (
                      <tr key={product.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <img src={product.images[0]} alt={product.name} style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', background: '#F1F5F9' }} />
                            <div>
                              <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.875rem', color: '#0F172A' }}>{product.name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#64748B' }}>ID: #{product.id.slice(-6)} · {product.sport || 'Sports'}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ textTransform: 'capitalize' }}>
                          <span style={{ fontWeight: 600 }}>{product.category}</span> · {product.subcategory}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#1565C0' }}>₹{product.price.toLocaleString('en-IN')}</div>
                          {product.originalPrice > product.price && (
                            <div style={{ fontSize: '0.75rem', color: '#94A3B8', textDecoration: 'line-through' }}>₹{product.originalPrice.toLocaleString('en-IN')}</div>
                          )}
                        </td>
                        <td>
                          <span style={{
                            padding: '3px 8px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 700,
                            background: product.stock < 15 ? '#FEE2E2' : '#ECFDF5',
                            color: product.stock < 15 ? '#DC2626' : '#16A34A',
                          }}>
                            {product.stock} units
                          </span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{product.sold || 0} sold</td>
                        <td>⭐ {product.rating} ({product.reviewCount})</td>
                        <td>
                          <button
                            onClick={() => updateProduct(product.id, { active: !product.active })}
                            style={{
                              padding: '4px 10px', borderRadius: 50, fontSize: '0.75rem', fontWeight: 700, border: 'none', cursor: 'pointer',
                              background: product.active ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                              color: product.active ? '#16A34A' : '#DC2626'
                            }}
                            title="Click to toggle status"
                          >
                            {product.active ? 'Active' : 'Draft'}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="icon-btn"
                              title="Edit Product"
                              onClick={() => handleOpenEdit(product)}
                              id={`edit-prod-${product.id}`}
                            >
                              <Edit3 size={15} />
                            </button>
                            <Link to={`/products/${product.slug}`} target="_blank" className="icon-btn" title="View on Store">
                              <Eye size={15} />
                            </Link>
                            <button
                              className="icon-btn"
                              title="Delete Product"
                              style={{ color: '#DC2626' }}
                              onClick={() => handleDeleteProduct(product)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB: ORDERS ─── */}
        {activeTab === 'orders' && (
          <div>
            {/* Status Filter Chips */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
              {(['all', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'] as const).map((s) => (
                <button
                  key={s}
                  className={`tag ${orderFilter === s ? 'active' : ''}`}
                  onClick={() => setOrderFilter(s)}
                  style={{ textTransform: 'capitalize' }}
                >
                  {s.replace(/_/g, ' ')}
                  <span style={{ marginLeft: 6, opacity: 0.7, fontSize: '0.75rem' }}>
                    ({s === 'all' ? orders.length : orders.filter((o) => o.status === s).length})
                  </span>
                </button>
              ))}
            </div>

            <div style={{ background: 'white', borderRadius: 20, border: '1px solid #E2E8F8', overflow: 'hidden', boxShadow: '0 2px 12px rgba(27,31,59,0.02)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Customer & Address</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Order Status</th>
                    <th>Placed</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td style={{ fontFamily: 'Outfit', fontWeight: 700, color: '#1565C0' }}>
                        #{order.orderNumber}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0F172A' }}>{order.address?.name || 'Customer'}</div>
                        <div style={{ fontSize: '0.775rem', color: '#64748B' }}>
                          {order.address?.city || ''}{order.address?.state ? `, ${order.address.state}` : ''} {order.address?.phone ? `· 📞 ${order.address.phone}` : ''}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{(order.items || []).length} items</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                          {(order.items?.[0]?.name || order.items?.[0]?.product?.name || 'Sportika Item').slice(0, 20)}...
                        </div>
                      </td>
                      <td style={{ fontWeight: 800, color: '#0F172A' }}>
                        ₹{(Number(order.total) || 0).toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#EEF2FF', color: '#1565C0' }}>
                          {order.payment?.method || 'cod'}
                        </span>
                        <div style={{ fontSize: '0.7rem', color: order.payment?.status === 'paid' ? '#16A34A' : '#D97706', marginTop: 2, fontWeight: 600 }}>
                          {(order.payment?.status || 'pending').toUpperCase()}
                        </div>
                      </td>
                      <td>
                        {/* Live Status Updater Dropdown */}
                        <select
                          value={order.status}
                          onChange={(e) => {
                            const newStatus = e.target.value as OrderStatus;
                            updateOrderStatus(order.id, newStatus);
                            addNotification('success', `Order #${order.orderNumber} updated to ${newStatus}!`);
                          }}
                          className="form-input"
                          style={{
                            fontSize: '0.8rem', padding: '6px 10px', minWidth: 140, fontWeight: 700,
                            borderRadius: 8, borderColor: '#CBD5E1', cursor: 'pointer',
                          }}
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="processing">Processing</option>
                          <option value="shipped">Shipped</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                      <td>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                          onClick={() => setSelectedOrder(order)}
                          title="View Details"
                        >
                          <Eye size={15} /> Invoice
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ─── TAB: CUSTOMERS ─── */}
        {activeTab === 'customers' && (
          <div style={{ background: 'white', borderRadius: 20, border: '1px solid #E2E8F8', padding: 24, boxShadow: '0 2px 12px rgba(27,31,59,0.02)' }}>
            <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, marginBottom: 20, fontSize: '1.15rem' }}>Customer Directory</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Total Orders</th>
                  <th>Total Spend</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {adminCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: '#64748B' }}>
                      No registered customers yet.
                    </td>
                  </tr>
                ) : (
                  adminCustomers.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 36, height: 36, borderRadius: '50%',
                            background: 'linear-gradient(135deg, #1565C0, #FF6F00)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', fontWeight: 700, fontSize: '0.85rem'
                          }}>
                            {(c.name || c.email).charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span style={{ fontWeight: 700, color: '#0F172A' }}>{c.name}</span>
                            {c.role === 'admin' && (
                              <span style={{ marginLeft: 6, fontSize: '0.68rem', fontWeight: 700, background: '#EFF6FF', color: '#1565C0', padding: '2px 6px', borderRadius: 6 }}>ADMIN</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>{c.email}</td>
                      <td>{c.phone || '-'}</td>
                      <td style={{ fontWeight: 700 }}>{Number(c.order_count || 0)} {Number(c.order_count || 0) === 1 ? 'order' : 'orders'}</td>
                      <td style={{ fontWeight: 800, color: '#1565C0' }}>₹{Number(c.total_spent || 0).toLocaleString('en-IN')}</td>
                      <td>{c.created_at ? new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ─── TAB: COUPONS ─── */}
        {activeTab === 'coupons' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.15rem' }}>Discount & Promo Coupons</h3>
                <p style={{ fontSize: '0.8rem', color: '#64748B' }}>Codes applied by shoppers during cart & checkout</p>
              </div>
              <button className="btn btn-primary btn-sm" onClick={handleOpenCreateCoupon} id="add-coupon-btn">
                <Plus size={15} /> Create Coupon
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
              {coupons.map((coupon) => (
                <div
                  key={coupon.id}
                  style={{
                    background: 'white', borderRadius: 18, padding: 22,
                    border: `1.5px solid ${coupon.active ? '#E2E8F8' : '#FECACA'}`,
                    boxShadow: '0 2px 10px rgba(0,0,0,0.02)', position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <span style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '1.2rem', color: '#1565C0', letterSpacing: 1.2 }}>
                      {coupon.code}
                    </span>
                    <button
                      onClick={() => toggleCoupon(coupon.id)}
                      style={{
                        padding: '3px 10px', borderRadius: 50, fontSize: '0.7rem', fontWeight: 800, border: 'none', cursor: 'pointer',
                        background: coupon.active ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                        color: coupon.active ? '#16A34A' : '#DC2626'
                      }}
                    >
                      {coupon.active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0F172A', marginBottom: 4 }}>
                    {coupon.type === 'percentage' ? `${coupon.value}% Discount` : `₹${coupon.value} Flat Off`}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748B', marginBottom: 16 }}>
                    Min. Order: ₹{coupon.minOrder} · Expires: {coupon.expiresAt}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #F1F5F9', paddingTop: 12 }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748B' }}>Used {coupon.usedCount} times</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#1565C0', padding: '4px 8px', fontSize: '0.78rem' }}
                        onClick={() => handleOpenEditCoupon(coupon)}
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#DC2626', padding: '4px 8px', fontSize: '0.78rem' }}
                        onClick={() => {
                          deleteCoupon(coupon.id);
                          addNotification('info', `Coupon ${coupon.code} deleted.`);
                        }}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── TAB: SETTINGS ─── */}
        {activeTab === 'settings' && (
          <div style={{ background: 'white', borderRadius: 20, padding: 32, border: '1px solid #E2E8F8', maxWidth: 640, boxShadow: '0 2px 12px rgba(27,31,59,0.02)' }}>
            <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, marginBottom: 24, fontSize: '1.25rem' }}>Store Configurations</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="form-group">
                <label className="form-label">Store Brand Name</label>
                <input type="text" className="form-input" defaultValue="Sportika Global Sportswear" id="setting-store-name" />
              </div>
              <div className="responsive-grid-2" style={{ gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Customer Support Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={storeSettings.email}
                    onChange={(e) => setStoreSettings((s) => ({ ...s, email: e.target.value }))}
                    id="setting-email"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Support Phone / WhatsApp</label>
                  <input
                    type="text"
                    className="form-input"
                    value={storeSettings.phone}
                    onChange={(e) => setStoreSettings((s) => ({ ...s, phone: e.target.value }))}
                    id="setting-phone"
                  />
                </div>
              </div>
              <div className="responsive-grid-2" style={{ gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">GSTIN Identification (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter GSTIN if applicable"
                    value={storeSettings.gstin}
                    onChange={(e) => setStoreSettings((s) => ({ ...s, gstin: e.target.value }))}
                    id="setting-gst"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Free Shipping Minimum (₹)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={storeSettings.freeShippingMin}
                    onChange={(e) => setStoreSettings((s) => ({ ...s, freeShippingMin: e.target.value }))}
                    id="setting-shipping"
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Warehouse Dispatch Hub</label>
                <input
                  type="text"
                  className="form-input"
                  value={storeSettings.hub}
                  onChange={(e) => setStoreSettings((s) => ({ ...s, hub: e.target.value }))}
                  id="setting-hub"
                />
              </div>
              <button
                className="btn btn-primary"
                disabled={savingSettings}
                onClick={async () => {
                  setSavingSettings(true);
                  try {
                    await settingsAPI.save(storeSettings);
                    addNotification('success', 'Store settings saved to database!');
                  } catch (err: any) {
                    addNotification('error', err?.message || 'Failed to save settings.');
                  } finally {
                    setSavingSettings(false);
                  }
                }}
                id="save-settings-btn"
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ─── MODAL: ADD / EDIT PRODUCT ─── */}
      {(isAddProductOpen || editingProduct) && (
        <div className="modal-overlay" onClick={() => { setIsAddProductOpen(false); setEditingProduct(null); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem' }}>
                {editingProduct ? 'Edit Product' : 'Add New Sportswear Product'}
              </h3>
              <button
                onClick={() => { setIsAddProductOpen(false); setEditingProduct(null); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveProduct}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Product Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={productForm.name}
                    onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Sportika Stealth Compression T-Shirt"
                    required
                  />
                </div>

                <div className="responsive-grid-2" style={{ gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label">Gender Category</label>
                    <select
                      className="form-input"
                      value={productForm.category}
                      onChange={(e) => setProductForm((f) => ({ ...f, category: e.target.value as any }))}
                    >
                      <option value="men">Men</option>
                      <option value="women">Women</option>
                      <option value="kids">Kids</option>
                      <option value="accessories">Accessories</option>
                      <option value="unisex">Unisex</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Apparel Subcategory</label>
                    <select
                      className="form-input"
                      value={productForm.subcategory}
                      onChange={(e) => setProductForm((f) => ({ ...f, subcategory: e.target.value as any }))}
                    >
                      <option value="tshirts">T-Shirts</option>
                      <option value="shorts">Shorts</option>
                      <option value="jackets">Jackets</option>
                      <option value="track-pants">Track Pants</option>
                      <option value="shoes">Shoes</option>
                      <option value="accessories">Accessories</option>
                    </select>
                  </div>
                </div>

                <div className="responsive-grid-3" style={{ gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label">Selling Price (₹) *</label>
                    <input
                      type="number"
                      className="form-input"
                      value={productForm.price}
                      onChange={(e) => setProductForm((f) => ({ ...f, price: Number(e.target.value) }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">MRP / Original (₹)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={productForm.originalPrice}
                      onChange={(e) => setProductForm((f) => ({ ...f, originalPrice: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Initial Stock *</label>
                    <input
                      type="number"
                      className="form-input"
                      value={productForm.stock}
                      onChange={(e) => setProductForm((f) => ({ ...f, stock: Number(e.target.value) }))}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Available Sizes * ({productForm.sizes.length} selected)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                    {PRESET_SIZES.map((sz) => {
                      const active = productForm.sizes.includes(sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => toggleProductSize(sz)}
                          style={{
                            padding: '7px 14px',
                            borderRadius: 10,
                            border: active ? '1.5px solid #1565C0' : '1.5px solid #E2E8F0',
                            background: active ? '#1565C0' : '#F8FAFC',
                            color: active ? 'white' : '#334155',
                            fontFamily: 'Outfit',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {sz}
                        </button>
                      );
                    })}
                    {productForm.sizes
                      .filter((sz) => !PRESET_SIZES.includes(sz))
                      .map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => toggleProductSize(sz)}
                          title="Click to remove"
                          style={{
                            padding: '7px 14px',
                            borderRadius: 10,
                            border: '1.5px solid #FF6B35',
                            background: '#FFF7ED',
                            color: '#C2410C',
                            fontFamily: 'Outfit',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {sz} ×
                        </button>
                      ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Add custom size (e.g. UK 8, 32, 3XL)"
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomSize();
                        }
                      }}
                      style={{ flex: 1, minWidth: 0, padding: '8px 12px' }}
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSize}
                      className="btn btn-outline btn-sm"
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      + Add Size
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Colors, Stock &amp; Multi-Angle Photos per Color ({productForm.colors.length})</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {PRESET_COLORS.map((pc) => (
                      <button
                        key={pc.name}
                        type="button"
                        onClick={() => {
                          if (!productForm.colors.some((c) => c.name.toLowerCase() === pc.name.toLowerCase())) {
                            setProductForm((f) => ({
                              ...f,
                              colors: [...f.colors, { name: pc.name, hex: pc.hex, stock: 20, images: [] }],
                            }));
                          }
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 10px',
                          borderRadius: 50,
                          border: '1px solid #E2E8F0',
                          background: '#F8FAFC',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: pc.hex, border: '1px solid rgba(0,0,0,0.15)' }} />
                        + {pc.name}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                    <input
                      type="color"
                      value={customColorHex}
                      onChange={(e) => {
                        const hex = e.target.value.toUpperCase();
                        setCustomColorHex(hex);
                        setCustomColorCode(hex);
                      }}
                      style={{ width: 38, height: 38, border: '1px solid #CBD5E1', borderRadius: 8, background: 'none', cursor: 'pointer', padding: 2 }}
                      title="Pick custom color"
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="#1565C0"
                      maxLength={7}
                      value={customColorCode}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomColorCode(val);
                        const parsed = normalizeHexColor(val);
                        if (parsed) setCustomColorHex(parsed);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomColor();
                        }
                      }}
                      style={{ width: 92, fontFamily: 'monospace', fontSize: '0.82rem', padding: '8px 10px' }}
                      title="Enter hex colour code (e.g. #FF5733)"
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Color name (e.g. Olive, Teal)"
                      value={customColorName}
                      onChange={(e) => setCustomColorName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomColor();
                        }
                      }}
                      style={{ flex: 1, minWidth: 140 }}
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomColor}
                      className="btn btn-outline btn-sm"
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      + Add Color
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {productForm.colors.map((c, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          borderRadius: 12,
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            type="color"
                            value={c.hex}
                            onChange={(e) =>
                              setProductForm((f) => ({
                                ...f,
                                colors: f.colors.map((item, i) => (i === idx ? { ...item, hex: e.target.value } : item)),
                              }))
                            }
                            style={{ width: 34, height: 34, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }}
                            title="Pick color"
                          />
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Color name (e.g. Red)"
                            value={c.name}
                            onChange={(e) =>
                              setProductForm((f) => ({
                                ...f,
                                colors: f.colors.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                              }))
                            }
                            style={{ flex: 1, minWidth: 120, padding: '7px 10px' }}
                          />
                          <input
                            type="number"
                            className="form-input"
                            placeholder="Stock"
                            min={0}
                            value={c.stock}
                            onChange={(e) =>
                              setProductForm((f) => ({
                                ...f,
                                colors: f.colors.map((item, i) => (i === idx ? { ...item, stock: Number(e.target.value) } : item)),
                              }))
                            }
                            style={{ width: 85, padding: '7px 10px' }}
                            title="Stock for this color"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((f) => ({
                                ...f,
                                colors: f.colors.filter((_, i) => i !== idx),
                              }))
                            }
                            style={{ background: '#FEE2E2', color: '#DC2626', border: 'none', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', fontWeight: 700 }}
                            title="Remove color"
                          >
                            ×
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: '1px dashed #1565C0',
                                background: '#EFF6FF',
                                color: '#1565C0',
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                cursor: uploadingColorIdx === idx ? 'wait' : 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Upload size={13} />
                              <span>{uploadingColorIdx === idx ? 'Uploading...' : `Upload Angles (${c.images.length})`}</span>
                              <input
                                type="file"
                                multiple
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                style={{ display: 'none' }}
                                disabled={uploadingColorIdx === idx}
                                onChange={async (e) => {
                                  const files = Array.from(e.target.files || []);
                                  if (files.length === 0) return;
                                  const oversized = files.find((f) => f.size > 5 * 1024 * 1024);
                                  if (oversized) {
                                    addNotification('error', `${oversized.name} is larger than 5 MB.`);
                                    e.target.value = '';
                                    return;
                                  }
                                  setUploadingColorIdx(idx);
                                  try {
                                    const uploadedUrls: string[] = [];
                                    for (const file of files) {
                                      const uploadedUrl = await productsAPI.uploadImage(file);
                                      uploadedUrls.push(uploadedUrl);
                                    }
                                    setProductForm((f) => ({
                                      ...f,
                                      colors: f.colors.map((item, i) =>
                                        i === idx ? { ...item, images: [...item.images, ...uploadedUrls] } : item
                                      ),
                                    }));
                                    addNotification('success', `${uploadedUrls.length} angle photo(s) uploaded for ${c.name || 'color'}!`);
                                  } catch (err: any) {
                                    addNotification('error', err?.message || 'Color photo upload failed.');
                                  } finally {
                                    setUploadingColorIdx(null);
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </label>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="Paste angle URL & press Enter"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const val = e.currentTarget.value.trim();
                                  if (!val) return;
                                  setProductForm((f) => ({
                                    ...f,
                                    colors: f.colors.map((item, i) =>
                                      i === idx ? { ...item, images: [...item.images, val] } : item
                                    ),
                                  }));
                                  e.currentTarget.value = '';
                                }
                              }}
                              style={{ flex: 1, minWidth: 160, padding: '6px 10px', fontSize: '0.78rem' }}
                            />
                          </div>

                          {c.images.length > 0 && (
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 2 }}>
                              {c.images.map((imgUrl, imgIdx) => (
                                <div key={`${imgUrl}-${imgIdx}`} style={{ position: 'relative', width: 52, height: 52 }}>
                                  <img
                                    src={imgUrl}
                                    alt={`${c.name} angle ${imgIdx + 1}`}
                                    style={{ width: '100%', height: '100%', borderRadius: 8, objectFit: 'cover', border: '1px solid #CBD5E1' }}
                                  />
                                  <span style={{
                                    position: 'absolute',
                                    bottom: 2,
                                    left: 2,
                                    background: 'rgba(15,23,42,0.72)',
                                    color: 'white',
                                    fontSize: '0.6rem',
                                    fontWeight: 700,
                                    padding: '1px 4px',
                                    borderRadius: 4,
                                  }}>
                                    #{imgIdx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProductForm((f) => ({
                                        ...f,
                                        colors: f.colors.map((item, i) =>
                                          i === idx ? { ...item, images: item.images.filter((_, j) => j !== imgIdx) } : item
                                        ),
                                      }))
                                    }
                                    style={{
                                      position: 'absolute',
                                      top: -5,
                                      right: -5,
                                      width: 18,
                                      height: 18,
                                      borderRadius: '50%',
                                      background: '#DC2626',
                                      color: 'white',
                                      border: 'none',
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      lineHeight: 1,
                                    }}
                                    title="Remove angle"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Product Images ({productForm.images.length}) — Upload Multiple or Add URL</label>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 14px',
                        borderRadius: 10,
                        border: '1.5px dashed #1565C0',
                        background: '#EFF6FF',
                        color: '#1565C0',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: uploadingImage ? 'wait' : 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {uploadingImage ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Upload size={15} />}
                      <span>{uploadingImage ? 'Uploading...' : 'Upload Image Files'}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        style={{ display: 'none' }}
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length === 0) return;
                          const oversized = files.find((f) => f.size > 5 * 1024 * 1024);
                          if (oversized) {
                            addNotification('error', `${oversized.name} is larger than 5 MB.`);
                            e.target.value = '';
                            return;
                          }
                          setUploadingImage(true);
                          try {
                            const uploadedUrls: string[] = [];
                            for (const file of files) {
                              const uploadedUrl = await productsAPI.uploadImage(file);
                              uploadedUrls.push(uploadedUrl);
                            }
                            setProductForm((f) => ({ ...f, images: [...f.images, ...uploadedUrls] }));
                            addNotification('success', `${uploadedUrls.length} product image(s) added!`);
                          } catch (err: any) {
                            addNotification('error', err?.message || 'Image upload failed.');
                          } finally {
                            setUploadingImage(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    <span style={{ fontSize: '0.75rem', color: '#64748B' }}>Select one or multiple (PNG, JPG, WEBP up to 5 MB each)</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Paste image URL & press Enter to add"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = e.currentTarget.value.trim();
                          if (!val) return;
                          setProductForm((f) => ({ ...f, images: [...f.images, val] }));
                          e.currentTarget.value = '';
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={(e) => {
                        const input = e.currentTarget.previousElementSibling as HTMLInputElement | null;
                        const val = input?.value.trim();
                        if (!val || !input) return;
                        setProductForm((f) => ({ ...f, images: [...f.images, val] }));
                        input.value = '';
                      }}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      + Add URL
                    </button>
                  </div>
                  {productForm.images.length > 0 && (
                    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      {productForm.images.map((imgUrl, idx) => (
                        <div key={`${imgUrl}-${idx}`} style={{ position: 'relative', width: 64, height: 64 }}>
                          <img
                            src={imgUrl}
                            alt={`Product ${idx + 1}`}
                            style={{ width: '100%', height: '100%', borderRadius: 10, objectFit: 'cover', border: idx === 0 ? '2px solid #1565C0' : '1px solid #CBD5E1' }}
                          />
                          <span style={{
                            position: 'absolute',
                            bottom: 2,
                            left: 2,
                            background: idx === 0 ? '#1565C0' : 'rgba(15,23,42,0.72)',
                            color: 'white',
                            fontSize: '0.6rem',
                            fontWeight: 700,
                            padding: '1px 5px',
                            borderRadius: 4,
                          }}>
                            {idx === 0 ? 'Main' : `#${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setProductForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== idx) }))
                            }
                            style={{
                              position: 'absolute',
                              top: -6,
                              right: -6,
                              width: 20,
                              height: 20,
                              borderRadius: '50%',
                              background: '#DC2626',
                              color: 'white',
                              border: 'none',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              lineHeight: 1,
                            }}
                            title="Remove image"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Product Description</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    value={productForm.description}
                    onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="checkbox"
                    id="feat-check"
                    checked={productForm.featured}
                    onChange={(e) => setProductForm((f) => ({ ...f, featured: e.target.checked }))}
                    style={{ width: 18, height: 18, accentColor: '#1565C0' }}
                  />
                  <label htmlFor="feat-check" style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0F172A', cursor: 'pointer' }}>
                    Feature on Homepage Carousel
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => { setIsAddProductOpen(false); setEditingProduct(null); }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" id="save-product-submit">
                  {editingProduct ? 'Update Product' : 'Add to Catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: CREATE COUPON ─── */}
      {isAddCouponOpen && (
        <div className="modal-overlay" onClick={() => { setIsAddCouponOpen(false); setEditingCoupon(null); }}>
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem' }}>
                {editingCoupon ? 'Edit Promo Code' : 'Create New Promo Code'}
              </h3>
              <button onClick={() => { setIsAddCouponOpen(false); setEditingCoupon(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveCoupon}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Coupon Code (Uppercase) *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={couponForm.code}
                    onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. FLASH30"
                    required
                  />
                </div>
                <div className="responsive-grid-2" style={{ gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label">Discount Type</label>
                    <select
                      className="form-input"
                      value={couponForm.type}
                      onChange={(e) => setCouponForm((f) => ({ ...f, type: e.target.value as any }))}
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Flat Amount (₹)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Discount Value *</label>
                    <input
                      type="number"
                      className="form-input"
                      value={couponForm.value}
                      onChange={(e) => setCouponForm((f) => ({ ...f, value: Number(e.target.value) }))}
                      required
                    />
                  </div>
                </div>
                <div className="responsive-grid-2" style={{ gap: 16 }}>
                  <div className="form-group">
                    <label className="form-label">Minimum Order (₹)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={couponForm.minOrder}
                      onChange={(e) => setCouponForm((f) => ({ ...f, minOrder: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Expiry Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={couponForm.expiresAt}
                      onChange={(e) => setCouponForm((f) => ({ ...f, expiresAt: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setIsAddCouponOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" id="save-coupon-btn">Save Coupon</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: ORDER DETAILS & COMMERCIAL INVOICE ─── */}
      {selectedOrder && (
        <div className="modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="modal-card" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.25rem' }}>
                  Commercial Tax Invoice #{selectedOrder.orderNumber}
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#64748B' }}>
                  Date: {new Date(selectedOrder.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn btn-outline btn-sm" onClick={() => window.print()} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Printer size={14} /> Print
                </button>
                <button onClick={() => setSelectedOrder(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="modal-body">
              {/* Company & Customer header */}
              <div className="responsive-grid-2" style={{ gap: 24, paddingBottom: 20, borderBottom: '1px solid #E2E8F8', marginBottom: 20 }}>
                <div>
                  <div style={{ fontFamily: 'Outfit', fontWeight: 900, fontSize: '1.1rem', color: '#1565C0' }}>SPORTIKA GLOBAL</div>
                  <div style={{ fontSize: '0.8rem', color: '#64748B', lineHeight: 1.6, marginTop: 4 }}>
                    {storeSettings.hub}<br />
                    {storeSettings.gstin ? <>GSTIN: {storeSettings.gstin}<br /></> : null}
                    {storeSettings.email}
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.9rem', color: '#0F172A' }}>Ship To:</div>
                  <div style={{ fontSize: '0.8rem', color: '#64748B', lineHeight: 1.6, marginTop: 4 }}>
                    <strong style={{ color: '#0F172A' }}>{selectedOrder.address.name}</strong><br />
                    {selectedOrder.address.line1}{selectedOrder.address.line2 ? `, ${selectedOrder.address.line2}` : ''}<br />
                    {selectedOrder.address.city}, {selectedOrder.address.state} — {selectedOrder.address.pincode}<br />
                    Phone: {selectedOrder.address.phone}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <table className="data-table" style={{ marginBottom: 20 }}>
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>Size & Color</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <img src={item.image} alt={item.name} style={{ width: 36, height: 36, borderRadius: 6, objectFit: 'cover' }} />
                          <span style={{ fontWeight: 600 }}>{item.name}</span>
                        </div>
                      </td>
                      <td>{item.size} / {item.color}</td>
                      <td>{item.quantity}</td>
                      <td>₹{item.price.toLocaleString('en-IN')}</td>
                      <td style={{ fontWeight: 700 }}>₹{(item.price * item.quantity).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Order Totals Summary */}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ width: 260, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748B' }}>Subtotal:</span>
                    <span>₹{selectedOrder.subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748B' }}>Shipping:</span>
                    <span>{selectedOrder.shipping === 0 ? 'FREE' : `₹${selectedOrder.shipping}`}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748B' }}>GST (5%):</span>
                    <span>₹{selectedOrder.tax.toLocaleString('en-IN')}</span>
                  </div>
                  {selectedOrder.discount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#16A34A' }}>
                      <span>Discount:</span>
                      <span>-₹{selectedOrder.discount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.15rem', color: '#1565C0', borderTop: '1.5px solid #E2E8F8', paddingTop: 8, marginTop: 4 }}>
                    <span>Grand Total:</span>
                    <span>₹{selectedOrder.total.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748B' }}>Status:</span>
                <span style={{
                  padding: '4px 10px', borderRadius: 50, fontSize: '0.75rem', fontWeight: 700,
                  background: selectedOrder.status === 'delivered' ? '#DCFCE7' : '#EFF6FF',
                  color: selectedOrder.status === 'delivered' ? '#16A34A' : '#1565C0'
                }}>
                  {selectedOrder.status.toUpperCase()}
                </span>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setSelectedOrder(null)}>
                Close Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
