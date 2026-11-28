import React, { useState, useEffect, useMemo } from 'react';
import { Search, SlidersHorizontal, Heart } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BotanicalImage, ProductCard } from '../components/SharedUI.tsx';
import { apiFetch } from '../lib/format.ts';
import type { Product } from '../types.ts';

export function ShopPage({ initialCategory = 'all', initialQuery = '' }: { initialCategory?: string; initialQuery?: string }) {
  const { categories, products, navigate } = useStore();
  const [search, setSearch] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedDosha, setSelectedDosha] = useState('all');
  const [maxPrice, setMaxPrice] = useState(2500);
  const [sortBy, setSortBy] = useState('featured');
  const [filtered, setFiltered] = useState<Product[]>(products);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setSearch(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let active = true;
    const loadFiltered = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('q', search.trim());
        if (selectedCategory !== 'all') params.set('category', selectedCategory);
        if (selectedDosha !== 'all') params.set('dosha', selectedDosha);
        if (maxPrice < 2500) params.set('maxPrice', String(maxPrice));
        params.set('sort', sortBy);

        const res = await apiFetch<{ products: Product[] }>(`/api/products?${params.toString()}`);
        if (active) setFiltered(res.products);
      } catch {
        if (active) setFiltered(products);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadFiltered();
    return () => {
      active = false;
    };
  }, [search, selectedCategory, selectedDosha, maxPrice, sortBy, products]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === selectedCategory),
    [categories, selectedCategory]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="border-b border-[#17221B]/10 pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
            Dakshayurveda Apothecary
          </div>
          <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">
            {activeCategoryObj ? activeCategoryObj.name : search ? `Search: "${search}"` : 'All Ayurvedic Formulations'}
          </h1>
          {activeCategoryObj && (
            <p className="text-sm text-[#17221B]/70 mt-1.5 max-w-2xl">{activeCategoryObj.description}</p>
          )}
        </div>
        <div className="text-xs text-[#17221B]/65 tabular-nums">
          Showing {filtered.length} {filtered.length === 1 ? 'formulation' : 'formulations'}
        </div>
      </div>

      {/* Filters & Controls */}
      <div className="bg-white border border-[#17221B]/10 rounded-xl p-4 sm:p-5 mb-8 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#17221B]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search herb, concern, or formulation..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/12 text-sm focus:outline-none focus:border-[#142E21]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by Dosha"
              value={selectedDosha}
              onChange={(e) => setSelectedDosha(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/12 text-sm focus:outline-none focus:border-[#142E21]"
            >
              <option value="all">All Doshas</option>
              <option value="Tridoshic">Tridoshic Balance</option>
              <option value="Vata">Vata Pacifying</option>
              <option value="Pitta">Pitta Pacifying</option>
              <option value="Kapha">Kapha Pacifying</option>
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col gap-1">
            <div className="flex justify-between text-xs text-[#17221B]/70 tabular-nums">
              <span>Max Price</span>
              <span className="font-mono font-semibold">₹{maxPrice}</span>
            </div>
            <input
              type="range"
              min={300}
              max={2500}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="accent-[#142E21]"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#17221B]/12 text-sm focus:outline-none focus:border-[#142E21]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#17221B]/8">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#17221B]/60 mr-2">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Category:
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              navigate('/shop');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#142E21] text-[#FAF8F4]'
                : 'bg-[#FAF8F4] text-[#17221B]/75 hover:bg-[#F1EDE4]'
            }`}
          >
            All Formulations
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-[#142E21] text-[#FAF8F4]'
                  : 'bg-[#FAF8F4] text-[#17221B]/75 hover:bg-[#F1EDE4]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 rounded-xl bg-[#F1EDE4] animate-pulse border border-[#17221B]/10" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-[#17221B]/10 space-y-3">
          <p className="font-display text-2xl text-[#142E21]">No matching formulations found</p>
          <p className="text-sm text-[#17221B]/65">
            Try clearing your price limit or switching Dosha filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
              setSelectedDosha('all');
              setMaxPrice(2500);
            }}
            className="px-5 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

export function CategoriesPage() {
  const { categories, navigate } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="max-w-2xl mb-10">
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
          Therapeutic Taxonomies
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#142E21] mt-1">
          Ayurvedic Care Categories
        </h1>
        <p className="text-sm sm:text-base text-[#17221B]/70 mt-3 leading-relaxed">
          Explore classical formulations organized by bodily systems—Rasayana longevity, Keshya hair
          nourishment, Saundarya skin radiance, Manas nervous calm, and Agni digestion.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => navigate(`/categories/${cat.slug}`)}
            className="group text-left bg-white border border-[#17221B]/10 rounded-xl overflow-hidden hover:shadow-md transition-all cursor-pointer flex flex-col"
          >
            <div className="aspect-[4/3] bg-[#F1EDE4] overflow-hidden">
              <BotanicalImage
                src={cat.image_url}
                alt={cat.name}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <div className="text-xs text-[#244D38] font-medium tabular-nums">
                {cat.product_count ?? 0} Formulations
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#142E21] mt-1">{cat.name}</h2>
              <p className="text-sm text-[#17221B]/70 mt-2 leading-relaxed">{cat.description}</p>
              <div className="mt-auto pt-4 text-xs font-semibold text-[#142E21] group-hover:text-[#244D38]">
                Explore {cat.name} →
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function WishlistPage() {
  const { products, wishlistIds, user, navigate } = useStore();
  const savedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="border-b border-[#17221B]/10 pb-6 mb-8">
        <div className="text-xs font-medium uppercase tracking-wider text-[#244D38]">
          Saved Apothecary
        </div>
        <h1 className="font-display text-4xl font-semibold text-[#142E21] mt-1">Your Wishlist</h1>
      </div>

      {!user ? (
        <div className="bg-white border border-[#17221B]/10 rounded-xl p-10 text-center space-y-4">
          <Heart className="w-10 h-10 mx-auto text-[#17221B]/30" />
          <p className="text-sm text-[#17221B]/70">
            Sign in to view and sync your saved Ayurvedic formulations across devices.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-6 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
          >
            Sign In
          </button>
        </div>
      ) : savedProducts.length === 0 ? (
        <div className="bg-white border border-[#17221B]/10 rounded-xl p-10 text-center space-y-4">
          <Heart className="w-10 h-10 mx-auto text-[#17221B]/30" />
          <p className="text-sm text-[#17221B]/70">You haven’t saved any formulations yet.</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-2.5 rounded-lg bg-[#142E21] text-[#FAF8F4] text-xs font-semibold cursor-pointer"
          >
            Explore Shop
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
