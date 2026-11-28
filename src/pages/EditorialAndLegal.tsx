import React, { useState, useEffect } from 'react';
import { ChevronDown, Mail, Phone, MapPin, ArrowLeft, ShieldCheck, Award, Leaf } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BotanicalImage } from '../components/SharedUI.tsx';
import { apiFetch, formatDate } from '../lib/format.ts';
import type { BlogPost } from '../types.ts';

export function AboutPage() {
  const { navigate } = useStore();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
            Our Heritage · Haridwar, Uttarakhand
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#142E21] leading-tight">
            Preserving Authentic Classical Ayurveda Without Compromise
          </h1>
          <p className="text-base text-[#17221B]/75 leading-relaxed">
            Founded in Haridwar along the foothills of the Shivalik range, Dakshayurveda bridges
            traditional Vaidya pharmacy discipline with modern analytical verification. Every oil,
            churna, and lehyam is prepared in small batches using raw botanicals sourced directly
            from Indian farming cooperatives.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
          >
            Explore Our Formulations
          </button>
        </div>

        <div className="lg:col-span-6 aspect-[4/3] rounded-2xl overflow-hidden border border-[#17221B]/10 bg-[#F1EDE4]">
          <BotanicalImage
            src="/src/assets/images/story_ayurvedic_craft_1795844638769.jpg"
            alt="Dakshayurveda traditional distillation and mortar preparation"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[#17221B]/10 pt-10">
        {[
          {
            icon: ShieldCheck,
            title: 'AYUSH GMP & NABL Testing',
            body: 'Each batch undergoes ICP-MS heavy-metal screening, aflatoxin verification, and microbial limits testing before bottling.'
          },
          {
            icon: Award,
            title: 'Classical Grantha Ratios',
            body: 'Zero shortcut extracts or synthetic fragrances. Our Taila Paka Vidhi oils simmer for 72 hours over controlled heat.'
          },
          {
            icon: Leaf,
            title: 'Direct Indian Farm Sourcing',
            body: 'Nagori Ashwagandha from Madhya Pradesh, Mongra Saffron from Pampore, and wild Amla from Pratapgarh.'
          }
        ].map((card) => (
          <div key={card.title} className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-2.5">
            <card.icon className="w-6 h-6 text-[#244D38]" strokeWidth={1.75} />
            <h2 className="font-display text-2xl font-semibold text-[#142E21]">{card.title}</h2>
            <p className="text-sm text-[#17221B]/70 leading-relaxed">{card.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { settings, notify } = useStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(form)
      });
      notify(res.message);
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err: any) {
      notify(err.message || 'Could not send message.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="max-w-2xl mb-10">
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
          Customer Care & Vaidya Desk
        </div>
        <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">Contact Us</h1>
        <p className="text-sm text-[#17221B]/70 mt-2">
          Reach our Haridwar formulation care team for order assistance, dosage questions, or wholesale
          Ayurvedic clinic partnerships.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5 bg-white border border-[#17221B]/10 rounded-2xl p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#244D38] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#142E21]">Apothecary & Dispatch Facility</div>
              <p className="text-xs text-[#17221B]/70 mt-1">{settings.website.address}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="w-5 h-5 text-[#244D38] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#142E21]">Care Desk Phone</div>
              <p className="text-xs font-mono text-[#17221B]/70 mt-1">
                {settings.website.supportPhone || '+91 98114 72630'} (Mon–Sat, 9:30 AM – 6:30 PM IST)
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="w-5 h-5 text-[#244D38] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#142E21]">Email Support</div>
              <p className="text-xs font-mono text-[#17221B]/70 mt-1">
                {settings.website.supportEmail || 'care@dakshayurveda.in'}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#17221B]/10 rounded-2xl p-6 sm:p-8 space-y-4"
        >
          <h2 className="font-display text-2xl font-semibold text-[#142E21]">Send a Message</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Full Name *"
              className="px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email Address *"
              className="px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone Number (Optional)"
              className="px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm font-mono"
            />
            <input
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Subject *"
              className="px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
            />
          </div>
          <textarea
            required
            rows={5}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="How can our care desk assist you?"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/15 text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 rounded-lg bg-[#142E21] text-[#FAF8F4] text-sm font-semibold hover:bg-[#244D38] cursor-pointer"
          >
            {submitting ? 'Sending...' : 'Send Inquiry'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function BlogPage() {
  const { blogs, navigate } = useStore();
  const [posts, setPosts] = useState<BlogPost[]>(blogs);

  useEffect(() => {
    apiFetch<{ posts: BlogPost[] }>('/api/blog')
      .then((res) => setPosts(res.posts || []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="max-w-2xl mb-10">
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
          Ayurvedic Education
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#142E21] mt-1">
          The Dakshayurveda Journal
        </h1>
        <p className="text-sm text-[#17221B]/70 mt-2">
          Research notes on Dinacharya, Taila Paka Vidhi, seasonal Ritucharya, and classical herbology.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {posts.map((post) => (
          <article
            key={post.id}
            className="bg-white border border-[#17221B]/10 rounded-xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
          >
            <button
              type="button"
              onClick={() => navigate(`/blog/${post.slug}`)}
              className="aspect-[16/9] bg-[#F1EDE4] overflow-hidden cursor-pointer"
            >
              <BotanicalImage src={post.image_url} alt={post.title} className="w-full h-full object-cover" />
            </button>
            <div className="p-6 flex-1 flex flex-col space-y-2.5">
              <div className="text-xs text-[#17221B]/60">
                {post.category} · {post.read_time_min} min read · {formatDate(post.published_at)}
              </div>
              <button
                type="button"
                onClick={() => navigate(`/blog/${post.slug}`)}
                className="font-display text-2xl font-semibold text-[#142E21] text-left hover:text-[#244D38] cursor-pointer"
              >
                {post.title}
              </button>
              <p className="text-sm text-[#17221B]/75 leading-relaxed">{post.excerpt}</p>
              <div className="pt-3 mt-auto text-xs font-semibold text-[#244D38]">
                Written by {post.author_name}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function BlogDetailPage({ slug }: { slug: string }) {
  const { navigate } = useStore();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ post: BlogPost }>(`/api/blog/${slug}`)
      .then((res) => setPost(res.post))
      .catch(() => setPost(null))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!post) return;
    document.title = post.meta_title || `${post.title} | Dakshayurveda`;
  }, [post]);

  if (loading) return <div className="max-w-3xl mx-auto px-4 py-16 text-sm">Loading article...</div>;
  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#142E21]">Article Not Found</h1>
        <button
          type="button"
          onClick={() => navigate('/blog')}
          className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
        >
          Back to Journal
        </button>
      </div>
    );
  }

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <button
        type="button"
        onClick={() => navigate('/blog')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17221B]/70 hover:text-[#142E21] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Journal
      </button>

      <div className="space-y-3">
        <div className="text-xs text-[#244D38] font-medium">
          {post.category} · {post.read_time_min} min read · {formatDate(post.published_at)}
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#142E21] leading-tight">
          {post.title}
        </h1>
        <div className="text-xs text-[#17221B]/65">By {post.author_name}</div>
      </div>

      <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-[#17221B]/10 bg-[#F1EDE4]">
        <BotanicalImage src={post.image_url} alt={post.title} className="w-full h-full object-cover" />
      </div>

      <div className="space-y-4 text-base text-[#17221B]/85 leading-relaxed whitespace-pre-line">
        {post.content}
      </div>
    </article>
  );
}

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqs = [
    [
      'Are Dakshayurveda formulations AYUSH GMP certified?',
      'Yes. All formulations are manufactured at our Haridwar facility under Uttarakhand AYUSH GMP license UK.AY-412/2021 and undergo NABL-accredited testing for heavy metals and microbial safety.'
    ],
    [
      'How are GST and shipping fees calculated for Indian orders?',
      'Orders above ₹999 qualify for complimentary pan-India shipping. Below ₹999, standard shipping is ₹79. Intra-state orders within Uttarakhand split GST into CGST + SGST; all other Indian states are billed IGST with HSN codes on your downloadable invoice.'
    ],
    [
      'Which payment methods and Cash on Delivery (COD) options are supported?',
      'We support Razorpay UPI (GPay, PhonePe, Paytm), Indian Credit/Debit Cards, NetBanking, Wallets, and Cash on Delivery (COD up to ₹15,000 with a ₹49 handling fee).'
    ],
    [
      'How long does pan-India delivery take?',
      'Orders dispatch within 24 business hours via Delhivery, BlueDart, or Shiprocket. Metro deliveries arrive in 2–4 business days; Tier-2/3 cities and Northeast PIN codes take 4–6 business days.'
    ],
    [
      'Can I take Ashwagandha and Chyawanprash together?',
      'Yes. Traditionally, Chyawanprash is taken in the morning before breakfast, while Nagori Ashwagandha Churna is taken at night with warm milk or water.'
    ]
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">Help Center</div>
        <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">
          Frequently Asked Questions
        </h1>
      </div>

      <div className="space-y-3">
        {faqs.map(([q, a], idx) => (
          <div key={q} className="bg-white border border-[#17221B]/10 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left font-semibold text-sm text-[#142E21] cursor-pointer"
            >
              <span>{q}</span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform ${openIdx === idx ? 'rotate-180' : ''}`}
              />
            </button>
            {openIdx === idx && (
              <div className="px-6 pb-5 text-sm text-[#17221B]/75 leading-relaxed border-t border-[#17221B]/8 pt-3">
                {a}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LegalPage({
  type
}: {
  type: 'privacy' | 'terms' | 'refund' | 'shipping';
}) {
  const content: Record<typeof type, { title: string; updated: string; sections: [string, string][] }> = {
    privacy: {
      title: 'Privacy Policy',
      updated: 'November 2026',
      sections: [
        [
          'Data Collection & Purpose',
          'Dakshayurveda collects only the personal information required to process Indian orders, issue GST invoices, coordinate courier delivery, and maintain your wellness account.'
        ],
        [
          'Payment Security',
          'Card, UPI, and NetBanking credentials are processed via PCI-DSS compliant Razorpay gateways. Dakshayurveda never stores raw card numbers or UPI PINs on its servers.'
        ],
        [
          'Grievance Officer',
          'For data access or deletion requests under India DPDP guidelines, write to care@dakshayurveda.in.'
        ]
      ]
    },
    terms: {
      title: 'Terms and Conditions',
      updated: 'November 2026',
      sections: [
        [
          'Ayurvedic Wellness Disclaimer',
          'Dakshayurveda formulations are classical Ayurvedic preparations and botanical supplements intended to support holistic wellness. Consult a qualified physician if pregnant, nursing, or under clinical medication.'
        ],
        [
          'Pricing & Indian Taxation',
          'All prices are listed in Indian Rupees (INR ₹). Applicable GST (12% or 18% based on HSN classification) is itemized during checkout and on your tax invoice.'
        ],
        [
          'Jurisdiction',
          'All transactions are governed by the laws of India with jurisdiction in Haridwar, Uttarakhand.'
        ]
      ]
    },
    refund: {
      title: 'Refund and Return Policy',
      updated: 'November 2026',
      sections: [
        [
          'Damaged or Incorrect Shipments',
          'If your parcel arrives damaged, leaking, or missing an item, notify care@dakshayurveda.in within 48 hours of delivery with order number and unboxing photos for a zero-cost replacement or full refund.'
        ],
        [
          'Opened Consumables',
          'Due to hygiene and safety standards for Ayurvedic consumables and oils, opened or unsealed jars cannot be returned unless defective.'
        ],
        [
          'Refund Timelines',
          'Prepaid Razorpay refunds credit back to the original UPI/card source within 5–7 business days. COD refunds are processed via NEFT/UPI bank transfer.'
        ]
      ]
    },
    shipping: {
      title: 'Shipping Policy',
      updated: 'November 2026',
      sections: [
        [
          'Pan-India Coverage',
          'We ship across 19,000+ serviceable Indian PIN codes through Delhivery, BlueDart, Shiprocket, and India Post Speed Post.'
        ],
        [
          'Shipping Charges',
          'Orders of ₹999 or above (post discount) ship free. Orders below ₹999 incur a flat ₹79 shipping fee. Cash on Delivery carries a ₹49 handling fee.'
        ],
        [
          'Dispatch Window',
          'Confirmed orders placed before 2:00 PM IST dispatch the same business day from our Haridwar warehouse.'
        ]
      ]
    }
  };

  const doc = content[type];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="border-b border-[#17221B]/10 pb-5">
        <div className="text-xs text-[#244D38] font-medium">Last Updated · {doc.updated}</div>
        <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">{doc.title}</h1>
      </div>

      <div className="space-y-6">
        {doc.sections.map(([heading, body]) => (
          <section key={heading} className="bg-white border border-[#17221B]/10 rounded-xl p-6 space-y-2">
            <h2 className="font-display text-2xl font-semibold text-[#142E21]">{heading}</h2>
            <p className="text-sm text-[#17221B]/75 leading-relaxed">{body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
