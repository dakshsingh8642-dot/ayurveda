import React, { useState, useEffect } from 'react';
import {
  Package,
  MapPin,
  Bell,
  User as UserIcon,
  Heart,
  LogOut,
  FileText,
  Truck,
  CheckCircle2,
  Trash2,
  Plus
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GstInvoiceModal, ProductCard } from '../components/SharedUI.tsx';
import { apiFetch, formatDate, formatInr, INDIAN_STATES } from '../lib/format.ts';
import type { Address, Order, User } from '../types.ts';

export function LoginPage() {
  const { setSession, navigate, notify } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      await setSession(res.user, res.token);
      notify(`Welcome back, ${res.user.name}`);
      navigate(res.user.role === 'admin' ? '/admin' : '/account');
    } catch (err: any) {
      notify(err.message || 'Sign in failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white border border-[#17221B]/10 rounded-2xl p-8 space-y-6">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
            Dakshayurveda Account
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#142E21] mt-1">Sign In</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>

          <div className="flex justify-between items-center text-xs">
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="text-[#244D38] hover:underline cursor-pointer"
            >
              Forgot password?
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-[#17221B]/65 hover:text-[#142E21] cursor-pointer"
            >
              Admin Portal →
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#17221B]/10 text-xs text-center text-[#17221B]/70">
          New to Dakshayurveda?{' '}
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="font-semibold text-[#142E21] hover:underline cursor-pointer"
          >
            Create an Account
          </button>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { setSession, navigate, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password })
      });
      await setSession(res.user, res.token);
      notify('Account created. Welcome to Dakshayurveda.');
      navigate('/account');
    } catch (err: any) {
      notify(err.message || 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white border border-[#17221B]/10 rounded-2xl p-8 space-y-6">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
            Join Dakshayurveda
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#142E21] mt-1">
            Create Customer Account
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">10-Digit Indian Mobile</label>
            <input
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="98XXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password (min 8 characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#17221B]/10 text-xs text-center text-[#17221B]/70">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="font-semibold text-[#142E21] hover:underline cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { navigate, notify } = useStore();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewCode, setPreviewCode] = useState('');

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string; previewResetCode?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email })
        }
      );
      if (res.previewResetCode) setPreviewCode(res.previewResetCode);
      notify(res.message);
      setStep('reset');
    } catch (err: any) {
      notify(err.message || 'Request failed.', 'error');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword })
      });
      notify(res.message);
      navigate('/login');
    } catch (err: any) {
      notify(err.message || 'Password reset failed.', 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white border border-[#17221B]/10 rounded-2xl p-8 space-y-5">
        <h1 className="font-display text-3xl font-semibold text-[#142E21]">Reset Password</h1>

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <p className="text-xs text-[#17221B]/70">
              Enter your registered email to receive a 6-digit password reset code.
            </p>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.in"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold cursor-pointer"
            >
              Send Reset Code
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            {previewCode && (
              <div className="p-3 rounded-lg bg-[#F1EDE4] border border-[#17221B]/10 text-xs font-mono">
                Verification Code (Dev Preview): <strong>{previewCode}</strong>
              </div>
            )}
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="6-digit verification code"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold cursor-pointer"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function CustomerDashboardPage() {
  const { user, token, logout, navigate, products, wishlistIds, notify, setSession } = useStore();
  const [tab, setTab] = useState<'orders' | 'addresses' | 'wishlist' | 'notifications' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [newAddr, setNewAddr] = useState({
    full_name: user?.name || '',
    phone: user?.phone || '',
    line1: '',
    line2: '',
    city: '',
    state: 'Maharashtra',
    pincode: '',
    address_type: 'Home'
  });

  const [profName, setProfName] = useState(user?.name || '');
  const [profPhone, setProfPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!token) return;
    apiFetch<{ orders: Order[] }>('/api/orders/mine', {}, token)
      .then((res) => setOrders(res.orders || []))
      .catch(() => {});
    apiFetch<{ addresses: Address[] }>('/api/addresses', {}, token)
      .then((res) => setAddresses(res.addresses || []))
      .catch(() => {});
    apiFetch<{ notifications: any[] }>('/api/notifications', {}, token)
      .then((res) => setNotifications(res.notifications || []))
      .catch(() => {});
  }, [token]);

  if (!user || !token) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#142E21]">Sign In to Access Your Dashboard</h1>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
        >
          Go to Sign In
        </button>
      </div>
    );
  }

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ address: Address }>(
        '/api/addresses',
        { method: 'POST', body: JSON.stringify({ ...newAddr, is_default: addresses.length === 0 }) },
        token
      );
      setAddresses((prev) => [res.address, ...prev]);
      setNewAddr({
        full_name: user.name,
        phone: user.phone,
        line1: '',
        line2: '',
        city: '',
        state: 'Maharashtra',
        pincode: '',
        address_type: 'Home'
      });
      notify('Address saved.');
    } catch (err: any) {
      notify(err.message || 'Could not save address.', 'error');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiFetch(`/api/addresses/${id}`, { method: 'DELETE' }, token);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      notify('Address removed.', 'info');
    } catch (err: any) {
      notify(err.message || 'Failed to delete address.', 'error');
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: User }>(
        '/api/auth/me',
        {
          method: 'PUT',
          body: JSON.stringify({
            name: profName,
            phone: profPhone,
            currentPassword: newPassword ? currentPassword : undefined,
            newPassword: newPassword || undefined
          })
        },
        token
      );
      await setSession(res.user, token);
      setCurrentPassword('');
      setNewPassword('');
      notify('Profile updated.');
    } catch (err: any) {
      notify(err.message || 'Update failed.', 'error');
    }
  };

  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17221B]/10 pb-6 mb-8">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
            Customer Wellness Portal
          </div>
          <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">
            Namaste, {user.name}
          </h1>
          <p className="text-xs text-[#17221B]/65 mt-1 font-mono">
            {user.email} · +91 {user.phone}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 rounded-lg bg-[#B88E3B] text-[#0E2218] text-xs font-semibold cursor-pointer"
            >
              Open Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#17221B]/15 text-xs font-semibold hover:bg-[#F1EDE4] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#17221B]/10 rounded-xl p-3 space-y-1">
          {[
            { id: 'orders', label: `My Orders (${orders.length})`, icon: Package },
            { id: 'addresses', label: `Saved Addresses (${addresses.length})`, icon: MapPin },
            { id: 'wishlist', label: `Wishlist (${savedProducts.length})`, icon: Heart },
            { id: 'notifications', label: `Notifications (${notifications.length})`, icon: Bell },
            { id: 'profile', label: 'Profile & Security', icon: UserIcon }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as any)}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === item.id ? 'bg-[#142E21] text-[#FAF8F4]' : 'text-[#17221B]/75 hover:bg-[#F1EDE4]'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        <div className="lg:col-span-9">
          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="bg-white border border-[#17221B]/10 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm text-[#17221B]/70">You haven’t placed any orders yet.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/shop')}
                    className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
                  >
                    Explore Shop
                  </button>
                </div>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#17221B]/8 pb-3">
                      <div>
                        <div className="font-mono text-sm font-bold text-[#142E21]">{o.order_number}</div>
                        <div className="text-xs text-[#17221B]/60">
                          Placed {formatDate(o.created_at)} · Status:{' '}
                          <span className="capitalize font-semibold text-[#244D38]">
                            {o.order_status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-base text-[#142E21] tabular-nums">
                          {formatInr(o.total_inr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(o)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#142E21] text-xs font-semibold text-[#142E21] hover:bg-[#F1EDE4] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          GST Invoice
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      {(o.items || []).map((item) => (
                        <div key={item.id} className="flex justify-between tabular-nums">
                          <span>
                            {item.product_name} ({item.variant_label}) × {item.quantity}
                          </span>
                          <span className="font-mono">{formatInr(item.line_total_inr)}</span>
                        </div>
                      ))}
                    </div>

                    {o.tracking_number && (
                      <div className="text-xs text-[#17221B]/70 font-mono bg-[#FAF8F4] px-3 py-2 rounded-lg">
                        Shipment: {o.shipping_provider} · AWB {o.tracking_number}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="bg-white border border-[#17221B]/10 rounded-xl p-5 flex justify-between gap-3"
                  >
                    <div className="text-xs space-y-1">
                      <div className="font-semibold text-sm text-[#142E21]">
                        {addr.full_name} · {addr.address_type}
                      </div>
                      <div className="text-[#17221B]/75">{addr.line1}</div>
                      {addr.line2 && <div className="text-[#17221B]/75">{addr.line2}</div>}
                      <div className="text-[#17221B]/75">
                        {addr.city}, {addr.state} – {addr.pincode}
                      </div>
                      <div className="font-mono text-[#17221B]/65">+91 {addr.phone}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                      className="text-[#17221B]/45 hover:text-red-700 self-start cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddAddress}
                className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2 font-display text-xl font-semibold text-[#142E21]">
                  <Plus className="w-4 h-4" />
                  Add New Indian Delivery Address
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={newAddr.full_name}
                    onChange={(e) => setNewAddr({ ...newAddr, full_name: e.target.value })}
                    placeholder="Recipient Full Name"
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                  />
                  <input
                    required
                    maxLength={10}
                    value={newAddr.phone}
                    onChange={(e) =>
                      setNewAddr({ ...newAddr, phone: e.target.value.replace(/\D/g, '') })
                    }
                    placeholder="10-Digit Mobile"
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
                  />
                  <input
                    required
                    value={newAddr.line1}
                    onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                    placeholder="House / Flat / Street"
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                  />
                  <input
                    required
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                    placeholder="City"
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                  />
                  <select
                    value={newAddr.state}
                    onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    maxLength={6}
                    value={newAddr.pincode}
                    onChange={(e) =>
                      setNewAddr({ ...newAddr, pincode: e.target.value.replace(/\D/g, '') })
                    }
                    placeholder="6-Digit PIN Code"
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
                  />
                  <select
                    value={newAddr.address_type}
                    onChange={(e) => setNewAddr({ ...newAddr, address_type: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
                >
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {savedProducts.length === 0 ? (
                <div className="bg-white border border-[#17221B]/10 rounded-xl p-8 text-sm text-[#17221B]/65">
                  No saved formulations yet.
                </div>
              ) : (
                savedProducts.map((p) => <ProductCard key={p.id} product={p} />)
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-[#17221B]/10 rounded-xl divide-y divide-[#17221B]/8">
              {notifications.length === 0 ? (
                <div className="p-8 text-sm text-[#17221B]/65">No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-5 flex justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-[#142E21]">{n.title}</div>
                      <p className="text-xs text-[#17221B]/70 mt-1">{n.message}</p>
                    </div>
                    <span className="text-xs text-[#17221B]/50 shrink-0">{formatDate(n.created_at)}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form
              onSubmit={handleUpdateProfile}
              className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4 max-w-xl"
            >
              <h2 className="font-display text-2xl font-semibold text-[#142E21]">
                Profile & Password
              </h2>
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  required
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">10-Digit Mobile</label>
                <input
                  required
                  maxLength={10}
                  value={profPhone}
                  onChange={(e) => setProfPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
                />
              </div>
              <div className="pt-3 border-t border-[#17221B]/10 space-y-3">
                <div className="text-xs font-semibold text-[#17221B]/70">
                  Change Password (Optional)
                </div>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 characters)"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}
        </div>
      </div>

      {invoiceOrder && <GstInvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}

const ORDER_STAGES = [
  { key: 'placed', label: 'Placed' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' }
];

export function OrderTrackingPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [contact, setContact] = useState('');
  const [tracked, setTracked] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ order: Order }>(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&contact=${encodeURIComponent(contact)}`
      );
      setTracked(res.order);
    } catch (err: any) {
      setTracked(null);
      setError(err.message || 'Could not locate order.');
    } finally {
      setLoading(false);
    }
  };

  const activeIndex = tracked
    ? ORDER_STAGES.findIndex((s) => s.key === tracked.order_status)
    : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
          Pan-India Dispatch Tracker
        </div>
        <h1 className="font-display text-4xl font-semibold text-[#142E21]">Track Your Order</h1>
        <p className="text-sm text-[#17221B]/70">
          Enter your Dakshayurveda Order Number and registered phone or email to inspect shipment
          progress and download your GST Tax Invoice.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white border border-[#17221B]/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold mb-1">Order Number</label>
          <input
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="e.g. DAK-2026-1042"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono uppercase"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="block text-xs font-semibold mb-1">Registered Phone or Email</label>
          <input
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="e.g. 9845023187"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
          >
            {loading ? 'Checking...' : 'Track'}
          </button>
        </div>
      </form>

      <p className="text-xs text-center text-[#17221B]/55 mt-3">
        Sample live lookup: Order <span className="font-mono">DAK-2026-1042</span> · Phone{' '}
        <span className="font-mono">9845023187</span>
      </p>

      {error && (
        <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 text-center">
          {error}
        </div>
      )}

      {tracked && (
        <div className="mt-8 bg-white border border-[#17221B]/10 rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap justify-between gap-4 border-b border-[#17221B]/10 pb-5">
            <div>
              <div className="font-mono text-lg font-bold text-[#142E21]">{tracked.order_number}</div>
              <div className="text-xs text-[#17221B]/65 mt-0.5">
                Ordered {formatDate(tracked.created_at)} · Destination: {tracked.shipping_state} (
                {tracked.shipping_pincode})
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowInvoice(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#142E21] text-xs font-semibold text-[#142E21] hover:bg-[#F1EDE4] cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                GST Invoice
              </button>
            </div>
          </div>

          {tracked.order_status === 'cancelled' ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              This order has been cancelled.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              {ORDER_STAGES.map((stage, idx) => {
                const completed = idx <= activeIndex;
                return (
                  <div
                    key={stage.key}
                    className={`p-3 rounded-xl border text-center space-y-1.5 ${
                      completed
                        ? 'bg-[#142E21] text-[#FAF8F4] border-[#142E21]'
                        : 'bg-[#FAF8F4] text-[#17221B]/50 border-[#17221B]/10'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 mx-auto ${completed ? 'text-[#DFC78E]' : 'opacity-35'}`}
                    />
                    <div className="text-xs font-semibold">{stage.label}</div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs bg-[#FAF8F4] p-5 rounded-xl border border-[#17221B]/8">
            <div className="space-y-1">
              <div className="font-semibold text-[#142E21] flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[#244D38]" />
                Courier & AWB Details
              </div>
              <div>Provider: {tracked.shipping_provider || 'Delhivery'}</div>
              <div className="font-mono">
                Tracking AWB: {tracked.tracking_number || 'Assigning upon dispatch'}
              </div>
            </div>
            <div className="space-y-1 sm:text-right tabular-nums">
              <div className="font-semibold text-[#142E21]">Payment & Total</div>
              <div className="uppercase">
                {tracked.payment_method} · {tracked.payment_status.replace(/_/g, ' ')}
              </div>
              <div className="font-mono text-sm font-bold text-[#142E21]">
                {formatInr(tracked.total_inr)}
              </div>
            </div>
          </div>
        </div>
      )}

      {showInvoice && tracked && (
        <GstInvoiceModal order={tracked} onClose={() => setShowInvoice(false)} />
      )}
    </div>
  );
}
