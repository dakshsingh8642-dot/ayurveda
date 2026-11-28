import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  BlogPost,
  CartItem,
  Category,
  Product,
  ProductVariant,
  Review,
  StoreSettings,
  User
} from '../types.ts';
import { apiFetch } from '../lib/format.ts';

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  route: string;
  navigate: (to: string) => void;
  user: User | null;
  token: string | null;
  setSession: (user: User, token: string) => void;
  logout: () => void;
  categories: Category[];
  products: Product[];
  blogs: BlogPost[];
  testimonials: Review[];
  settings: StoreSettings;
  loadingStore: boolean;
  refreshStorefront: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant, qty?: number) => Promise<void>;
  updateCartQty: (variantId: number, qty: number) => Promise<void>;
  removeFromCart: (variantId: number) => Promise<void>;
  clearCart: () => void;
  wishlistIds: number[];
  toggleWishlist: (productId: number) => Promise<void>;
  recentlyViewedSlugs: string[];
  markProductViewed: (slug: string) => void;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const GUEST_CART_KEY = 'dakshayurveda_guest_cart';
const RECENT_VIEWED_KEY = 'dakshayurveda_recent_products';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null); // Strictly held in React memory

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [testimonials, setTestimonials] = useState<Review[]>([]);
  const [settings, setSettings] = useState<StoreSettings>({
    website: {},
    shipping: { freeShippingThresholdInr: 999, standardShippingFeeInr: 79, codFeeInr: 49 },
    payment: { razorpayEnabled: true, codEnabled: true },
    tax: { companyState: 'Uttarakhand' }
  });
  const [loadingStore, setLoadingStore] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [recentlyViewedSlugs, setRecentlyViewedSlugs] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_VIEWED_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const data = await apiFetch('/api/storefront/bootstrap');
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setBlogs(data.blogs || []);
      setTestimonials(data.testimonials || []);
      if (data.settings) setSettings(data.settings);
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    refreshStorefront();
  }, [refreshStorefront]);

  // Persist guest cart only when unauthenticated
  useEffect(() => {
    if (!token) {
      try {
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
      } catch {
        // Ignore quota errors
      }
    }
  }, [cart, token]);

  const mapServerCart = (rows: any[]): CartItem[] =>
    rows.map((r) => ({
      productId: r.product_id,
      variantId: r.variant_id,
      name: r.name,
      slug: r.slug,
      variantLabel: r.variant_label,
      sku: r.sku,
      priceInr: r.price_inr,
      mrpInr: r.mrp_inr,
      gstRate: r.gst_rate,
      stockQty: r.stock_qty,
      imageUrl: r.image_url || '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
      quantity: r.quantity
    }));

  const setSession = useCallback(
    async (newUser: User, newToken: string) => {
      setUser(newUser);
      setToken(newToken);

      try {
        if (cart.length > 0) {
          const synced = await apiFetch<{ items: any[] }>(
            '/api/cart/sync',
            {
              method: 'POST',
              body: JSON.stringify({
                items: cart.map((c) => ({
                  productId: c.productId,
                  variantId: c.variantId,
                  quantity: c.quantity
                }))
              })
            },
            newToken
          );
          setCart(mapServerCart(synced.items));
          localStorage.removeItem(GUEST_CART_KEY);
        } else {
          const serverCart = await apiFetch<{ items: any[] }>('/api/cart', {}, newToken);
          setCart(mapServerCart(serverCart.items));
        }

        const wl = await apiFetch<{ products: Product[] }>('/api/wishlist', {}, newToken);
        setWishlistIds((wl.products || []).map((p) => p.id));
      } catch {
        // Non-blocking sync
      }
    },
    [cart]
  );

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    setWishlistIds([]);
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    notify('Signed out safely.', 'info');
    navigate('/');
  }, [navigate, notify]);

  const addToCart = useCallback(
    async (product: Product, chosenVariant?: ProductVariant, qty = 1) => {
      const variant = chosenVariant || product.variants[0];
      if (!variant || variant.stock_qty < 1) {
        notify('This formulation is currently out of stock.', 'error');
        return;
      }

      if (token) {
        try {
          const res = await apiFetch<{ items: any[] }>(
            '/api/cart/items',
            {
              method: 'POST',
              body: JSON.stringify({ productId: product.id, variantId: variant.id, quantity: qty })
            },
            token
          );
          setCart(mapServerCart(res.items));
          setCartOpen(true);
          notify(`Added ${product.name} to cart.`);
          return;
        } catch (err: any) {
          notify(err.message || 'Could not update cart.', 'error');
          return;
        }
      }

      setCart((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        if (existing) {
          return prev.map((i) =>
            i.variantId === variant.id
              ? { ...i, quantity: Math.min(variant.stock_qty, i.quantity + qty) }
              : i
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            variantId: variant.id,
            name: product.name,
            slug: product.slug,
            variantLabel: variant.label,
            sku: variant.sku,
            priceInr: variant.price_inr,
            mrpInr: variant.mrp_inr,
            gstRate: product.gst_rate,
            stockQty: variant.stock_qty,
            imageUrl:
              product.images[0]?.image_url || '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
            quantity: Math.min(variant.stock_qty, qty)
          }
        ];
      });
      setCartOpen(true);
      notify(`Added ${product.name} to cart.`);
    },
    [token, notify]
  );

  const updateCartQty = useCallback(
    async (variantId: number, qty: number) => {
      if (token) {
        try {
          const res = await apiFetch<{ items: any[] }>(
            `/api/cart/items/${variantId}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ quantity: Math.max(0, qty) })
            },
            token
          );
          setCart(mapServerCart(res.items));
          return;
        } catch (err: any) {
          notify(err.message || 'Failed to update quantity.', 'error');
          return;
        }
      }

      setCart((prev) =>
        qty <= 0
          ? prev.filter((i) => i.variantId !== variantId)
          : prev.map((i) =>
              i.variantId === variantId ? { ...i, quantity: Math.min(i.stockQty, qty) } : i
            )
      );
    },
    [token, notify]
  );

  const removeFromCart = useCallback(
    async (variantId: number) => {
      if (token) {
        try {
          const res = await apiFetch<{ items: any[] }>(
            `/api/cart/items/${variantId}`,
            { method: 'DELETE' },
            token
          );
          setCart(mapServerCart(res.items));
          return;
        } catch {
          // ignore
        }
      }
      setCart((prev) => prev.filter((i) => i.variantId !== variantId));
    },
    [token]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
  }, []);

  const toggleWishlist = useCallback(
    async (productId: number) => {
      if (!token) {
        notify('Please sign in to save formulations to your wishlist.', 'info');
        navigate('/login');
        return;
      }
      try {
        const res = await apiFetch<{ wishlisted: boolean }>(
          '/api/wishlist/toggle',
          { method: 'POST', body: JSON.stringify({ productId }) },
          token
        );
        setWishlistIds((prev) =>
          res.wishlisted ? [...new Set([...prev, productId])] : prev.filter((id) => id !== productId)
        );
        notify(res.wishlisted ? 'Saved to wishlist.' : 'Removed from wishlist.', 'info');
      } catch (err: any) {
        notify(err.message || 'Could not update wishlist.', 'error');
      }
    },
    [token, navigate, notify]
  );

  const markProductViewed = useCallback((slug: string) => {
    setRecentlyViewedSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce((acc, item) => acc + item.priceInr * item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        user,
        token,
        setSession,
        logout,
        categories,
        products,
        blogs,
        testimonials,
        settings,
        loadingStore,
        refreshStorefront,
        cart,
        cartCount,
        cartSubtotal,
        cartOpen,
        setCartOpen,
        searchOpen,
        setSearchOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        recentlyViewedSlugs,
        markProductViewed,
        notify,
        toasts,
        dismissToast
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
