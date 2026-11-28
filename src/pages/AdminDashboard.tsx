import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  ShoppingCart,
  Users,
  TicketPercent,
  BookOpen,
  MessageSquare,
  Mail,
  Settings as SettingsIcon,
  LogOut,
  Plus,
  Trash2,
  FileText,
  ArrowLeft,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  CreditCard,
  Upload,
  Pencil,
  RotateCcw,
  Search
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GstInvoiceModal } from '../components/SharedUI.tsx';
import { apiFetch, formatDate, formatInr } from '../lib/format.ts';
import type { Order, StoreSettings, User } from '../types.ts';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'blog'
  | 'reviews'
  | 'inbox'
  | 'payments'
  | 'settings';

const AVAILABLE_STUDIO_IMAGES = [
  {
    label: 'Ashwagandha Apothecary Jar',
    url: '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg'
  },
  {
    label: 'Brahmi & Bhringraj Oil',
    url: '/src/assets/images/product_brahmi_oil_1795844636851.jpg'
  },
  {
    label: 'Kumkumadi Tailam Serum',
    url: '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg'
  },
  {
    label: 'Vedic Chyawanprash Jar',
    url: '/src/assets/images/product_chyawanprash_jar_1795844636850.jpg'
  },
  {
    label: 'Apothecary Showcase',
    url: '/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg'
  },
  {
    label: 'Ayurvedic Craftsmanship',
    url: '/src/assets/images/story_ayurvedic_craft_1795844638769.jpg'
  }
];

