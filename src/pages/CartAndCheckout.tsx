import React, { useState, useEffect } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  Tag,
  ShieldCheck,
  CreditCard,
  Smartphone,
  Building2,
  Banknote,
  CheckCircle2,
  FileText
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BotanicalImage, GstInvoiceModal } from '../components/SharedUI.tsx';
import { apiFetch, formatInr, INDIAN_STATES } from '../lib/format.ts';
import type { Address, Order } from '../types.ts';

export function CartPage() {
  const { cart, cartSubtotal, updateCartQty, removeFromCart, navigate, settings } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number; description: string } | null>(null);
  const [couponError, setCouponError] = useState('');

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    try {
      const res = await apiFetch<{ coupon: { code: string; discountInr: number; description: string } }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponInput, subtotalInr: cartSubtotal })
        }
      );
      setAppliedCoupon(res.coupon);
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponError(err.message || 'Invalid coupon.');
    }
  };

  const freeThreshold = settings.shipping.freeShippingThresholdInr ?? 999;
  const standardFee = settings.shipping.standardShippingFeeInr ?? 79;
  const discountedSubtotal = Math.max(0, cartSubtotal - (appliedCoupon?.discountInr || 0));
  const estShipping = discountedSubtotal >= freeThreshold || cart.length === 0 ? 0 : standardFee;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-4xl font-semibold text-[#142E21] mb-8">Your Apothecary Cart</h1>

      {cart.length === 0 ? (
        <div className="bg-white border border-[#17221B]/10 rounded-xl p-12 text-center space-y-4">
          <p className="text-sm text-[#17221B]/70">Your cart is currently empty.</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-4">
            {cart.map((item) => (
              <div
                key={item.variantId}
                className="bg-white border border-[#17221B]/10 rounded-xl p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center"
              >
                <BotanicalImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-24 h-20 rounded-lg object-cover bg-[#F1EDE4] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${item.slug}`)}
                    className="font-display text-xl font-semibold text-[#142E21] hover:text-[#244D38] text-left cursor-pointer"
                  >
                    {item.name}
                  </button>
                  <div className="text-xs text-[#17221B]/60 mt-0.5">
                    {item.variantLabel} · SKU {item.sku} · GST {item.gstRate}%
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center border border-[#17221B]/15 rounded-lg bg-[#FAF8F4]">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.variantId, item.quantity - 1)}
                      className="p-2 hover:bg-[#F1EDE4] cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-mono tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.variantId, item.quantity + 1)}
                      className="p-2 hover:bg-[#F1EDE4] cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="w-24 text-right font-mono font-semibold text-sm text-[#142E21] tabular-nums">
                    {formatInr(item.priceInr * item.quantity)}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.variantId)}
                    aria-label="Remove item"
                    className="p-2 text-[#17221B]/50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[#142E21]">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="space-y-2">
              <label className="text-xs font-semibold text-[#17221B]">Apply Promo Code</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Try VEDA10 or WELCOME150"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs font-mono uppercase"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg border border-[#142E21] text-xs font-semibold text-[#142E21] hover:bg-[#F1EDE4] cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {couponError && <p className="text-xs text-red-700">{couponError}</p>}
              {appliedCoupon && (
                <p className="text-xs text-[#244D38] flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" />
                  {appliedCoupon.code} applied (-{formatInr(appliedCoupon.discountInr)})
                </p>
              )}
            </form>

            <div className="space-y-2 text-sm border-t border-[#17221B]/10 pt-4 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Taxable Subtotal</span>
                <span className="font-mono">{formatInr(cartSubtotal)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-[#244D38]">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span className="font-mono">-{formatInr(appliedCoupon.discountInr)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Estimated Shipping</span>
                <span className="font-mono">{estShipping === 0 ? 'FREE' : formatInr(estShipping)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#17221B]/55">
                <span>GST (CGST/SGST or IGST)</span>
                <span>Calculated at checkout</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full py-3.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CheckoutPage() {
  const { cart, user, token, clearCart, notify, navigate, refreshStorefront, settings } = useStore();
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);

  const [email, setEmail] = useState(user?.email || '');
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [notes, setNotes] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking' | 'cod'>('upi');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [calcError, setCalcError] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  // Razorpay Test Mode Interactive Modal state
  const [rzpPending, setRzpPending] = useState<{
    order: Order;
    razorpay: {
      mode: string;
      keyId: string;
      gatewayOrderId: string;
      amountPaise: number;
      testPaymentId: string;
      testSignature: string;
    };
  } | null>(null);
  const [upiHandle, setUpiHandle] = useState('customer@okhdfcbank');
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch<{ addresses: Address[] }>('/api/addresses', {}, token)
      .then((res) => {
        setSavedAddresses(res.addresses || []);
        const def = res.addresses?.find((a) => a.is_default) || res.addresses?.[0];
        if (def) {
          setFullName(def.full_name);
          setPhone(def.phone);
          setLine1(def.line1);
          setLine2(def.line2 || '');
          setLandmark(def.landmark || '');
          setCity(def.city);
          setState(def.state);
          setPincode(def.pincode);
        }
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    const enabled: ('upi' | 'card' | 'netbanking' | 'cod')[] = [];
    if (settings.payment?.upiEnabled ?? true) enabled.push('upi');
    if (settings.payment?.cardsEnabled ?? true) enabled.push('card');
    if (settings.payment?.netbankingEnabled ?? true) enabled.push('netbanking');
    if (settings.payment?.codEnabled ?? true) enabled.push('cod');
    if (enabled.length > 0 && !enabled.includes(paymentMethod)) {
      setPaymentMethod(enabled[0]);
    }
  }, [settings.payment, paymentMethod]);

  useEffect(() => {
    if (cart.length === 0) return;
    setCalcError('');
    apiFetch<{ summary: any }>('/api/checkout/calculate', {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        state,
        paymentMethod,
        couponCode: appliedCoupon || undefined
      })
    })
      .then((res) => setSummary(res.summary))
      .catch((err: any) => {
        setCalcError(err.message || 'Unable to compute totals.');
        if (appliedCoupon) setAppliedCoupon('');
      });
  }, [cart, state, paymentMethod, appliedCoupon]);

  const applyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedCoupon(couponCode.trim().toUpperCase());
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlacingOrder(true);
    try {
      const res = await apiFetch<{ order: Order; items: any[]; razorpay: any }>(
        '/api/checkout/create-order',
        {
          method: 'POST',
          body: JSON.stringify({
            items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
            email,
            address: {
              full_name: fullName,
              phone,
              line1,
              line2,
              landmark,
              city,
              state,
              pincode
            },
            paymentMethod,
            couponCode: appliedCoupon || undefined,
            notes
          })
        },
        token
      );

      if (paymentMethod === 'cod' || !res.razorpay) {
        setConfirmedOrder({ ...res.order, items: res.items });
        clearCart();
        refreshStorefront();
        notify(`Order ${res.order.order_number} confirmed!`);
      } else if (res.razorpay.mode === 'razorpay_configured') {
        const loaded = await new Promise<boolean>((resolve) => {
          if ((window as any).Razorpay) return resolve(true);
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });

        if (!loaded || !(window as any).Razorpay) {
          notify('Could not load Razorpay Checkout script. Check network connectivity.', 'error');
          return;
        }

        const rzp = new (window as any).Razorpay({
          key: res.razorpay.keyId,
          amount: res.razorpay.amountPaise,
          currency: 'INR',
          name: 'Dakshayurveda Wellness',
          description: `Order ${res.order.order_number}`,
          order_id: res.razorpay.gatewayOrderId,
          prefill: {
            name: fullName,
            email,
            contact: phone
          },
          theme: { color: '#142E21' },
          handler: async (rzpResponse: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await apiFetch<{ verified: boolean; order: Order; items: any[] }>(
                '/api/payments/razorpay/verify',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    orderNumber: res.order.order_number,
                    razorpay_order_id: rzpResponse.razorpay_order_id,
                    razorpay_payment_id: rzpResponse.razorpay_payment_id,
                    razorpay_signature: rzpResponse.razorpay_signature,
                    methodDetail: paymentMethod.toUpperCase()
                  })
                },
                token
              );
              setConfirmedOrder({ ...verified.order, items: verified.items });
              clearCart();
              refreshStorefront();
              notify('Payment verified and order confirmed.');
            } catch (verifyErr: any) {
              notify(verifyErr.message || 'Payment verification failed.', 'error');
            }
          }
        });
        rzp.open();
      } else {
        setRzpPending({ order: { ...res.order, items: res.items }, razorpay: res.razorpay });
      }
    } catch (err: any) {
      notify(err.message || 'Failed to place order.', 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCompleteRazorpayTest = async () => {
    if (!rzpPending) return;
    setVerifyingPayment(true);
    try {
      const res = await apiFetch<{ verified: boolean; order: Order; items: any[] }>(
        '/api/payments/razorpay/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            orderNumber: rzpPending.order.order_number,
            razorpay_order_id: rzpPending.razorpay.gatewayOrderId,
            razorpay_payment_id: rzpPending.razorpay.testPaymentId,
            razorpay_signature: rzpPending.razorpay.testSignature,
            methodDetail: paymentMethod === 'upi' ? `UPI (${upiHandle})` : paymentMethod.toUpperCase()
          })
        },
        token
      );
      setConfirmedOrder({ ...res.order, items: res.items });
      setRzpPending(null);
      clearCart();
      refreshStorefront();
      notify('Payment verified and order confirmed.');
    } catch (err: any) {
      notify(err.message || 'Payment verification failed.', 'error');
    } finally {
      setVerifyingPayment(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#17221B]/10 rounded-2xl p-8 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-[#244D38] mx-auto" />
          <div className="text-xs uppercase tracking-wider text-[#244D38] font-semibold">
            Order Confirmed
          </div>
          <h1 className="font-display text-4xl font-semibold text-[#142E21]">
            Dhanyavaad, {confirmedOrder.shipping_name}
          </h1>
          <p className="text-sm text-[#17221B]/75">
            Order <span className="font-mono font-semibold">{confirmedOrder.order_number}</span> is
            confirmed for dispatch to {confirmedOrder.shipping_state} ({confirmedOrder.shipping_pincode}).
          </p>

          <div className="bg-[#FAF8F4] border border-[#17221B]/10 rounded-xl p-5 text-left text-xs space-y-2 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#17221B]/65">Payment Method</span>
              <span className="font-semibold uppercase">
                {confirmedOrder.payment_method} ({confirmedOrder.payment_status.replace(/_/g, ' ')})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#17221B]/65">Courier Partner</span>
              <span className="font-semibold">
                {confirmedOrder.shipping_provider} · {confirmedOrder.tracking_number}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#17221B]/10 text-sm font-semibold text-[#142E21]">
              <span>Total Amount</span>
              <span className="font-mono">{formatInr(confirmedOrder.total_inr)}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowInvoice(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              View GST Tax Invoice
            </button>
            <button
              type="button"
              onClick={() => navigate('/track-order')}
              className="px-5 py-2.5 rounded-lg border border-[#142E21] text-[#142E21] text-xs font-semibold hover:bg-[#F1EDE4] cursor-pointer"
            >
              Track Shipment
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 rounded-lg border border-[#17221B]/15 text-xs font-semibold hover:bg-[#F1EDE4] cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>

        {showInvoice && <GstInvoiceModal order={confirmedOrder} onClose={() => setShowInvoice(false)} />}
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#142E21]">Your Cart is Empty</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
        >
          Browse Formulations
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="font-display text-4xl font-semibold text-[#142E21] mb-8">Checkout</h1>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {savedAddresses.length > 0 && (
            <div className="bg-white border border-[#17221B]/10 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-[#142E21]">Select Saved Address</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setFullName(addr.full_name);
                      setPhone(addr.phone);
                      setLine1(addr.line1);
                      setLine2(addr.line2);
                      setLandmark(addr.landmark);
                      setCity(addr.city);
                      setState(addr.state);
                      setPincode(addr.pincode);
                    }}
                    className="text-left p-3.5 rounded-lg border border-[#17221B]/15 hover:border-[#142E21] bg-[#FAF8F4] text-xs space-y-1 cursor-pointer"
                  >
                    <div className="font-semibold text-[#142E21]">
                      {addr.full_name} ({addr.address_type})
                    </div>
                    <div className="text-[#17221B]/70">{addr.line1}</div>
                    <div className="text-[#17221B]/70">
                      {addr.city}, {addr.state} – {addr.pincode}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#142E21]">
              Indian Delivery Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email for GST Invoice *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">10-Digit Indian Mobile *</label>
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
                <label className="block text-xs font-semibold mb-1">6-Digit PIN Code *</label>
                <input
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="400001"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">House / Flat / Building & Street *</label>
              <input
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Locality / Sector</label>
                <input
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">State / UT *</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Order Notes (Optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Landmark or delivery timing instructions"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
              />
            </div>
          </div>

          <div className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#142E21]">
              Payment Method (India)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm)', icon: Smartphone, enabled: settings.payment?.upiEnabled ?? true },
                { id: 'card', label: 'Credit / Debit Cards', icon: CreditCard, enabled: settings.payment?.cardsEnabled ?? true },
                { id: 'netbanking', label: 'Indian NetBanking & Wallets', icon: Building2, enabled: settings.payment?.netbankingEnabled ?? true },
                { id: 'cod', label: 'Cash on Delivery (+₹49)', icon: Banknote, enabled: settings.payment?.codEnabled ?? true }
              ]
                .filter((m) => m.enabled)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as any)}
                    className={`flex items-center gap-3 p-4 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer ${
                      paymentMethod === m.id
                        ? 'bg-[#142E21] text-[#FAF8F4] border-[#142E21]'
                        : 'bg-[#FAF8F4] text-[#17221B] border-[#17221B]/15 hover:border-[#142E21]'
                    }`}
                  >
                    <m.icon className="w-4 h-4 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                ))}
            </div>
            <p className="text-xs text-[#17221B]/60 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#244D38]" />
              Online payments verify server-side via HMAC-SHA256 Razorpay signature verification.
            </p>
          </div>
        </div>

        {/* Summary Column */}
        <div className="lg:col-span-5 bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-2xl font-semibold text-[#142E21]">Order & GST Summary</h2>

          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={item.variantId} className="flex justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#17221B]">{item.name}</div>
                  <div className="text-[#17221B]/60">
                    {item.variantLabel} × {item.quantity} (GST {item.gstRate}%)
                  </div>
                </div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatInr(item.priceInr * item.quantity)}
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-3 border-t border-[#17221B]/10">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Coupon: VEDA10 / AYUR15"
              className="flex-1 px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs font-mono uppercase"
            />
            <button
              type="button"
              onClick={applyPromo}
              className="px-4 py-2 rounded-lg border border-[#142E21] text-xs font-semibold text-[#142E21] hover:bg-[#F1EDE4] cursor-pointer"
            >
              Apply
            </button>
          </div>
          {calcError && <p className="text-xs text-red-700">{calcError}</p>}

          {summary && (
            <div className="space-y-2 text-xs tabular-nums border-t border-[#17221B]/10 pt-4">
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Taxable Subtotal</span>
                <span className="font-mono">{formatInr(summary.subtotalInr)}</span>
              </div>
              {summary.discountInr > 0 && (
                <div className="flex justify-between text-[#244D38]">
                  <span>Coupon Discount ({summary.appliedCoupon})</span>
                  <span className="font-mono">-{formatInr(summary.discountInr)}</span>
                </div>
              )}
              {summary.cgstInr > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-[#17221B]/70">CGST (Uttarakhand Intra-State)</span>
                    <span className="font-mono">{formatInr(summary.cgstInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#17221B]/70">SGST (Uttarakhand Intra-State)</span>
                    <span className="font-mono">{formatInr(summary.sgstInr)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-[#17221B]/70">IGST ({state} Inter-State)</span>
                  <span className="font-mono">{formatInr(summary.igstInr)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Shipping</span>
                <span className="font-mono">
                  {summary.shippingInr === 0 ? 'FREE' : formatInr(summary.shippingInr)}
                </span>
              </div>
              {summary.codFeeInr > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#17221B]/70">COD Fee</span>
                  <span className="font-mono">{formatInr(summary.codFeeInr)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#17221B]/15 text-base font-bold text-[#142E21]">
                <span>Total Payable</span>
                <span className="font-mono">{formatInr(summary.totalInr)}</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={placingOrder || !summary}
            className="w-full py-3.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] disabled:opacity-50 cursor-pointer"
          >
            {placingOrder
              ? 'Creating Order...'
              : paymentMethod === 'cod'
              ? 'Place COD Order'
              : `Pay ${summary ? formatInr(summary.totalInr) : ''} Securely`}
          </button>
        </div>
      </form>

      {/* Razorpay Test Mode Checkout Modal */}
      {rzpPending && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-[#17221B]/15">
            <div className="bg-[#142E21] text-[#FAF8F4] p-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-[#DFC78E]">Razorpay Checkout (Test Mode)</div>
                <div className="font-display text-xl font-semibold">Dakshayurveda Wellness</div>
              </div>
              <div className="font-mono text-lg font-bold tabular-nums">
                {formatInr(rzpPending.order.total_inr)}
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="text-xs text-[#17221B]/70 font-mono">
                Gateway Order: {rzpPending.razorpay.gatewayOrderId}
              </div>

              {paymentMethod === 'upi' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold">Enter Test UPI ID</label>
                  <input
                    value={upiHandle}
                    onChange={(e) => setUpiHandle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
                  />
                </div>
              )}

              <p className="text-xs text-[#17221B]/65 leading-relaxed">
                Test mode simulates a verified Razorpay payment and submits the HMAC signature to
                <span className="font-mono"> /api/payments/razorpay/verify</span> for server-side verification.
              </p>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRzpPending(null)}
                  className="flex-1 py-2.5 rounded-lg border border-[#17221B]/15 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={verifyingPayment}
                  onClick={handleCompleteRazorpayTest}
                  className="flex-1 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
                >
                  {verifyingPayment ? 'Verifying...' : 'Authorize Test Payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
