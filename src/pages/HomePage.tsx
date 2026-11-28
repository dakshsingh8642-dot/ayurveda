import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Leaf, Truck, FileText, Star, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BotanicalImage, ProductCard } from '../components/SharedUI.tsx';
import { apiFetch, formatDate } from '../lib/format.ts';

export function HomePage() {
  const { categories, products, blogs, testimonials, navigate, notify } = useStore();
  const [activeTab, setActiveTab] = useState<'featured' | 'bestsellers' | 'new'>('featured');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNewsletter, setSubmittingNewsletter] = useState(false);

  const featuredProducts = products.filter((p) => p.is_featured === 1);
  const bestsellerProducts = products.filter((p) => p.is_bestseller === 1);
  const newProducts = products.filter((p) => p.is_new_arrival === 1);

  const displayedProducts =
    activeTab === 'featured'
      ? (featuredProducts.length ? featuredProducts : products).slice(0, 6)
      : activeTab === 'bestsellers'
      ? (bestsellerProducts.length ? bestsellerProducts : products).slice(0, 6)
      : (newProducts.length ? newProducts : products).slice(0, 6);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmittingNewsletter(true);
    try {
      const res = await apiFetch('/api/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail })
      });
      notify(res.message);
      setNewsletterEmail('');
    } catch (err: any) {
      notify(err.message || 'Subscription failed.', 'error');
    } finally {
      setSubmittingNewsletter(false);
    }
  };

  return (
    <div className="bg-[#FAF8F4]">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-6 lg:pr-6 space-y-6">
            <div className="text-xs font-medium tracking-wider uppercase text-[#244D38]">
              Haridwar Classical Apothecary · AYUSH GMP Certified
            </div>
            <h1
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#142E21] leading-[1.08] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Classical Ayurveda, Crafted for Modern Indian Rituals
            </h1>
            <p className="text-base sm:text-lg text-[#17221B]/75 max-w-xl leading-relaxed">
              Traceable single-origin botanicals slow-prepared in copper and iron vessels—bringing
              authentic Rasayana, Keshya, and Saundarya formulations directly from Uttarakhand to your home.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] transition-colors cursor-pointer"
              >
                Explore Formulations
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/categories')}
                className="px-6 py-3.5 rounded-lg border border-[#142E21]/25 text-[#142E21] text-sm font-semibold hover:bg-[#F1EDE4] transition-colors cursor-pointer"
              >
                Browse by Dosha & Care
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#17221B]/10 bg-[#F1EDE4] min-h-[340px] lg:min-h-[480px]">
            <BotanicalImage
              src="/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg"
              alt="Dakshayurveda classical apothecary bottles, brass mortar, and fresh botanicals"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-[#0E2218]/85 via-[#0E2218]/40 to-transparent text-[#FAF8F4]">
              <div className="text-xs text-[#DFC78E] font-medium">Signature Collection</div>
              <div className="font-display text-2xl font-semibold mt-0.5">
                Small-Batch Taila Paka & Rasayana Formulations
              </div>
            </div>
          </div>
        </div>

        {/* 4-column Trust Strip below Hero */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#17221B]/10 py-6">
          {[
            {
              icon: ShieldCheck,
              title: 'AYUSH GMP & Batch Tested',
              desc: 'Screened for heavy metals, pesticides, and microbial purity.'
            },
            {
              icon: Leaf,
              title: '100% Traceable Botanicals',
              desc: 'Pampore saffron, Nagori ashwagandha, and wild forest amla.'
            },
            {
              icon: FileText,
              title: 'GST Tax Invoice Included',
              desc: 'Compliant CGST/SGST & IGST invoicing on every order.'
            },
            {
              icon: Truck,
              title: 'Pan-India Dispatch',
              desc: 'Complimentary shipping above ₹999 via Delhivery & BlueDart.'
            }
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3 px-2">
              <item.icon className="w-5 h-5 text-[#244D38] shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <div className="text-sm font-semibold text-[#142E21]">{item.title}</div>
                <p className="text-xs text-[#17221B]/65 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ayurvedic Collections / Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
              Curated Categories
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#142E21] mt-1">
              Ayurvedic Care Collections
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#142E21] hover:text-[#244D38] cursor-pointer"
          >
            View All Categories
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/categories/${cat.slug}`)}
              className="group text-left bg-white border border-[#17221B]/10 rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#F1EDE4] overflow-hidden">
                <BotanicalImage
                  src={cat.image_url}
                  alt={cat.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <h3 className="font-display text-lg font-semibold text-[#142E21]">{cat.name}</h3>
                <p className="text-xs text-[#17221B]/65 mt-1 line-clamp-2 leading-relaxed">
                  {cat.description}
                </p>
                <div className="mt-auto pt-3 text-xs font-medium text-[#244D38] tabular-nums">
                  {cat.product_count ?? 0} formulations →
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured / Best Sellers / New Arrivals Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
              Apothecary Showcase
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#142E21] mt-1">
              Formulations Trusted Across India
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F1EDE4] rounded-lg border border-[#17221B]/10 self-start">
            {[
              { id: 'featured', label: 'Featured' },
              { id: 'bestsellers', label: 'Best Sellers' },
              { id: 'new', label: 'New Arrivals' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#142E21] text-[#FAF8F4]'
                    : 'text-[#17221B]/75 hover:text-[#142E21]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#142E21] text-[#142E21] text-sm font-semibold hover:bg-[#142E21] hover:text-[#FAF8F4] transition-colors cursor-pointer"
          >
            View Complete Catalog ({products.length} Formulations)
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* About, Quality & Manufacturing Story */}
      <section className="bg-[#142E21] text-[#FAF8F4] py-16 my-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#FAF8F4]/15 min-h-[320px] relative">
            <BotanicalImage
              src="/src/assets/images/story_ayurvedic_craft_1795844638769.jpg"
              alt="Dakshayurveda copper distillation and traditional mortar preparation"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium uppercase tracking-wider text-[#DFC78E]">
              Why Choose Dakshayurveda
            </div>
            <h2
              className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF8F4] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Rooted in Haridwar, Validated by Modern Quality Standards
            </h2>
            <p className="text-sm sm:text-base text-[#FAF8F4]/80 leading-relaxed">
              Every Dakshayurveda batch is prepared under the supervision of qualified BAMS Vaidyas.
              We follow classical Shodhana purification and slow Taila Paka simmering rather than
              solvent extraction, preserving volatile botanical aromatics and potency.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#FAF8F4]/15">
              {[
                ['01. Classical Texts', 'Formulated strictly per Ashtanga Hridaya & Charaka Samhita ratios.'],
                ['02. Copper & Iron Vessels', 'Zero aluminium processing; traditional vessels preserve bio-actives.'],
                ['03. Heavy-Metal Tested', 'Independent NABL lab verification per production lot.'],
                ['04. Fresh Harvest Lots', 'Direct farm sourcing from Nagaur, Pampore, and Pratapgarh.']
              ].map(([title, desc]) => (
                <div key={title} className="space-y-1">
                  <div className="text-sm font-semibold text-[#DFC78E]">{title}</div>
                  <p className="text-xs text-[#FAF8F4]/70 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>

            <div>
              <button
                type="button"
                onClick={() => navigate('/about')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#B88E3B] text-[#0E2218] text-xs font-semibold hover:bg-[#DFC78E] transition-colors cursor-pointer"
              >
                Read Our Manufacturing Standards
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Testimonials */}
      {testimonials.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="mb-8">
            <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
              Verified Customer Voices
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#142E21] mt-1">
              Real Experiences Across India
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {testimonials.slice(0, 4).map((t) => (
              <div
                key={t.id}
                className="bg-white p-6 rounded-xl border border-[#17221B]/10 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-[#B88E3B]">
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-[#B88E3B]" />
                    ))}
                  </div>
                  <div className="font-semibold text-sm text-[#142E21]">{t.title}</div>
                  <p className="text-xs text-[#17221B]/75 leading-relaxed">“{t.comment}”</p>
                </div>
                <div className="pt-3 border-t border-[#17221B]/8 text-xs text-[#17221B]/65">
                  <div className="font-semibold text-[#17221B]">{t.author_name}</div>
                  {t.product_name && (
                    <button
                      type="button"
                      onClick={() => t.product_slug && navigate(`/product/${t.product_slug}`)}
                      className="text-[#244D38] hover:underline text-left mt-0.5 cursor-pointer"
                    >
                      Verified buyer · {t.product_name}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Educational Ayurvedic Journal */}
      {blogs.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
                Ayurvedic Journal
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#142E21] mt-1">
                Notes from Our Vaidyas
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/blog')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#142E21] hover:text-[#244D38] cursor-pointer"
            >
              Read All Articles
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {blogs.slice(0, 3).map((post) => (
              <article
                key={post.id}
                className="bg-white border border-[#17221B]/10 rounded-xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/blog/${post.slug}`)}
                  className="aspect-[4/3] bg-[#F1EDE4] overflow-hidden cursor-pointer"
                >
                  <BotanicalImage
                    src={post.image_url}
                    alt={post.title}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col space-y-2">
                  <div className="text-xs text-[#17221B]/60">
                    {post.category} · {post.read_time_min} min read · {formatDate(post.published_at)}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/blog/${post.slug}`)}
                    className="font-display text-xl font-semibold text-[#142E21] text-left hover:text-[#244D38] leading-snug cursor-pointer"
                  >
                    {post.title}
                  </button>
                  <p className="text-xs text-[#17221B]/70 line-clamp-3 leading-relaxed">
                    {post.excerpt}
                  </p>
                  <div className="pt-2 mt-auto text-xs font-semibold text-[#244D38]">
                    By {post.author_name}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter Band */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 pt-6">
        <div className="bg-[#F1EDE4] border border-[#17221B]/10 rounded-2xl p-8 md:p-12 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="max-w-xl space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#244D38]">
              <Sparkles className="w-3.5 h-3.5" />
              Seasonal Ritucharya Dispatch
            </div>
            <h2 className="font-display text-3xl font-semibold text-[#142E21]">
              Join the Dakshayurveda Wellness Letter
            </h2>
            <p className="text-sm text-[#17221B]/70">
              Receive seasonal Ayurvedic dietary charts, dosage guides, and early access to fresh
              harvest batches.
            </p>
          </div>
          <form onSubmit={handleNewsletter} className="w-full lg:w-auto flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="sm:w-72 px-4 py-3 rounded-lg bg-white border border-[#17221B]/15 text-sm text-[#17221B] focus:outline-none focus:border-[#142E21]"
            />
            <button
              type="submit"
              disabled={submittingNewsletter}
              className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submittingNewsletter ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