export function AdminDashboardPage() {
  const { user, token, setSession, logout, navigate, notify, refreshStorefront } = useStore();

  const [bootstrapStatus, setBootstrapStatus] = useState<{
    needsClaim: boolean;
    hasEnvPasscode: boolean;
  } | null>(null);
  const [claimForm, setClaimForm] = useState({ name: 'Dakshayurveda Admin', email: '', password: '' });
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [adminProducts, setAdminProducts] = useState<any[]>([]);
  const [adminCategories, setAdminCategories] = useState<any[]>([]);
  const [inventoryData, setInventoryData] = useState<{ variants: any[]; logs: any[] }>({
    variants: [],
    logs: []
  });
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [blogPosts, setBlogPosts] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [inbox, setInbox] = useState<{ subscribers: any[]; messages: any[] }>({
    subscribers: [],
    messages: []
  });
  const [adminSettings, setAdminSettings] = useState<StoreSettings | null>(null);

  // Product creation / editing form
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    name: '',
    subtitle: '',
    description: '',
    category_id: 1,
    dosha_suitability: 'Tridoshic',
    hsn_code: '30049011',
    gst_rate: 12,
    ingredients: '',
    dosage: '',
    benefitsText: 'Pure classical Ayurvedic formulation\nSmall-batch Haridwar preparation',
    image_url: AVAILABLE_STUDIO_IMAGES[0].url,
    is_featured: true,
    is_bestseller: false,
    is_new_arrival: true,
    is_active: true,
    variants: [
      {
        label: '150g Jar',
        sku: '',
        price_inr: 649,
        mrp_inr: 799,
        weight_grams: 150,
        stock_qty: 30
      }
    ] as {
      id?: number;
      label: string;
      sku: string;
      price_inr: number;
      mrp_inr: number;
      weight_grams: number;
      stock_qty: number;
    }[]
  });

  // New Category form
  const [newCat, setNewCat] = useState({ name: '', description: '' });

  // New Coupon form
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    description: '',
    discount_type: 'percent' as 'percent' | 'flat',
    discount_value: 10,
    min_order_inr: 500,
    max_discount_inr: 500
  });

  // New Blog form
  const [newBlog, setNewBlog] = useState({
    title: '',
    category: 'Daily Rituals',
    author_name: 'Vaidya Raghavendra Sharma',
    read_time_min: 5,
    excerpt: '',
    content: '',
    image_url: AVAILABLE_STUDIO_IMAGES[5].url
  });

  // Stock adjustment inline state
  const [stockEdits, setStockEdits] = useState<Record<number, number>>({});

  // Razorpay payment credentials & ledger
  const [paymentLedger, setPaymentLedger] = useState<{
    payments: any[];
    paymentSettings: StoreSettings['payment'];
    razorpayStatus: StoreSettings['razorpayStatus'];
  } | null>(null);
  const [rzpForm, setRzpForm] = useState({ keyId: '', keySecret: '', webhookSecret: '' });
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [savingRzp, setSavingRzp] = useState(false);
  const [testingRzp, setTestingRzp] = useState(false);

  useEffect(() => {
    apiFetch<{ needsClaim: boolean; hasEnvPasscode: boolean }>('/api/admin/bootstrap-status')
      .then((res) => setBootstrapStatus(res))
      .catch(() => {});
  }, []);

  const loadTabData = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      if (activeTab === 'overview') {
        const res = await apiFetch('/api/admin/analytics', {}, token);
        setAnalytics(res);
      } else if (activeTab === 'products') {
        const [pRes, cRes] = await Promise.all([
          apiFetch('/api/admin/products', {}, token),
          apiFetch('/api/categories', {}, token)
        ]);
        setAdminProducts(pRes.products || []);
        setAdminCategories(cRes.categories || []);
        if (cRes.categories?.[0]) {
          setNewProd((prev) => ({ ...prev, category_id: prev.category_id || cRes.categories[0].id }));
        }
      } else if (activeTab === 'categories') {
        const cRes = await apiFetch('/api/categories', {}, token);
        setAdminCategories(cRes.categories || []);
      } else if (activeTab === 'inventory') {
        const invRes = await apiFetch<{ variants: any[]; logs: any[] }>('/api/admin/inventory', {}, token);
        setInventoryData(invRes);
      } else if (activeTab === 'orders') {
        const oRes = await apiFetch<{ orders: Order[] }>('/api/admin/orders', {}, token);
        setAdminOrders(oRes.orders || []);
      } else if (activeTab === 'customers') {
        const cuRes = await apiFetch<{ customers: any[] }>('/api/admin/customers', {}, token);
        setCustomers(cuRes.customers || []);
      } else if (activeTab === 'coupons') {
        const cpRes = await apiFetch<{ coupons: any[] }>('/api/admin/coupons', {}, token);
        setCoupons(cpRes.coupons || []);
      } else if (activeTab === 'blog') {
        const bRes = await apiFetch<{ posts: any[] }>('/api/admin/blog', {}, token);
        setBlogPosts(bRes.posts || []);
      } else if (activeTab === 'reviews') {
        const rRes = await apiFetch<{ reviews: any[] }>('/api/admin/reviews', {}, token);
        setReviews(rRes.reviews || []);
      } else if (activeTab === 'inbox') {
        const iRes = await apiFetch<{ subscribers: any[]; messages: any[] }>('/api/admin/inbox', {}, token);
        setInbox(iRes);
      } else if (activeTab === 'payments') {
        const pRes = await apiFetch<{
          payments: any[];
          paymentSettings: StoreSettings['payment'];
          razorpayStatus: StoreSettings['razorpayStatus'];
        }>('/api/admin/payments', {}, token);
        setPaymentLedger(pRes);
        setRzpForm({
          keyId: pRes.razorpayStatus?.keyId || '',
          keySecret: '',
          webhookSecret: ''
        });
      } else if (activeTab === 'settings') {
        const sRes = await apiFetch<StoreSettings>('/api/admin/settings', {}, token);
        setAdminSettings(sRes);
        setRzpForm({
          keyId: sRes.razorpayStatus?.keyId || '',
          keySecret: '',
          webhookSecret: ''
        });
      }
    } catch (err: any) {
      notify(err.message || 'Failed to load admin data.', 'error');
    }
  }, [activeTab, token, user?.role, notify]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify(claimForm)
      });
      await setSession(res.user, res.token);
      setBootstrapStatus({ needsClaim: false, hasEnvPasscode: false });
      notify('Administrator access claimed and secured.');
    } catch (err: any) {
      notify(err.message || 'Could not claim admin access.', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginForm.email || undefined,
          password: loginForm.password
        })
      });
      await setSession(res.user, res.token);
      notify('Signed in to Dakshayurveda Admin.');
    } catch (err: any) {
      notify(err.message || 'Invalid admin credentials.', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  // Auth Gate for non-admin sessions
  if (!user || user.role !== 'admin' || !token) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-[#17221B]/12 rounded-2xl p-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 text-xs text-[#17221B]/70 hover:text-[#142E21] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Storefront
            </button>
            <ShieldCheck className="w-5 h-5 text-[#244D38]" />
          </div>

          {bootstrapStatus?.needsClaim ? (
            <>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#244D38]">
                  First-Run Admin Setup
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#142E21] mt-1">
                  Claim Store Administrator Access
                </h1>
                <p className="text-xs text-[#17221B]/70 mt-1.5 leading-relaxed">
                  No administrator account is registered yet. Set the primary administrator email and
                  password below—this setup locks automatically once claimed.
                </p>
              </div>
              <form onSubmit={handleClaimAdmin} className="space-y-4">
                <input
                  required
                  value={claimForm.name}
                  onChange={(e) => setClaimForm({ ...claimForm, name: e.target.value })}
                  placeholder="Administrator Name"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <input
                  type="email"
                  required
                  value={claimForm.email}
                  onChange={(e) => setClaimForm({ ...claimForm, email: e.target.value })}
                  placeholder="Admin Email (e.g. admin@dakshayurveda.in)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimForm.password}
                  onChange={(e) => setClaimForm({ ...claimForm, password: e.target.value })}
                  placeholder="Choose Strong Password (min 8 chars)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
                >
                  {authBusy ? 'Securing Admin...' : 'Create & Open Admin Console'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#244D38]">
                  Dakshayurveda Operations
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#142E21] mt-1">
                  Administrator Sign In
                </h1>
              </div>
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <input
                  type="email"
                  required={!bootstrapStatus?.hasEnvPasscode}
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  placeholder="Admin Email"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  placeholder={bootstrapStatus?.hasEnvPasscode ? 'Admin Password or Passcode' : 'Password'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
                >
                  {authBusy ? 'Verifying...' : 'Enter Admin Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  // Admin Action Handlers
  const resetProductForm = (defaultCatId?: number) => {
    setEditingProductId(null);
    setNewProd({
      name: '',
      subtitle: '',
      description: '',
      category_id: defaultCatId ?? adminCategories[0]?.id ?? 1,
      dosha_suitability: 'Tridoshic',
      hsn_code: '30049011',
      gst_rate: 12,
      ingredients: '',
      dosage: '',
      benefitsText: 'Pure classical Ayurvedic formulation\nSmall-batch Haridwar preparation',
      image_url: AVAILABLE_STUDIO_IMAGES[0].url,
      is_featured: true,
      is_bestseller: false,
      is_new_arrival: true,
      is_active: true,
      variants: [
        {
          label: '150g Jar',
          sku: '',
          price_inr: 649,
          mrp_inr: 799,
          weight_grams: 150,
          stock_qty: 30
        }
      ]
    });
  };

  const handleStartEditProduct = (p: any) => {
    setEditingProductId(p.id);
    const parsedBenefits = Array.isArray(p.benefits) ? p.benefits : [];
    const mappedVariants =
      Array.isArray(p.variants) && p.variants.length > 0
        ? p.variants.map((v: any) => ({
            id: v.id,
            label: v.label,
            sku: v.sku,
            price_inr: Number(v.price_inr),
            mrp_inr: Number(v.mrp_inr),
            weight_grams: Number(v.weight_grams || 100),
            stock_qty: Number(v.stock_qty)
          }))
        : [
            {
              label: 'Standard Pack',
              sku: `DAK-${p.id}`,
              price_inr: Number(p.base_price_inr),
              mrp_inr: Number(p.mrp_inr),
              weight_grams: 100,
              stock_qty: 20
            }
          ];

    setNewProd({
      name: p.name || '',
      subtitle: p.subtitle || '',
      description: p.description || '',
      category_id: Number(p.category_id) || 1,
      dosha_suitability: p.dosha_suitability || 'Tridoshic',
      hsn_code: p.hsn_code || '30049011',
      gst_rate: Number(p.gst_rate ?? 12),
      ingredients: p.ingredients || '',
      dosage: p.dosage || '',
      benefitsText: parsedBenefits.join('\n'),
      image_url: p.images?.[0]?.image_url || AVAILABLE_STUDIO_IMAGES[0].url,
      is_featured: Boolean(p.is_featured),
      is_bestseller: Boolean(p.is_bestseller),
      is_new_arrival: Boolean(p.is_new_arrival),
      is_active: Boolean(p.is_active),
      variants: mappedVariants
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      notify('Image must be smaller than 4 MB.', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ url: string }>(
        '/api/admin/upload-image',
        { method: 'POST', body: JSON.stringify({ dataUrl }) },
        token
      );
      setNewProd((prev) => ({ ...prev, image_url: res.url }));
      notify('Product image uploaded.');
    } catch (err: any) {
      notify(err.message || 'Could not upload image.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const benefits = newProd.benefitsText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

      const stamp = Date.now().toString().slice(-5);
      const variantsPayload = newProd.variants.map((v, idx) => ({
        ...(v.id ? { id: v.id } : {}),
        label: v.label.trim(),
        sku: v.sku.trim() || `DAK-${stamp}-${idx + 1}`,
        price_inr: Number(v.price_inr),
        mrp_inr: Number(v.mrp_inr) >= Number(v.price_inr) ? Number(v.mrp_inr) : Number(v.price_inr),
        weight_grams: Math.max(1, Number(v.weight_grams) || 100),
        stock_qty: Math.max(0, Math.floor(Number(v.stock_qty) || 0))
      }));

      const payload = {
        category_id: Number(newProd.category_id),
        name: newProd.name.trim(),
        subtitle: newProd.subtitle.trim(),
        description: newProd.description.trim(),
        benefits,
        ingredients: newProd.ingredients.trim(),
        dosage: newProd.dosage.trim(),
        dosha_suitability: newProd.dosha_suitability,
        hsn_code: newProd.hsn_code.trim() || '30049011',
        gst_rate: Number(newProd.gst_rate),
        is_featured: newProd.is_featured,
        is_bestseller: newProd.is_bestseller,
        is_new_arrival: newProd.is_new_arrival,
        is_active: newProd.is_active,
        image_url: newProd.image_url.trim() || AVAILABLE_STUDIO_IMAGES[0].url,
        variants: variantsPayload
      };

      if (editingProductId) {
        await apiFetch(
          `/api/admin/products/${editingProductId}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        notify('Product updated in catalog.');
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) }, token);
        notify('New product published to storefront.');
      }

      resetProductForm(Number(newProd.category_id));
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message || 'Could not save product.', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductFeatured = async (p: any) => {
    try {
      await apiFetch(
        `/api/admin/products/${p.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ name: p.name, is_featured: !p.is_featured })
        },
        token
      );
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleToggleProductActive = async (p: any) => {
    try {
      if (p.is_active) {
        await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' }, token);
        notify('Product archived from storefront.');
      } else {
        await apiFetch(
          `/api/admin/products/${p.id}`,
          { method: 'PUT', body: JSON.stringify({ name: p.name, is_active: true }) },
          token
        );
        notify('Product restored to storefront.');
      }
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify(newCat) }, token);
      notify('Category created.');
      setNewCat({ name: '', description: '' });
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleAdjustStock = async (variantId: number, currentQty: number) => {
    const nextQty = stockEdits[variantId] ?? currentQty;
    try {
      await apiFetch(
        '/api/admin/inventory/adjust',
        {
          method: 'POST',
          body: JSON.stringify({ variantId, newStockQty: Number(nextQty), reason: 'Admin stock update' })
        },
        token
      );
      notify('Inventory updated.');
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleUpdateOrder = async (orderId: number, updates: any) => {
    try {
      await apiFetch(
        `/api/admin/orders/${orderId}`,
        { method: 'PATCH', body: JSON.stringify(updates) },
        token
      );
      notify('Order updated.');
      loadTabData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify(newCoupon) }, token);
      notify('Coupon created.');
      setNewCoupon({
        code: '',
        description: '',
        discount_type: 'percent',
        discount_value: 10,
        min_order_inr: 500,
        max_discount_inr: 500
      });
      loadTabData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/blog', { method: 'POST', body: JSON.stringify(newBlog) }, token);
      notify('Article published.');
      setNewBlog({
        title: '',
        category: 'Daily Rituals',
        author_name: 'Vaidya Raghavendra Sharma',
        read_time_min: 5,
        excerpt: '',
        content: '',
        image_url: AVAILABLE_STUDIO_IMAGES[5].url
      });
      loadTabData();
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleSaveSetting = async (key: 'website' | 'shipping' | 'payment' | 'tax', value: any) => {
    try {
      await apiFetch(
        '/api/admin/settings',
        { method: 'PUT', body: JSON.stringify({ key, value }) },
        token
      );
      notify(`Saved ${key} configuration.`);
      refreshStorefront();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingCart },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: TicketPercent },
    { id: 'blog', label: 'Journal / Blog', icon: BookOpen },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'inbox', label: 'Subscribers & Inbox', icon: Mail },
    { id: 'payments', label: 'Payment Gateway', icon: CreditCard },
    { id: 'settings', label: 'Store & Tax Settings', icon: SettingsIcon }
  ];

  const maxDailyRev = Math.max(
    1,
    ...((analytics?.dailySales || []).map((d: any) => Number(d.revenue) || 0) as number[])
  );

  const filteredOrders =
    orderStatusFilter === 'all'
      ? adminOrders
      : adminOrders.filter((o) => o.order_status === orderStatusFilter);

  return (
    <div className="min-h-screen bg-[#F6F4EE] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0E2218] text-[#FAF8F4] shrink-0 flex flex-col border-r border-[#17221B]/15 no-print">
        <div className="p-5 border-b border-[#FAF8F4]/10 flex items-center justify-between">
          <div>
            <div className="font-display text-xl font-bold">Dakshayurveda</div>
            <div className="text-xs text-[#DFC78E]">Operations Console</div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs text-[#FAF8F4]/70 hover:text-white cursor-pointer"
          >
            Storefront →
          </button>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#244D38] text-white font-semibold'
                  : 'text-[#FAF8F4]/75 hover:bg-[#142E21] hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-[#FAF8F4]/10 flex items-center justify-between text-xs">
          <div className="truncate pr-2">
            <div className="font-semibold truncate">{user.name}</div>
            <div className="text-[#FAF8F4]/55 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            className="p-2 rounded-lg hover:bg-[#142E21] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#17221B]/10 pb-4 no-print">
          <div className="text-xs text-[#17221B]/60">
            Admin / <span className="text-[#142E21] font-semibold capitalize">{activeTab}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                resetProductForm();
                setActiveTab('products');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#142E21] text-white text-xs font-semibold hover:bg-[#244D38] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </button>
            <button
              type="button"
              onClick={loadTabData}
              className="px-3.5 py-1.5 rounded-lg border border-[#17221B]/15 bg-white text-xs font-semibold hover:bg-[#FAF8F4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Refresh Data
            </button>
          </div>
        </div>

        {/* 1. OVERVIEW */}
        {activeTab === 'overview' && analytics && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 tabular-nums">
              {[
                ['Total Revenue', formatInr(analytics.kpis.totalRevenue)],
                ['Total Orders', analytics.kpis.totalOrders],
                ['Pending', analytics.kpis.pendingOrders],
                ['Completed', analytics.kpis.completedOrders],
                ['Cancelled', analytics.kpis.cancelledOrders],
                ['Customers', analytics.kpis.totalCustomers]
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-white border border-[#17221B]/10 rounded-xl p-4">
                  <div className="text-xs text-[#17221B]/60">{label}</div>
                  <div className="font-mono text-xl font-bold text-[#142E21] mt-1">{val}</div>
                </div>
              ))}
            </div>

            {analytics.razorpayStatus && !analytics.razorpayStatus.hasKeySecret && (
              <div className="bg-white border border-[#17221B]/12 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <KeyRound className="w-4 h-4 text-[#244D38] mt-0.5 shrink-0" />
                  <div className="text-xs">
                    <div className="font-semibold text-[#142E21]">
                      Razorpay Payment Password (Key Secret) Pending — Test Mode Active
                    </div>
                    <p className="text-[#17221B]/65 mt-0.5">
                      Checkout is safely running in built-in Razorpay Test Mode simulation
                      {analytics.razorpayStatus.keyId
                        ? ` (Key ID ${analytics.razorpayStatus.keyId} saved)`
                        : ''}
                      . Add your Razorpay Key Secret whenever you are ready to accept live payments.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className="px-3.5 py-2 rounded-lg bg-[#142E21] text-white text-xs font-semibold hover:bg-[#244D38] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Configure Payment Gateway →
                </button>
              </div>
            )}

            {/* Daily Revenue Bar Chart */}
            <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#142E21]">
                  Daily Revenue & Order Volume
                </h2>
                <span className="text-xs text-[#17221B]/60 font-mono">INR (₹)</span>
              </div>
              <div className="h-52 flex items-end gap-3 pt-4 border-b border-[#17221B]/10 pb-2 overflow-x-auto">
                {(analytics.dailySales || []).map((d: any) => {
                  const pct = Math.max(8, Math.round((Number(d.revenue) / maxDailyRev) * 100));
                  return (
                    <div key={d.day} className="flex-1 min-w-[54px] flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="text-[11px] font-mono text-[#142E21] tabular-nums">
                        {formatInr(d.revenue)}
                      </div>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[44px] bg-[#142E21] rounded-t-md transition-all"
                        title={`${d.day}: ${d.orders} orders · ${formatInr(d.revenue)}`}
                      />
                      <div className="text-[10px] font-mono text-[#17221B]/60">
                        {String(d.day).slice(5)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3">
                <h3 className="font-display text-xl font-semibold text-[#142E21]">
                  Best-Selling Formulations
                </h3>
                <table className="w-full text-xs text-left tabular-nums">
                  <thead>
                    <tr className="border-b border-[#17221B]/10 text-[#17221B]/60">
                      <th className="py-2">Product</th>
                      <th className="py-2 text-right">Units</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17221B]/8">
                    {(analytics.bestSellers || []).map((b: any) => (
                      <tr key={b.sku}>
                        <td className="py-2.5 font-medium">{b.product_name}</td>
                        <td className="py-2.5 text-right font-mono">{b.units_sold}</td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {formatInr(b.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3">
                <h3 className="font-display text-xl font-semibold text-[#142E21]">
                  Low-Stock Alerts (≤ 20 Units)
                </h3>
                <table className="w-full text-xs text-left tabular-nums">
                  <thead>
                    <tr className="border-b border-[#17221B]/10 text-[#17221B]/60">
                      <th className="py-2">SKU</th>
                      <th className="py-2">Product</th>
                      <th className="py-2 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17221B]/8">
                    {(analytics.lowStock || []).map((ls: any) => (
                      <tr key={ls.variant_id}>
                        <td className="py-2.5 font-mono">{ls.sku}</td>
                        <td className="py-2.5">
                          {ls.product_name} ({ls.label})
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-amber-800">
                          {ls.stock_qty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold text-[#142E21]">
                Order Processing & Dispatch
              </h2>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-white border border-[#17221B]/15 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="placed">Placed</option>
                <option value="confirmed">Confirmed</option>
                <option value="packed">Packed</option>
                <option value="shipped">Shipped</option>
                <option value="out_for_delivery">Out for Delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="bg-white border border-[#17221B]/10 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left tabular-nums">
                <thead>
                  <tr className="border-b border-[#17221B]/10 bg-[#FAF8F4] text-[#17221B]/65">
                    <th className="p-3">Order #</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3">Order Status</th>
                    <th className="p-3">Courier & AWB</th>
                    <th className="p-3 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17221B]/8">
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="p-3 font-mono font-semibold text-[#142E21]">
                        {o.order_number}
                        <div className="text-[11px] font-sans font-normal text-[#17221B]/55">
                          {formatDate(o.created_at)}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{o.shipping_name}</div>
                        <div className="text-[#17221B]/60">
                          {o.shipping_state} · {o.shipping_pincode}
                        </div>
                      </td>
                      <td className="p-3 uppercase">
                        {o.payment_method}
                        <div className="text-[11px] text-[#17221B]/60">
                          {o.payment_status.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="p-3 text-right font-mono font-semibold">
                        {formatInr(o.total_inr)}
                      </td>
                      <td className="p-3">
                        <select
                          value={o.order_status}
                          onChange={(e) => handleUpdateOrder(o.id, { order_status: e.target.value })}
                          className="px-2 py-1 rounded bg-[#FAF8F4] border border-[#17221B]/15 text-xs"
                        >
                          {[
                            'placed',
                            'confirmed',
                            'packed',
                            'shipped',
                            'out_for_delivery',
                            'delivered',
                            'cancelled'
                          ].map((st) => (
                            <option key={st} value={st}>
                              {st.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={o.shipping_provider || 'Delhivery'}
                            onChange={(e) =>
                              handleUpdateOrder(o.id, {
                                order_status: o.order_status,
                                shipping_provider: e.target.value
                              })
                            }
                            className="px-2 py-1 rounded bg-[#FAF8F4] border border-[#17221B]/15 text-xs"
                          >
                            {['Delhivery', 'BlueDart', 'Shiprocket Surface', 'India Post Speed Post'].map(
                              (prov) => (
                                <option key={prov} value={prov}>
                                  {prov}
                                </option>
                              )
                            )}
                          </select>
                          <input
                            defaultValue={o.tracking_number}
                            onBlur={(e) => {
                              if (e.target.value !== o.tracking_number) {
                                handleUpdateOrder(o.id, {
                                  order_status: o.order_status,
                                  tracking_number: e.target.value
                                });
                              }
                            }}
                            placeholder="AWB #"
                            className="w-28 px-2 py-1 rounded bg-[#FAF8F4] border border-[#17221B]/15 font-mono text-xs"
                          />
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(o)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#142E21] text-[#142E21] font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          GST
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. PRODUCTS */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#17221B]/10 pb-3">
                <div className="flex items-center gap-2 font-display text-2xl font-semibold text-[#142E21]">
                  {editingProductId ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>
                    {editingProductId ? 'Edit Ayurvedic Formulation' : 'Add New Ayurvedic Product'}
                  </span>
                </div>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={() => resetProductForm()}
                    className="px-3 py-1.5 rounded-lg border border-[#17221B]/15 text-[#17221B] font-semibold hover:bg-[#FAF8F4] cursor-pointer"
                  >
                    Cancel Edit & Add New
                  </button>
                )}
              </div>

              {/* Core Formulation Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">Product Name *</label>
                  <input
                    required
                    value={newProd.name}
                    onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                    placeholder="e.g. Giloy Satva Immunity Churna"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">
                    Subtitle / Key Benefit Note
                  </label>
                  <input
                    value={newProd.subtitle}
                    onChange={(e) => setNewProd({ ...newProd, subtitle: e.target.value })}
                    placeholder="e.g. Traditional Guduchi Stem Extract"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">Category *</label>
                  <select
                    value={newProd.category_id}
                    onChange={(e) => setNewProd({ ...newProd, category_id: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  >
                    {adminCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">Dosha Suitability</label>
                  <select
                    value={newProd.dosha_suitability}
                    onChange={(e) => setNewProd({ ...newProd, dosha_suitability: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  >
                    {[
                      'Tridoshic',
                      'Vata-Pitta',
                      'Pitta-Kapha',
                      'Vata-Kapha',
                      'Vata Balancing',
                      'Pitta Balancing',
                      'Kapha Balancing'
                    ].map((dosha) => (
                      <option key={dosha} value={dosha}>
                        {dosha}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">HSN Code (GST)</label>
                  <input
                    value={newProd.hsn_code}
                    onChange={(e) => setNewProd({ ...newProd, hsn_code: e.target.value })}
                    placeholder="30049011"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">GST Slab</label>
                  <select
                    value={newProd.gst_rate}
                    onChange={(e) => setNewProd({ ...newProd, gst_rate: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  >
                    <option value={12}>12% GST (Ayurvedic Medicaments)</option>
                    <option value={18}>18% GST (Botanical Skincare / Hair)</option>
                    <option value={5}>5% GST (Raw Herbs)</option>
                    <option value={0}>0% GST (Exempt)</option>
                  </select>
                </div>
              </div>

              {/* Product Image Picker + Upload + Custom URL */}
              <div className="p-4 rounded-xl bg-[#FAF8F4] border border-[#17221B]/10 grid grid-cols-1 md:grid-cols-[88px_1fr] gap-4 items-center">
                <div className="w-22 h-22 rounded-lg overflow-hidden bg-white border border-[#17221B]/12 shrink-0">
                  <img
                    src={newProd.image_url}
                    alt={newProd.name || 'Product preview'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#142E21]">Studio Image Preset</label>
                    <select
                      value={
                        AVAILABLE_STUDIO_IMAGES.some((img) => img.url === newProd.image_url)
                          ? newProd.image_url
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setNewProd({ ...newProd, image_url: e.target.value });
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#17221B]/15"
                    >
                      <option value="">Custom / Uploaded Image</option>
                      {AVAILABLE_STUDIO_IMAGES.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block font-semibold text-[#142E21]">Image URL</label>
                    <input
                      value={newProd.image_url}
                      onChange={(e) => setNewProd({ ...newProd, image_url: e.target.value })}
                      placeholder="https://... or /uploads/..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                    />
                  </div>
                  <div>
                    <label className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg border border-[#142E21] bg-white text-[#142E21] font-semibold hover:bg-[#F1EDE4] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload Photo (PNG/JPG)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={uploadingImage}
                        onChange={handleProductImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Pack Variants Builder */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#142E21]">
                      Pack Sizes, Pricing & Initial Stock *
                    </div>
                    <div className="text-[11px] text-[#17221B]/60">
                      First pack size sets the storefront base price. Add multiple pack sizes if needed.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setNewProd((prev) => ({
                        ...prev,
                        variants: [
                          ...prev.variants,
                          {
                            label: '250g Jar',
                            sku: '',
                            price_inr: Math.round((prev.variants[0]?.price_inr || 500) * 1.6),
                            mrp_inr: Math.round((prev.variants[0]?.mrp_inr || 600) * 1.6),
                            weight_grams: 250,
                            stock_qty: 20
                          }
                        ]
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#142E21] text-[#142E21] font-semibold hover:bg-[#F1EDE4] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Pack Variant
                  </button>
                </div>

                <div className="space-y-2.5">
                  {newProd.variants.map((v, idx) => (
                    <div
                      key={v.id ?? `new-var-${idx}`}
                      className="grid grid-cols-2 md:grid-cols-12 gap-2.5 items-end p-3 rounded-lg bg-[#FAF8F4] border border-[#17221B]/10"
                    >
                      <div className="md:col-span-3 space-y-1">
                        <label className="block text-[11px] font-semibold">Pack Label *</label>
                        <input
                          required
                          value={v.label}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, label: e.target.value };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          placeholder="e.g. 150g Jar"
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#17221B]/15"
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1">
                        <label className="block text-[11px] font-semibold">SKU (Auto if blank)</label>
                        <input
                          value={v.sku}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, sku: e.target.value.toUpperCase() };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          placeholder="DAK-GL-150"
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1">
                        <label className="block text-[11px] font-semibold">Selling Price (₹) *</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={v.price_inr}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, price_inr: Number(e.target.value) };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1">
                        <label className="block text-[11px] font-semibold">MRP (₹) *</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={v.mrp_inr}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, mrp_inr: Number(e.target.value) };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                        />
                      </div>
                      <div className="md:col-span-1 space-y-1">
                        <label className="block text-[11px] font-semibold">Wt (g)</label>
                        <input
                          type="number"
                          min={1}
                          value={v.weight_grams}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, weight_grams: Number(e.target.value) };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          className="w-full px-2 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                        />
                      </div>
                      <div className="md:col-span-1 space-y-1">
                        <label className="block text-[11px] font-semibold">Stock *</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={v.stock_qty}
                          onChange={(e) => {
                            const next = [...newProd.variants];
                            next[idx] = { ...v, stock_qty: Number(e.target.value) };
                            setNewProd({ ...newProd, variants: next });
                          }}
                          className="w-full px-2 py-2 rounded-lg bg-white border border-[#17221B]/15 font-mono"
                        />
                      </div>
                      <div className="md:col-span-1 flex justify-end">
                        {newProd.variants.length > 1 && !v.id && (
                          <button
                            type="button"
                            onClick={() =>
                              setNewProd({
                                ...newProd,
                                variants: newProd.variants.filter((_, i) => i !== idx)
                              })
                            }
                            aria-label="Remove variant"
                            className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Description, Ingredients, Dosage & Benefits */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1 md:col-span-2">
                  <label className="block font-semibold text-[#142E21]">
                    Full Formulation Description * (min 10 characters)
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={newProd.description}
                    onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                    placeholder="Describe the traditional preparation method, herbs, and wellness purpose..."
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">Key Ingredients</label>
                  <textarea
                    rows={2}
                    value={newProd.ingredients}
                    onChange={(e) => setNewProd({ ...newProd, ingredients: e.target.value })}
                    placeholder="e.g. Giloy Stem Satva (Tinospora cordifolia), Organic Amla..."
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-semibold text-[#142E21]">Dosage / How to Use</label>
                  <textarea
                    rows={2}
                    value={newProd.dosage}
                    onChange={(e) => setNewProd({ ...newProd, dosage: e.target.value })}
                    placeholder="e.g. 500mg twice daily with lukewarm water or honey after meals"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="block font-semibold text-[#142E21]">
                    Key Benefits (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={newProd.benefitsText}
                    onChange={(e) => setNewProd({ ...newProd, benefitsText: e.target.value })}
                    placeholder="Supports daily immunity&#10;Balances Pitta and Vata doshas"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                  />
                </div>
              </div>

              {/* Merchandising Flags & Submit */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#17221B]/10">
                <div className="flex flex-wrap gap-5">
                  {[
                    ['is_featured', 'Featured Product'],
                    ['is_bestseller', 'Best Seller'],
                    ['is_new_arrival', 'New Arrival'],
                    ['is_active', 'Published in Storefront']
                  ].map(([field, label]) => (
                    <label key={field} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean((newProd as any)[field])}
                        onChange={(e) => setNewProd({ ...newProd, [field]: e.target.checked })}
                        className="accent-[#142E21]"
                      />
                      <span className="font-medium">{label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] disabled:opacity-50 cursor-pointer"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingProductId
                    ? 'Save Product Changes'
                    : 'Publish Formulation to Store'}
                </button>
              </div>
            </form>

            {/* Product Catalog List */}
            <div className="bg-white border border-[#17221B]/10 rounded-xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-[#17221B]/10 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-xl font-semibold text-[#142E21]">
                  Product Catalog ({adminProducts.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#17221B]/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter products or SKUs..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs"
                  />
                </div>
              </div>
              <table className="w-full text-xs text-left tabular-nums">
                <thead>
                  <tr className="border-b border-[#17221B]/10 bg-[#FAF8F4] text-[#17221B]/65">
                    <th className="p-3">Formulation</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Variants & Stock</th>
                    <th className="p-3 text-right">Base Price</th>
                    <th className="p-3 text-right">GST</th>
                    <th className="p-3">Featured</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17221B]/8">
                  {adminProducts
                    .filter((p) => {
                      const q = productSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        p.name.toLowerCase().includes(q) ||
                        (p.category_name || '').toLowerCase().includes(q) ||
                        (p.variants || []).some((v: any) => v.sku.toLowerCase().includes(q))
                      );
                    })
                    .map((p) => (
                      <tr key={p.id} className={!p.is_active ? 'opacity-65 bg-[#FAF8F4]/60' : ''}>
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={p.images?.[0]?.image_url || AVAILABLE_STUDIO_IMAGES[0].url}
                              alt={p.name}
                              className="w-10 h-10 rounded-lg object-cover border border-[#17221B]/10 shrink-0"
                            />
                            <div>
                              <div className="font-semibold text-[#142E21]">{p.name}</div>
                              <div className="text-[11px] text-[#17221B]/55">
                                {p.is_active ? 'Active' : 'Archived'} · {p.dosha_suitability}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">{p.category_name}</td>
                        <td className="p-3 font-mono text-[11px] text-[#17221B]/75">
                          {(p.variants || []).map((v: any) => `${v.label} (${v.stock_qty})`).join(' · ')}
                        </td>
                        <td className="p-3 text-right font-mono">{formatInr(p.base_price_inr)}</td>
                        <td className="p-3 text-right font-mono">{p.gst_rate}%</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => handleToggleProductFeatured(p)}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                              p.is_featured ? 'bg-[#142E21] text-white' : 'bg-[#F1EDE4] text-[#17221B]'
                            }`}
                          >
                            {p.is_featured ? 'Featured' : 'Standard'}
                          </button>
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleStartEditProduct(p)}
                              className="inline-flex items-center gap-1 text-[#142E21] font-semibold hover:underline cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleProductActive(p)}
                              className={`inline-flex items-center gap-1 hover:underline cursor-pointer ${
                                p.is_active ? 'text-red-700' : 'text-[#244D38] font-semibold'
                              }`}
                            >
                              {!p.is_active && <RotateCcw className="w-3 h-3" />}
                              {p.is_active ? 'Archive' : 'Restore'}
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

        {/* 4. CATEGORIES */}
        {activeTab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateCategory}
              className="lg:col-span-4 bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4 self-start"
            >
              <h2 className="font-display text-2xl font-semibold text-[#142E21]">New Category</h2>
              <input
                required
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                placeholder="Category Name"
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs"
              />
              <textarea
                rows={3}
                value={newCat.description}
                onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
                placeholder="Category description"
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
              >
                Create Category
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-[#17221B]/10 rounded-xl divide-y divide-[#17221B]/8">
              {adminCategories.map((c) => (
                <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-[#142E21]">
                      {c.name} ({c.product_count ?? 0})
                    </div>
                    <div className="text-xs text-[#17221B]/65">{c.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' }, token);
                        loadTabData();
                        refreshStorefront();
                      } catch (err: any) {
                        notify(err.message, 'error');
                      }
                    }}
                    className="p-2 text-[#17221B]/50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. INVENTORY */}
        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <div className="bg-white border border-[#17221B]/10 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left tabular-nums">
                <thead>
                  <tr className="border-b border-[#17221B]/10 bg-[#FAF8F4] text-[#17221B]/65">
                    <th className="p-3">SKU</th>
                    <th className="p-3">Formulation & Variant</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-right">Stock Qty</th>
                    <th className="p-3 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17221B]/8">
                  {inventoryData.variants.map((v) => (
                    <tr key={v.id}>
                      <td className="p-3 font-mono">{v.sku}</td>
                      <td className="p-3">
                        <span className="font-semibold">{v.product_name}</span> · {v.label}
                      </td>
                      <td className="p-3 text-right font-mono">{formatInr(v.price_inr)}</td>
                      <td className="p-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={stockEdits[v.id] ?? v.stock_qty}
                          onChange={(e) =>
                            setStockEdits({ ...stockEdits, [v.id]: Number(e.target.value) })
                          }
                          className="w-20 px-2 py-1 rounded border border-[#17221B]/15 bg-[#FAF8F4] text-right font-mono"
                        />
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(v.id, v.stock_qty)}
                          className="px-3 py-1 rounded bg-[#142E21] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-[#17221B]/10 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-xl font-semibold text-[#142E21]">
                Recent Inventory Ledger
              </h3>
              <div className="space-y-2 text-xs tabular-nums">
                {inventoryData.logs.slice(0, 10).map((l) => (
                  <div key={l.id} className="flex justify-between border-b border-[#17221B]/6 pb-1.5">
                    <span>
                      <span className="font-mono">{l.sku}</span> · {l.product_name} ({l.reason})
                    </span>
                    <span className="font-mono font-semibold">
                      {l.delta_qty > 0 ? `+${l.delta_qty}` : l.delta_qty}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 6. CUSTOMERS */}
        {activeTab === 'customers' && (
          <div className="bg-white border border-[#17221B]/10 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead>
                <tr className="border-b border-[#17221B]/10 bg-[#FAF8F4] text-[#17221B]/65">
                  <th className="p-3">Customer</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Joined</th>
                  <th className="p-3 text-right">Orders</th>
                  <th className="p-3 text-right">Lifetime Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17221B]/8">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3">
                      <div className="font-semibold text-[#142E21]">{c.name}</div>
                      <div className="text-[#17221B]/60">{c.email}</div>
                    </td>
                    <td className="p-3 font-mono">+91 {c.phone}</td>
                    <td className="p-3">{formatDate(c.created_at)}</td>
                    <td className="p-3 text-right font-mono">{c.order_count}</td>
                    <td className="p-3 text-right font-mono font-semibold">
                      {formatInr(c.total_spent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 7. COUPONS */}
        {activeTab === 'coupons' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateCoupon}
              className="lg:col-span-4 bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3 self-start text-xs"
            >
              <h2 className="font-display text-2xl font-semibold text-[#142E21]">Create Coupon</h2>
              <input
                required
                value={newCoupon.code}
                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                placeholder="Code (e.g. WINTER20)"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono uppercase"
              />
              <input
                value={newCoupon.description}
                onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })}
                placeholder="Description"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCoupon.discount_type}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discount_type: e.target.value as any })}
                  className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="flat">Flat (₹)</option>
                </select>
                <input
                  type="number"
                  required
                  value={newCoupon.discount_value}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: Number(e.target.value) })}
                  placeholder="Value"
                  className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
                />
              </div>
              <input
                type="number"
                value={newCoupon.min_order_inr}
                onChange={(e) => setNewCoupon({ ...newCoupon, min_order_inr: Number(e.target.value) })}
                placeholder="Min Order (₹)"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#142E21] text-white font-semibold cursor-pointer"
              >
                Create Coupon
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-[#17221B]/10 rounded-xl divide-y divide-[#17221B]/8">
              {coupons.map((cp) => (
                <div key={cp.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-mono font-bold text-sm text-[#142E21]">{cp.code}</div>
                    <div className="text-[#17221B]/65">
                      {cp.description} · Used {cp.used_count}/{cp.usage_limit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/coupons/${cp.id}`, { method: 'PATCH' }, token);
                        loadTabData();
                      }}
                      className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                        cp.is_active ? 'bg-[#142E21] text-white' : 'bg-[#F1EDE4]'
                      }`}
                    >
                      {cp.is_active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/coupons/${cp.id}`, { method: 'DELETE' }, token);
                        loadTabData();
                      }}
                      className="p-1.5 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8. BLOG */}
        {activeTab === 'blog' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateBlog}
              className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3 text-xs"
            >
              <h2 className="font-display text-2xl font-semibold text-[#142E21]">
                Publish Ayurvedic Journal Article
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  value={newBlog.title}
                  onChange={(e) => setNewBlog({ ...newBlog, title: e.target.value })}
                  placeholder="Article Headline *"
                  className="md:col-span-2 px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                />
                <input
                  required
                  value={newBlog.category}
                  onChange={(e) => setNewBlog({ ...newBlog, category: e.target.value })}
                  placeholder="Category"
                  className="px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
                />
              </div>
              <input
                required
                value={newBlog.excerpt}
                onChange={(e) => setNewBlog({ ...newBlog, excerpt: e.target.value })}
                placeholder="SEO Excerpt / Meta Description *"
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
              />
              <textarea
                required
                rows={4}
                value={newBlog.content}
                onChange={(e) => setNewBlog({ ...newBlog, content: e.target.value })}
                placeholder="Full article body..."
                className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#142E21] text-white font-semibold cursor-pointer"
              >
                Publish Article
              </button>
            </form>

            <div className="bg-white border border-[#17221B]/10 rounded-xl divide-y divide-[#17221B]/8">
              {blogPosts.map((bp) => (
                <div key={bp.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-sm text-[#142E21]">{bp.title}</div>
                    <div className="text-[#17221B]/60">
                      {bp.category} · {bp.author_name} · {formatDate(bp.published_at)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/blog/${bp.id}`, { method: 'PATCH' }, token);
                        loadTabData();
                        refreshStorefront();
                      }}
                      className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                        bp.is_published ? 'bg-[#142E21] text-white' : 'bg-[#F1EDE4]'
                      }`}
                    >
                      {bp.is_published ? 'Published' : 'Draft'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/blog/${bp.id}`, { method: 'DELETE' }, token);
                        loadTabData();
                        refreshStorefront();
                      }}
                      className="p-1.5 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 9. REVIEWS */}
        {activeTab === 'reviews' && (
          <div className="bg-white border border-[#17221B]/10 rounded-xl divide-y divide-[#17221B]/8">
            {reviews.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-[#142E21]">
                    {r.product_name} · {r.rating}/5 by {r.author_name}
                  </div>
                  <div className="text-[#17221B]/75">{r.comment}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'PATCH' }, token);
                      loadTabData();
                      refreshStorefront();
                    }}
                    className={`px-3 py-1 rounded font-semibold cursor-pointer ${
                      r.is_approved ? 'bg-[#142E21] text-white' : 'bg-[#F1EDE4]'
                    }`}
                  >
                    {r.is_approved ? 'Approved' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE' }, token);
                      loadTabData();
                    }}
                    className="p-1.5 text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 10. INBOX */}
        {activeTab === 'inbox' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#17221B]/10 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-xl font-semibold text-[#142E21]">
                Contact Inquiries ({inbox.messages.length})
              </h3>
              <div className="divide-y divide-[#17221B]/8 text-xs">
                {inbox.messages.map((m) => (
                  <div key={m.id} className="py-3 space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{m.subject}</span>
                      <span className="uppercase text-[11px] text-[#244D38]">{m.status}</span>
                    </div>
                    <div className="text-[#17221B]/65">
                      {m.name} ({m.email})
                    </div>
                    <p className="text-[#17221B]/80">{m.message}</p>
                    {m.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/contact-messages/${m.id}`, { method: 'PATCH' }, token);
                          loadTabData();
                        }}
                        className="text-[#244D38] font-semibold hover:underline cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#17221B]/10 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-xl font-semibold text-[#142E21]">
                Newsletter Subscribers ({inbox.subscribers.length})
              </h3>
              <div className="divide-y divide-[#17221B]/8 text-xs">
                {inbox.subscribers.map((s) => (
                  <div key={s.id} className="py-2.5 flex justify-between">
                    <span className="font-mono">{s.email}</span>
                    <span className="text-[#17221B]/55">{formatDate(s.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 11. PAYMENT GATEWAY */}
        {activeTab === 'payments' && paymentLedger && (
          <div className="space-y-6 text-xs">
            <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#17221B]/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-[#244D38] shrink-0" />
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#142E21]">
                      Razorpay Gateway & Payment Password Provision
                    </h2>
                    <p className="text-[11px] text-[#17221B]/65 mt-0.5">
                      You can save your Razorpay Key ID now and add your Razorpay Payment Password
                      (Key Secret) later. Checkout remains safely in Test Mode simulation until
                      both Key ID and Key Secret are configured.
                    </p>
                  </div>
                </div>
                <div className="text-[11px] font-mono px-2.5 py-1 rounded bg-[#FAF8F4] border border-[#17221B]/12 text-[#142E21] whitespace-nowrap">
                  {paymentLedger.razorpayStatus?.mode === 'live'
                    ? 'LIVE MODE'
                    : paymentLedger.razorpayStatus?.mode === 'test_keys'
                    ? 'RAZORPAY TEST KEYS'
                    : paymentLedger.razorpayStatus?.keyId
                    ? 'SIMULATION · PASSWORD PENDING'
                    : 'SIMULATION TEST MODE'}
                  {paymentLedger.razorpayStatus?.source === 'environment'
                    ? ' · Env Secrets'
                    : paymentLedger.razorpayStatus?.source === 'admin_dashboard'
                    ? ' · Admin Saved'
                    : ''}
                </div>
              </div>

              {paymentLedger.razorpayStatus?.source === 'environment' && (
                <div className="p-3 rounded-lg bg-[#FAF8F4] border border-[#17221B]/10 text-[11px] text-[#17221B]/75">
                  Environment variables <code>RAZORPAY_KEY_ID</code> and{' '}
                  <code>RAZORPAY_KEY_SECRET</code> are currently active and take priority over
                  admin-saved credentials.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block font-semibold">Razorpay Key ID</label>
                  <input
                    value={rzpForm.keyId}
                    onChange={(e) => setRzpForm({ ...rzpForm, keyId: e.target.value.trim() })}
                    placeholder="rzp_test_... or rzp_live_..."
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold">
                    Razorpay Key Secret (Payment Password)
                  </label>
                  <div className="relative">
                    <input
                      type={showRzpSecret ? 'text' : 'password'}
                      value={rzpForm.keySecret}
                      onChange={(e) => setRzpForm({ ...rzpForm, keySecret: e.target.value.trim() })}
                      placeholder={
                        paymentLedger.razorpayStatus?.hasKeySecret
                          ? `Saved (${paymentLedger.razorpayStatus.keySecretMasked}) — blank keeps current`
                          : 'Leave blank to set later'
                      }
                      className="w-full pr-9 pl-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRzpSecret(!showRzpSecret)}
                      aria-label={showRzpSecret ? 'Hide payment secret' : 'Show payment secret'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#17221B]/55 hover:text-[#142E21] cursor-pointer"
                    >
                      {showRzpSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold">Webhook Secret (Optional)</label>
                  <input
                    type="password"
                    value={rzpForm.webhookSecret}
                    onChange={(e) => setRzpForm({ ...rzpForm, webhookSecret: e.target.value.trim() })}
                    placeholder={
                      paymentLedger.razorpayStatus?.hasWebhookSecret
                        ? 'Webhook secret saved — blank keeps current'
                        : 'Optional webhook signing secret'
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={savingRzp || !rzpForm.keyId}
                  onClick={async () => {
                    setSavingRzp(true);
                    try {
                      const res = await apiFetch<{ razorpayStatus: StoreSettings['razorpayStatus'] }>(
                        '/api/admin/payment-credentials',
                        {
                          method: 'PUT',
                          body: JSON.stringify({
                            keyId: rzpForm.keyId,
                            keySecret: rzpForm.keySecret || undefined,
                            webhookSecret: rzpForm.webhookSecret || undefined
                          })
                        },
                        token
                      );
                      setPaymentLedger({ ...paymentLedger, razorpayStatus: res.razorpayStatus });
                      setRzpForm((prev) => ({ ...prev, keySecret: '', webhookSecret: '' }));
                      notify(
                        res.razorpayStatus?.hasKeySecret
                          ? 'Razorpay Key ID and Payment Password saved securely.'
                          : 'Razorpay Key ID saved. Add your Payment Password whenever ready.'
                      );
                      refreshStorefront();
                    } catch (err: any) {
                      notify(err.message || 'Could not save Razorpay credentials.', 'error');
                    } finally {
                      setSavingRzp(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#142E21] text-white font-semibold hover:bg-[#244D38] disabled:opacity-50 cursor-pointer"
                >
                  {savingRzp
                    ? 'Saving...'
                    : rzpForm.keySecret || paymentLedger.razorpayStatus?.hasKeySecret
                    ? 'Save Razorpay Credentials'
                    : 'Save Key ID (Set Password Later)'}
                </button>

                <button
                  type="button"
                  disabled={testingRzp}
                  onClick={async () => {
                    setTestingRzp(true);
                    try {
                      const res = await apiFetch<{ message: string }>(
                        '/api/admin/payment-credentials/test',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            keyId: rzpForm.keyId || undefined,
                            keySecret: rzpForm.keySecret || undefined
                          })
                        },
                        token
                      );
                      notify(res.message);
                    } catch (err: any) {
                      notify(err.message || 'Razorpay credential verification failed.', 'error');
                    } finally {
                      setTestingRzp(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg border border-[#142E21] text-[#142E21] font-semibold hover:bg-[#F1EDE4] disabled:opacity-50 cursor-pointer"
                >
                  {testingRzp ? 'Testing...' : 'Test Razorpay Connection'}
                </button>

                {paymentLedger.razorpayStatus?.source === 'admin_dashboard' && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await apiFetch<{ razorpayStatus: StoreSettings['razorpayStatus'] }>(
                          '/api/admin/payment-credentials',
                          { method: 'DELETE' },
                          token
                        );
                        setPaymentLedger({ ...paymentLedger, razorpayStatus: res.razorpayStatus });
                        setRzpForm({ keyId: '', keySecret: '', webhookSecret: '' });
                        notify('Cleared saved keys and reverted to built-in Test Mode simulation.', 'info');
                        refreshStorefront();
                      } catch (err: any) {
                        notify(err.message || 'Failed to clear credentials.', 'error');
                      }
                    }}
                    className="px-4 py-2 rounded-lg border border-red-200 text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    Clear Keys & Use Test Simulation
                  </button>
                )}
              </div>

              <div className="pt-4 border-t border-[#17221B]/10 space-y-3">
                <div className="font-semibold text-[#142E21]">Enabled Checkout Payment Methods</div>
                <div className="flex flex-wrap gap-4">
                  {[
                    ['upiEnabled', 'UPI (GPay, PhonePe, Paytm)'],
                    ['cardsEnabled', 'Credit & Debit Cards'],
                    ['netbankingEnabled', 'NetBanking & Wallets'],
                    ['codEnabled', 'Cash on Delivery (COD)']
                  ].map(([field, label]) => (
                    <label key={field} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean((paymentLedger.paymentSettings as any)?.[field] ?? true)}
                        onChange={(e) =>
                          setPaymentLedger({
                            ...paymentLedger,
                            paymentSettings: {
                              ...paymentLedger.paymentSettings,
                              [field]: e.target.checked
                            }
                          })
                        }
                        className="accent-[#142E21]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSetting('payment', paymentLedger.paymentSettings)}
                  className="px-4 py-2 rounded-lg border border-[#142E21] text-[#142E21] font-semibold hover:bg-[#F1EDE4] cursor-pointer"
                >
                  Save Payment Methods
                </button>
              </div>
            </div>

            {/* Payment Transactions Ledger */}
            <div className="bg-white border border-[#17221B]/10 rounded-xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-[#17221B]/10 flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold text-[#142E21]">
                  Payment Transactions Ledger
                </h3>
                <span className="text-[11px] font-mono text-[#17221B]/60">
                  Latest {paymentLedger.payments.length} transactions
                </span>
              </div>
              <table className="w-full text-xs text-left tabular-nums">
                <thead>
                  <tr className="border-b border-[#17221B]/10 bg-[#FAF8F4] text-[#17221B]/65">
                    <th className="p-3">Order #</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Gateway Order ID</th>
                    <th className="p-3">Payment ID</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Verification</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17221B]/8">
                  {paymentLedger.payments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-[#17221B]/55">
                        No payment records yet.
                      </td>
                    </tr>
                  ) : (
                    paymentLedger.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="p-3 font-mono font-semibold text-[#142E21]">
                          {p.order_number}
                        </td>
                        <td className="p-3">
                          <div className="font-medium">{p.shipping_name}</div>
                          <div className="text-[11px] text-[#17221B]/55 font-mono">
                            {formatDate(p.created_at)}
                          </div>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-[#17221B]/75">
                          {p.gateway_order_id || '—'}
                        </td>
                        <td className="p-3 font-mono text-[11px] text-[#17221B]/75">
                          {p.gateway_payment_id || '—'}
                        </td>
                        <td className="p-3 uppercase font-mono text-[11px]">
                          {p.method_detail || p.payment_method || p.gateway}
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          {p.verified_server_side ? (
                            <span className="text-[#244D38] font-semibold">HMAC Verified</span>
                          ) : (
                            <span className="text-[#17221B]/55">Unverified / COD</span>
                          )}
                        </td>
                        <td className="p-3 uppercase font-mono text-[11px] font-semibold">
                          {p.status}
                        </td>
                        <td className="p-3 text-right font-mono font-semibold text-[#142E21]">
                          {formatInr(p.amount_inr)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 12. SETTINGS */}
        {activeTab === 'settings' && adminSettings && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-xl font-semibold text-[#142E21]">
                Website & GST Settings
              </h3>
              <label className="block font-semibold">Announcement Banner</label>
              <input
                value={adminSettings.website.announcementText || ''}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    website: { ...adminSettings.website, announcementText: e.target.value }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15"
              />
              <label className="block font-semibold">Company GSTIN</label>
              <input
                value={adminSettings.website.gstin || ''}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    website: { ...adminSettings.website, gstin: e.target.value }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <label className="block font-semibold">WhatsApp Support Number</label>
              <input
                value={adminSettings.website.whatsappNumber || ''}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    website: { ...adminSettings.website, whatsappNumber: e.target.value }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <button
                type="button"
                onClick={() => handleSaveSetting('website', adminSettings.website)}
                className="px-4 py-2 rounded-lg bg-[#142E21] text-white font-semibold cursor-pointer"
              >
                Save Website Settings
              </button>
            </div>

            <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-xl font-semibold text-[#142E21]">
                Shipping & COD Settings
              </h3>
              <label className="block font-semibold">Free Shipping Threshold (₹)</label>
              <input
                type="number"
                value={adminSettings.shipping.freeShippingThresholdInr ?? 999}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    shipping: {
                      ...adminSettings.shipping,
                      freeShippingThresholdInr: Number(e.target.value)
                    }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <label className="block font-semibold">Standard Shipping Fee (₹)</label>
              <input
                type="number"
                value={adminSettings.shipping.standardShippingFeeInr ?? 79}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    shipping: {
                      ...adminSettings.shipping,
                      standardShippingFeeInr: Number(e.target.value)
                    }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <label className="block font-semibold">COD Handling Fee (₹)</label>
              <input
                type="number"
                value={adminSettings.shipping.codFeeInr ?? 49}
                onChange={(e) =>
                  setAdminSettings({
                    ...adminSettings,
                    shipping: {
                      ...adminSettings.shipping,
                      codFeeInr: Number(e.target.value)
                    }
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 font-mono"
              />
              <button
                type="button"
                onClick={() => handleSaveSetting('shipping', adminSettings.shipping)}
                className="px-4 py-2 rounded-lg bg-[#142E21] text-white font-semibold cursor-pointer"
              >
                Save Shipping Settings
              </button>
            </div>

            <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 lg:col-span-2 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CreditCard className="w-4 h-4 text-[#244D38] mt-0.5 shrink-0" />
                <div>
                  <div className="font-display text-xl font-semibold text-[#142E21]">
                    Razorpay Gateway & Payment Password
                  </div>
                  <p className="text-[11px] text-[#17221B]/65 mt-0.5">
                    Current status:{' '}
                    <span className="font-mono font-semibold text-[#142E21]">
                      {adminSettings.razorpayStatus?.hasKeySecret
                        ? adminSettings.razorpayStatus.mode === 'live'
                          ? 'LIVE MODE CONFIGURED'
                          : 'RAZORPAY TEST KEYS CONFIGURED'
                        : 'TEST MODE SIMULATION (PAYMENT PASSWORD PENDING)'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className="px-4 py-2 rounded-lg bg-[#142E21] text-white font-semibold hover:bg-[#244D38] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Manage Payment Gateway →
              </button>
            </div>
          </div>
        )}
      </main>

      {invoiceOrder && <GstInvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}
