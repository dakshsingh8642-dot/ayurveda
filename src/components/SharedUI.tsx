import React, { useState } from 'react';
import {
  Search,
  ShoppingBag,
  User as UserIcon,
  Heart,
  X,
  Plus,
  Minus,
  Trash2,
  Menu,
  Star,
  Printer,
  MessageCircle,
  ArrowRight,
  Leaf,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiFetch, formatDate, formatInr } from '../lib/format.ts';
import type { Order, Product } from '../types.ts';

export function BotanicalImage({
  src,
  alt,
  className = ''
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EFECE4] to-[#E3DDD0] text-[#244D38] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Leaf className="w-8 h-8 mb-2 opacity-75" strokeWidth={1.5} />
        <span className="font-display text-base font-semibold tracking-tight text-[#142E21] line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { navigate, addToCart, wishlistIds, toggleWishlist } = useStore();
  const defaultVariant = product.variants[0];
  const isWishlisted = wishlistIds.includes(product.id);
  const inStock = defaultVariant && defaultVariant.stock_qty > 0;
  const discountPct =
    defaultVariant && defaultVariant.mrp_inr > defaultVariant.price_inr
      ? Math.round(((defaultVariant.mrp_inr - defaultVariant.price_inr) / defaultVariant.mrp_inr) * 100)
      : 0;

  return (
    <article className="group flex flex-col bg-white border border-[#17221B]/10 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[#F1EDE4] overflow-hidden">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#142E21]"
        >
          <BotanicalImage
            src={product.images[0]?.image_url}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 border border-[#17221B]/10 flex items-center justify-center text-[#17221B] hover:text-[#142E21] transition-colors cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#B88E3B] text-[#B88E3B]' : ''}`} />
        </button>
      </div>

      <div className="flex-1 flex flex-col p-5 gap-2">
        <div className="flex items-center justify-between gap-2 text-xs text-[#17221B]/60">
          <span className="truncate">
            {product.category_name || 'Ayurveda'} · {product.dosha_suitability}
          </span>
          {product.avg_rating > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums text-[#17221B]/80 shrink-0">
              <Star className="w-3.5 h-3.5 fill-[#B88E3B] text-[#B88E3B]" />
              {product.avg_rating.toFixed(1)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="text-left font-display text-xl font-semibold text-[#17221B] leading-snug hover:text-[#244D38] transition-colors cursor-pointer"
        >
          {product.name}
        </button>

        <p className="text-sm text-[#17221B]/70 line-clamp-2 leading-relaxed">{product.subtitle}</p>

        <div className="mt-auto pt-3 border-t border-[#17221B]/8 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="font-mono text-base font-semibold text-[#142E21]">
                {formatInr(defaultVariant?.price_inr ?? product.base_price_inr)}
              </span>
              {(defaultVariant?.mrp_inr ?? product.mrp_inr) >
                (defaultVariant?.price_inr ?? product.base_price_inr) && (
                <span className="font-mono text-xs text-[#17221B]/45 line-through">
                  {formatInr(defaultVariant?.mrp_inr ?? product.mrp_inr)}
                </span>
              )}
            </div>
            <div className="text-xs text-[#17221B]/55">
              {defaultVariant?.label}
              {discountPct > 0 ? ` · Save ${discountPct}%` : ''}
            </div>
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={() => addToCart(product, defaultVariant, 1)}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#142E21] text-[#FAF8F4] hover:bg-[#244D38] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {inStock ? 'Add to Cart' : 'Out of Stock'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function GstInvoiceModal({
  order,
  onClose
}: {
  order: Order;
  onClose: () => void;
}) {
  const { settings } = useStore();
  const seller = settings.website;
  const addr = order.shipping_address;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-xl border border-[#17221B]/15 shadow-xl overflow-hidden my-8">
        <div className="no-print flex items-center justify-between px-6 py-4 bg-[#F1EDE4] border-b border-[#17221B]/10">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#142E21]">GST Tax Invoice</h3>
            <p className="text-xs text-[#17221B]/65 font-mono">INV-{order.order_number}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 rounded-lg border border-[#17221B]/15 hover:bg-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 space-y-6 text-sm text-[#17221B]">
          <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-[#17221B]/10 pb-5">
            <div>
              <div className="font-display text-2xl font-bold text-[#142E21]">
                {seller.brandName || 'Dakshayurveda'}
              </div>
              <p className="text-xs text-[#17221B]/70 mt-1 max-w-xs">{seller.address}</p>
              <p className="text-xs font-mono mt-1">GSTIN: {seller.gstin || '05AABCD4829K1Z4'}</p>
              <p className="text-xs font-mono">AYUSH Lic: {seller.ayushLicense || 'UK.AY-412/2021'}</p>
            </div>
            <div className="sm:text-right space-y-1">
              <div className="text-xs uppercase tracking-wider text-[#17221B]/60">Tax Invoice</div>
              <div className="font-mono font-semibold">Invoice #: INV-{order.order_number}</div>
              <div className="font-mono text-xs">Order #: {order.order_number}</div>
              <div className="text-xs text-[#17221B]/70">Issued: {formatDate(order.created_at)}</div>
              <div className="text-xs text-[#17221B]/70 capitalize">
                Payment: {order.payment_method} ({order.payment_status.replace(/_/g, ' ')})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-[#FAF8F4] p-4 rounded-lg border border-[#17221B]/8">
            <div>
              <div className="text-xs font-semibold text-[#17221B]/60 mb-1">Billed & Shipped To</div>
              <div className="font-semibold">{addr?.full_name || order.shipping_name}</div>
              <div className="text-xs text-[#17221B]/75 mt-0.5">
                {addr?.line1}
                {addr?.line2 ? `, ${addr.line2}` : ''}
              </div>
              <div className="text-xs text-[#17221B]/75">
                {addr?.city}, {order.shipping_state} – {order.shipping_pincode}
              </div>
              <div className="text-xs font-mono mt-1">Phone: +91 {order.shipping_phone}</div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs font-semibold text-[#17221B]/60 mb-1">Place of Supply</div>
              <div className="font-medium">{order.shipping_state} (India)</div>
              {order.tracking_number && (
                <div className="text-xs font-mono mt-2">
                  {order.shipping_provider} AWB: {order.tracking_number}
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#17221B]/15 text-xs text-[#17221B]/65">
                  <th className="py-2 pr-3">Item & Variant</th>
                  <th className="py-2 px-2">HSN</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Rate</th>
                  <th className="py-2 px-2 text-right">GST</th>
                  <th className="py-2 pl-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17221B]/8 tabular-nums">
                {(order.items || []).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{item.product_name}</div>
                      <div className="text-xs text-[#17221B]/60">
                        {item.variant_label} · SKU: {item.sku}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-xs">{item.hsn_code}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{item.quantity}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{formatInr(item.unit_price_inr)}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs">
                      {item.gst_rate}% ({formatInr(item.gst_amount_inr)})
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold">
                      {formatInr(item.line_total_inr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full sm:w-72 space-y-1.5 text-xs tabular-nums border-t border-[#17221B]/15 pt-4">
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Taxable Subtotal</span>
                <span className="font-mono">{formatInr(order.subtotal_inr)}</span>
              </div>
              {order.discount_inr > 0 && (
                <div className="flex justify-between text-[#244D38]">
                  <span>Discount ({order.coupon_code})</span>
                  <span className="font-mono">-{formatInr(order.discount_inr)}</span>
                </div>
              )}
              {order.cgst_inr > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-[#17221B]/70">CGST (Intra-State)</span>
                    <span className="font-mono">{formatInr(order.cgst_inr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#17221B]/70">SGST (Intra-State)</span>
                    <span className="font-mono">{formatInr(order.sgst_inr)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-[#17221B]/70">IGST (Inter-State)</span>
                  <span className="font-mono">{formatInr(order.igst_inr)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#17221B]/70">Shipping</span>
                <span className="font-mono">{order.shipping_inr === 0 ? 'FREE' : formatInr(order.shipping_inr)}</span>
              </div>
              {order.cod_fee_inr > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#17221B]/70">COD Handling Fee</span>
                  <span className="font-mono">{formatInr(order.cod_fee_inr)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#17221B]/15 text-sm font-semibold text-[#142E21]">
                <span>Grand Total (INR)</span>
                <span className="font-mono">{formatInr(order.total_inr)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Header() {
  const {
    route,
    navigate,
    user,
    cartCount,
    setCartOpen,
    searchOpen,
    setSearchOpen,
    settings
  } = useStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const navItems = [
    { label: 'Shop', path: '/shop' },
    { label: 'Categories', path: '/categories' },
    { label: 'Journal', path: '/blog' },
    { label: 'Track Order', path: '/track-order' },
    { label: 'About', path: '/about' }
  ];

  const announcement =
    settings.website.announcementText ||
    'Complimentary pan-India shipping on orders above ₹999 · Use code VEDA10 for 10% off';

  return (
    <div className="sticky top-0 z-40 no-print">
      {!bannerDismissed && (
        <div className="h-9 bg-[#142E21] text-[#FAF8F4] px-4 flex items-center justify-center relative text-xs">
          <p className="truncate pr-6">{announcement}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-[#FAF8F4]/75 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-[#FAF8F4]/95 backdrop-blur-md border-b border-[#17221B]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-2xl font-bold tracking-tight text-[#142E21] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dakshayurveda
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#17221B]/80">
            {navItems.map((item) => {
              const active = route.startsWith(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b cursor-pointer ${
                    active
                      ? 'text-[#142E21] border-[#B88E3B] font-semibold'
                      : 'border-transparent hover:text-[#142E21] hover:border-[#142E21]/40'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action cluster */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Search formulations"
              className="p-2.5 rounded-lg text-[#17221B]/80 hover:text-[#142E21] hover:bg-[#F1EDE4] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                navigate(user ? (user.role === 'admin' ? '/admin' : '/account') : '/login')
              }
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#17221B] hover:bg-[#F1EDE4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-4 h-4" />
              <span>{user ? (user.role === 'admin' ? 'Admin' : user.name.split(' ')[0]) : 'Account'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#17221B] hover:bg-[#F1EDE4] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-[#17221B]/10 bg-white px-4 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-3">
              <Search className="w-4 h-4 text-[#17221B]/50 shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Ashwagandha, Kumkumadi, Hair Oil, Immunity..."
                className="flex-1 bg-transparent text-sm text-[#17221B] placeholder:text-[#17221B]/45 focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#17221B]/10 bg-[#FAF8F4] px-4 py-4 space-y-2">
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#17221B] hover:bg-[#F1EDE4]"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-[#17221B]/10 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigate(user ? (user.role === 'admin' ? '/admin' : '/account') : '/login');
                  setMobileMenuOpen(false);
                }}
                className="flex-1 px-3 py-2.5 rounded-lg border border-[#17221B]/15 text-xs font-semibold text-center"
              >
                {user ? 'My Account' : 'Sign In / Register'}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate('/wishlist');
                  setMobileMenuOpen(false);
                }}
                className="flex-1 px-3 py-2.5 rounded-lg border border-[#17221B]/15 text-xs font-semibold text-center"
              >
                Wishlist
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}

export function CartDrawer() {
  const { cart, cartOpen, setCartOpen, cartSubtotal, updateCartQty, removeFromCart, navigate, settings } =
    useStore();

  if (!cartOpen) return null;

  const freeThreshold = settings.shipping.freeShippingThresholdInr ?? 999;
  const remaining = Math.max(0, freeThreshold - cartSubtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="w-full max-w-md bg-[#FAF8F4] h-full flex flex-col shadow-2xl border-l border-[#17221B]/10">
        <div className="px-6 py-4 border-b border-[#17221B]/10 flex items-center justify-between bg-white">
          <h2 className="font-display text-2xl font-semibold text-[#142E21]">Your Apothecary Bag</h2>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart drawer"
            className="p-2 rounded-lg hover:bg-[#F1EDE4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 bg-[#F1EDE4] text-xs text-[#142E21] border-b border-[#17221B]/10">
          {remaining === 0
            ? 'You unlocked complimentary pan-India shipping.'
            : `Add ${formatInr(remaining)} more for complimentary pan-India shipping.`}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {cart.length === 0 ? (
            <div className="text-center py-16 space-y-4">
              <ShoppingBag className="w-10 h-10 mx-auto text-[#17221B]/30" />
              <p className="text-sm text-[#17221B]/65">Your bag is currently empty.</p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
              >
                Explore Formulations
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.variantId}
                className="flex gap-4 bg-white p-3.5 rounded-xl border border-[#17221B]/10"
              >
                <BotanicalImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-20 h-20 rounded-lg object-cover shrink-0 bg-[#F1EDE4]"
                />
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate(`/product/${item.slug}`);
                    }}
                    className="font-display text-base font-semibold text-[#17221B] text-left truncate block w-full hover:text-[#244D38] cursor-pointer"
                  >
                    {item.name}
                  </button>
                  <div className="text-xs text-[#17221B]/60">{item.variantLabel}</div>
                  <div className="font-mono text-sm font-semibold text-[#142E21] mt-1 tabular-nums">
                    {formatInr(item.priceInr * item.quantity)}
                  </div>

                  <div className="flex items-center justify-between mt-2.5">
                    <div className="inline-flex items-center border border-[#17221B]/15 rounded-lg bg-[#FAF8F4]">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="p-1.5 hover:bg-[#F1EDE4] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.variantId, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="p-1.5 hover:bg-[#F1EDE4] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.variantId)}
                      aria-label="Remove item"
                      className="text-[#17221B]/50 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 bg-white border-t border-[#17221B]/10 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#17221B]/70">Taxable Subtotal</span>
              <span className="font-mono font-semibold text-base text-[#142E21] tabular-nums">
                {formatInr(cartSubtotal)}
              </span>
            </div>
            <p className="text-xs text-[#17221B]/55">
              GST and shipping calculated at checkout based on delivery state.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/cart');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#142E21] text-[#142E21] text-xs font-semibold hover:bg-[#F1EDE4] cursor-pointer"
              >
                View Cart
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/checkout');
                }}
                className="px-4 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Checkout
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Footer() {
  const { navigate, settings, notify } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      notify(res.message);
      setEmail('');
    } catch (err: any) {
      notify(err.message || 'Could not subscribe.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-[#0E2218] text-[#FAF8F4] border-t border-[#B88E3B]/20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-4">
          <div className="font-display text-2xl font-bold tracking-tight text-[#FAF8F4]">
            Dakshayurveda
          </div>
          <p className="text-sm text-[#FAF8F4]/70 leading-relaxed">
            Small-batch classical Ayurvedic formulations crafted in Haridwar with traceable Indian
            botanicals and AYUSH GMP quality standards.
          </p>
          <div className="text-xs text-[#FAF8F4]/60 space-y-1 font-mono">
            <div>GSTIN: {settings.website.gstin || '05AABCD4829K1Z4'}</div>
            <div>AYUSH Lic: {settings.website.ayushLicense || 'UK.AY-412/2021'}</div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC78E] mb-4">
            Apothecary
          </h3>
          <ul className="space-y-2.5 text-sm text-[#FAF8F4]/75">
            {[
              ['All Formulations', '/shop'],
              ['Categories', '/categories'],
              ['Ayurvedic Journal', '/blog'],
              ['About Our Craft', '/about'],
              ['Contact Care Desk', '/contact']
            ].map(([label, path]) => (
              <li key={path}>
                <button
                  type="button"
                  onClick={() => navigate(path)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC78E] mb-4">
            Customer Care & Policies
          </h3>
          <ul className="space-y-2.5 text-sm text-[#FAF8F4]/75">
            {[
              ['Track Your Order', '/track-order'],
              ['FAQs', '/faq'],
              ['Shipping Policy', '/shipping-policy'],
              ['Refund & Return Policy', '/refund-policy'],
              ['Privacy Policy', '/privacy-policy'],
              ['Terms & Conditions', '/terms'],
              ['Store Admin Portal', '/admin']
            ].map(([label, path]) => (
              <li key={path}>
                <button
                  type="button"
                  onClick={() => navigate(path)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC78E]">
            Seasonal Wellness Letters
          </h3>
          <p className="text-sm text-[#FAF8F4]/70">
            Receive Ritucharya notes, formulation launches, and practitioner guidance.
          </p>
          <form onSubmit={handleSubscribe} className="flex gap-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email address"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#142E21] border border-[#FAF8F4]/15 text-sm text-[#FAF8F4] placeholder:text-[#FAF8F4]/45 focus:outline-none focus:border-[#B88E3B]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#B88E3B] text-[#0E2218] text-xs font-semibold hover:bg-[#DFC78E] transition-colors shrink-0 cursor-pointer"
            >
              Join
            </button>
          </form>
          <p className="text-xs text-[#FAF8F4]/55">
            Care Desk: {settings.website.supportPhone || '+91 98114 72630'}
          </p>
        </div>
      </div>

      <div className="border-t border-[#FAF8F4]/10 py-5 px-4 sm:px-6 text-xs text-[#FAF8F4]/55">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-3">
          <p>© {new Date().getFullYear()} Dakshayurveda Wellness Pvt. Ltd. All rights reserved.</p>
          <p>Pan-India Delivery · UPI, Cards, NetBanking & Cash on Delivery</p>
        </div>
      </div>
    </footer>
  );
}

export function WhatsAppWidget() {
  const { settings, route } = useStore();
  if (route.startsWith('/admin')) return null;
  const waNumber = settings.website.whatsappNumber || '919811472630';
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    'Namaste Dakshayurveda, I would like guidance on your Ayurvedic formulations.'
  )}`;

  return (
    <a
      href={waHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Dakshayurveda on WhatsApp"
      className="no-print fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#142E21] text-[#FAF8F4] border border-[#B88E3B]/40 shadow-lg hover:bg-[#244D38] transition-colors text-xs font-semibold"
    >
      <MessageCircle className="w-4 h-4 text-[#DFC78E]" />
      <span className="hidden sm:inline">WhatsApp Support</span>
    </a>
  );
}

export function ToastStack() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 left-5 z-50 space-y-2 max-w-sm no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-lg border text-xs font-medium ${
            t.type === 'error'
              ? 'bg-red-950 text-red-50 border-red-700'
              : 'bg-[#142E21] text-[#FAF8F4] border-[#B88E3B]/40'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-300" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#DFC78E]" />
          )}
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
