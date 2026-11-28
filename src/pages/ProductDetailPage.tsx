import React, { useState, useEffect } from 'react';
import {
  Heart,
  Minus,
  Plus,
  Star,
  Truck,
  ShieldCheck,
  Check,
  ArrowLeft
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BotanicalImage, ProductCard } from '../components/SharedUI.tsx';
import { apiFetch, formatDate, formatInr } from '../lib/format.ts';
import type { Product, ProductVariant, Review } from '../types.ts';

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    products,
    addToCart,
    wishlistIds,
    toggleWishlist,
    recentlyViewedSlugs,
    markProductViewed,
    user,
    token,
    notify,
    navigate
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'benefits' | 'ingredients' | 'dosage'>('benefits');
  const [pincode, setPincode] = useState('');
  const [pincodeMessage, setPincodeMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setActiveImage(0);
    setQty(1);
    apiFetch<{ product: Product; reviews: Review[]; related: Product[] }>(`/api/products/${slug}`)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setReviews(res.reviews || []);
        setRelated(res.related || []);
        setSelectedVariant(res.product.variants[0] || null);
        markProductViewed(slug);
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, markProductViewed]);

  // Dynamic Schema.org Product JSON-LD & Page Title
  useEffect(() => {
    if (!product) return;
    document.title = product.meta_title || `${product.name} | Dakshayurveda`;
    const scriptId = 'daksh-product-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.subtitle || product.description,
      sku: selectedVariant?.sku || product.variants[0]?.sku,
      brand: { '@type': 'Brand', name: 'Dakshayurveda' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: selectedVariant?.price_inr ?? product.base_price_inr,
        availability:
          (selectedVariant?.stock_qty ?? 0) > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock'
      }
    });
    return () => {
      script?.remove();
    };
  }, [product, selectedVariant]);

  const checkPincode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9]\d{5}$/.test(pincode.trim())) {
      setPincodeMessage('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    const zone = pincode.startsWith('24')
      ? 'Estimated 1–2 business days delivery from Haridwar facility.'
      : 'Estimated 3–5 business days via Delhivery / BlueDart. COD available.';
    setPincodeMessage(zone);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !token) return;
    setSubmittingReview(true);
    try {
      const res = await apiFetch<{ review: Review }>(
        `/api/products/${product.id}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({ rating: revRating, title: revTitle, comment: revComment })
        },
        token
      );
      setReviews((prev) => [res.review, ...prev]);
      setRevTitle('');
      setRevComment('');
      notify('Thank you for reviewing this formulation.');
    } catch (err: any) {
      notify(err.message || 'Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 aspect-[4/3] rounded-2xl bg-[#F1EDE4] animate-pulse" />
          <div className="lg:col-span-6 h-96 rounded-2xl bg-[#F1EDE4] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#142E21]">Formulation Not Found</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const activeVariant = selectedVariant || product.variants[0];
  const isWishlisted = wishlistIds.includes(product.id);
  const inStock = activeVariant && activeVariant.stock_qty > 0;
  const recentlyViewedProducts = recentlyViewedSlugs
    .filter((s) => s !== product.slug)
    .map((s) => products.find((p) => p.slug === s))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12">
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17221B]/70 hover:text-[#142E21] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Formulations
      </button>

      {/* Main Split: Sticky Gallery Left, Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F1EDE4] border border-[#17221B]/10">
            <BotanicalImage
              src={product.images[activeImage]?.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`w-24 aspect-[4/3] rounded-lg overflow-hidden border transition-all cursor-pointer ${
                    activeImage === idx ? 'border-[#142E21] ring-2 ring-[#142E21]/20' : 'border-[#17221B]/10 opacity-75'
                  }`}
                >
                  <BotanicalImage src={img.image_url} alt={img.alt_text} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#17221B]/10 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs text-[#244D38] font-medium">
              {product.category_name} · {product.dosha_suitability} · HSN {product.hsn_code}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#142E21] leading-tight">
              {product.name}
            </h1>
            <p className="text-sm text-[#17221B]/70 leading-relaxed">{product.subtitle}</p>

            {product.review_count > 0 && (
              <div className="flex items-center gap-2 text-xs text-[#17221B]/75 pt-1 tabular-nums">
                <Star className="w-4 h-4 fill-[#B88E3B] text-[#B88E3B]" />
                <span className="font-semibold">{product.avg_rating.toFixed(1)}</span>
                <span>({product.review_count} verified reviews)</span>
              </div>
            )}
          </div>

          <div className="border-y border-[#17221B]/10 py-4 flex items-baseline justify-between gap-4">
            <div className="tabular-nums">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-bold text-[#142E21]">
                  {formatInr(activeVariant?.price_inr ?? product.base_price_inr)}
                </span>
                {activeVariant && activeVariant.mrp_inr > activeVariant.price_inr && (
                  <span className="font-mono text-sm text-[#17221B]/45 line-through">
                    MRP {formatInr(activeVariant.mrp_inr)}
                  </span>
                )}
              </div>
              <div className="text-xs text-[#17221B]/60 mt-0.5">
                +{product.gst_rate}% GST calculated at checkout · SKU: {activeVariant?.sku}
              </div>
            </div>
            <div className="text-xs font-semibold">
              {inStock ? (
                <span className="text-[#244D38]">
                  In Stock ({activeVariant.stock_qty} units)
                </span>
              ) : (
                <span className="text-red-700">Currently Out of Stock</span>
              )}
            </div>
          </div>

          {/* Variants */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#17221B]">Select Pack Size</div>
            <div className="flex flex-wrap gap-2.5">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariant(v)}
                  className={`px-4 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    activeVariant?.id === v.id
                      ? 'bg-[#142E21] text-[#FAF8F4] border-[#142E21]'
                      : 'bg-[#FAF8F4] text-[#17221B] border-[#17221B]/15 hover:border-[#142E21]'
                  }`}
                >
                  {v.label} · {formatInr(v.price_inr)}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity & Primary CTA */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-[#17221B]/15 rounded-lg bg-[#FAF8F4]">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-3 hover:bg-[#F1EDE4] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-mono tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(activeVariant?.stock_qty || 10, q + 1))}
                aria-label="Increase quantity"
                className="p-3 hover:bg-[#F1EDE4] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!inStock}
              onClick={() => addToCart(product, activeVariant, qty)}
              className="flex-1 px-6 py-3.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] disabled:opacity-45 cursor-pointer"
            >
              {inStock ? 'Add to Cart' : 'Out of Stock'}
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label="Toggle wishlist"
              className="p-3.5 rounded-lg border border-[#17221B]/15 hover:bg-[#FAF8F4] cursor-pointer"
            >
              <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-[#B88E3B] text-[#B88E3B]' : ''}`} />
            </button>
          </div>

          {/* Pincode Delivery Check */}
          <div className="pt-2 border-t border-[#17221B]/10 space-y-2">
            <div className="text-xs font-semibold text-[#17221B] flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-[#244D38]" />
              Check India Delivery & COD Availability
            </div>
            <form onSubmit={checkPincode} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit PIN code (e.g. 400001)"
                className="flex-1 px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-xs font-mono focus:outline-none focus:border-[#142E21]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg border border-[#142E21] text-xs font-semibold text-[#142E21] hover:bg-[#F1EDE4] cursor-pointer"
              >
                Check
              </button>
            </form>
            {pincodeMessage && <p className="text-xs text-[#244D38]">{pincodeMessage}</p>}
          </div>

          <p className="text-sm text-[#17221B]/80 leading-relaxed pt-2">{product.description}</p>

          {/* Formulation Tabs */}
          <div className="pt-2 border-t border-[#17221B]/10">
            <div className="flex gap-2 border-b border-[#17221B]/10 pb-2 mb-4">
              {[
                ['benefits', 'Key Benefits'],
                ['ingredients', 'Ingredients'],
                ['dosage', 'Dosage & Use']
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id as any)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    activeTab === id ? 'bg-[#142E21] text-[#FAF8F4]' : 'text-[#17221B]/70 hover:bg-[#F1EDE4]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'benefits' && (
              <ul className="space-y-2 text-sm text-[#17221B]/80">
                {product.benefits.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#244D38] shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
            {activeTab === 'ingredients' && (
              <p className="text-sm text-[#17221B]/80 leading-relaxed">{product.ingredients}</p>
            )}
            {activeTab === 'dosage' && (
              <div className="space-y-2 text-sm text-[#17221B]/80 leading-relaxed">
                <p>{product.dosage}</p>
                <p className="text-xs text-[#17221B]/60 flex items-center gap-1.5 pt-2">
                  <ShieldCheck className="w-4 h-4 text-[#244D38]" />
                  Store in a cool, dry place away from direct sunlight.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Customer Reviews */}
      <section className="mt-16 pt-12 border-t border-[#17221B]/10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-3xl font-semibold text-[#142E21]">Customer Reviews</h2>
          <p className="text-sm text-[#17221B]/70">
            Share your experience with {product.name}. Verified buyer badges appear automatically for
            customers who ordered this formulation.
          </p>

          {user ? (
            <form
              onSubmit={handleSubmitReview}
              className="bg-white p-5 rounded-xl border border-[#17221B]/10 space-y-3"
            >
              <div className="text-xs font-semibold text-[#142E21]">Write a Review</div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= revRating ? 'fill-[#B88E3B] text-[#B88E3B]' : 'text-[#17221B]/25'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={revTitle}
                onChange={(e) => setRevTitle(e.target.value)}
                placeholder="Review headline"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/12 text-sm"
              />
              <textarea
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="How did this formulation support your routine?"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#17221B]/12 text-sm"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold hover:bg-[#244D38] cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          ) : (
            <div className="bg-[#F1EDE4] p-5 rounded-xl border border-[#17221B]/10 text-xs space-y-2">
              <p className="text-[#17221B]/75">Sign in to publish a review for this formulation.</p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-4 py-2 rounded-lg bg-[#142E21] text-[#FAF8F4] font-semibold cursor-pointer"
              >
                Sign In to Review
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <div className="bg-white p-8 rounded-xl border border-[#17221B]/10 text-sm text-[#17221B]/65">
              No reviews yet. Be the first to share your experience.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white p-5 rounded-xl border border-[#17221B]/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-[#B88E3B] text-[#B88E3B]" />
                    ))}
                  </div>
                  <span className="text-xs text-[#17221B]/55">{formatDate(rev.created_at)}</span>
                </div>
                <div className="font-semibold text-sm text-[#142E21]">{rev.title}</div>
                <p className="text-sm text-[#17221B]/75 leading-relaxed">{rev.comment}</p>
                <div className="text-xs text-[#17221B]/60 pt-1">
                  {rev.author_name}
                  {rev.is_verified_purchase ? ' · Verified Buyer' : ''}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 pt-12 border-t border-[#17221B]/10">
          <h2 className="font-display text-3xl font-semibold text-[#142E21] mb-6">
            Complementary Formulations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed Products */}
      {recentlyViewedProducts.length > 0 && (
        <section className="mt-14 pt-10 border-t border-[#17221B]/10">
          <h2 className="font-display text-2xl font-semibold text-[#142E21] mb-6">
            Recently Viewed
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recentlyViewedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
