/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { apiFetch, getInMemorySessionToken, setInMemorySessionToken } from './lib/api.ts';
import { auth, firebaseSignOut, onAuthStateChanged } from './lib/firebase.ts';
import type {
  CartItem,
  Category,
  Product,
  ProductVariant,
  StoreSettings,
  UserProfile,
} from './types.ts';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CompareModal } from './components/CompareModal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ShopPage } from './pages/ShopPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { InfoPage } from './pages/InfoPage.tsx';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [route, setRoute] = useState(() => window.location.pathname + window.location.search);
  const [dark, setDark] = useState(() => readStorage<boolean>('kova_dark', false));
  const [currency, setCurrency] = useState<'USD' | 'INR'>(() => readStorage<'USD' | 'INR'>('kova_currency', 'USD'));

  // Auth
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Storefront data
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<StoreSettings>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [trending, setTrending] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [offers, setOffers] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);

  // Cart, Wishlist, Compare, Recently Viewed
  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>('kova_cart', []));
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(
    () => new Set(readStorage<number[]>('kova_wishlist', [])),
  );
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() =>
    readStorage<string[]>('kova_recent', []),
  );

  // Toast
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const showToast = (msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 3200);
  };

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('kova_dark', JSON.stringify(dark));
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('kova_currency', JSON.stringify(currency));
  }, [currency]);

  // Persist guest cart & wishlist
  useEffect(() => {
    localStorage.setItem('kova_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('kova_wishlist', JSON.stringify([...wishlistIds]));
  }, [wishlistIds]);

  // Navigation listener
  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (to: string) => {
    if (to === '/sitemap.xml') {
      window.open(to, '_blank', 'noopener');
      return;
    }
    if (to !== route) {
      window.history.pushState({}, '', to);
      setRoute(to);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const loadStorefront = async () => {
    try {
      const res = await apiFetch<{
        settings: StoreSettings;
        categories: Category[];
        featured: Product[];
        trending: Product[];
        bestSellers: Product[];
        newArrivals: Product[];
        offers: Product[];
        allProducts: Product[];
      }>('/api/storefront');
      setSettings(res.settings || {});
      setCategories(res.categories || []);
      setFeatured(res.featured || []);
      setTrending(res.trending || []);
      setBestSellers(res.bestSellers || []);
      setNewArrivals(res.newArrivals || []);
      setOffers(res.offers || []);
      setAllProducts(res.allProducts || []);
    } catch {
      showToast('Unable to reach storefront API.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStorefront();
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (getInMemorySessionToken()) return;
      if (fbUser) {
        try {
          const res = await apiFetch<{ user: UserProfile }>('/api/auth/me', { requireToken: true });
          setUser(res.user);
          await syncUserCommerceState();
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    });
    return () => unsub();
  }, []);

  const syncUserCommerceState = async () => {
    try {
      const [cRes, wRes] = await Promise.all([
        apiFetch<{ items: CartItem[] }>('/api/cart', { requireToken: true }),
        apiFetch<{ items: Product[] }>('/api/wishlist', { requireToken: true }),
      ]);
      if (cRes.items.length > 0) {
        setCart(cRes.items);
      }
      setWishlistIds(new Set((wRes.items || []).map((p) => p.id)));
    } catch {
      // Keep local state on transient failure
    }
  };

  const handleAuthenticated = async (u: UserProfile) => {
    setUser(u);
    await syncUserCommerceState();
  };

  const handleLogout = async () => {
    setInMemorySessionToken(null);
    await firebaseSignOut().catch(() => {});
    setUser(null);
    showToast('Signed out.', 'success');
    navigate('/');
  };

  const handleAddToCart = async (
    product: Product,
    variant?: ProductVariant | null,
    quantity = 1,
  ) => {
    const chosenVariant = variant ?? product.variants[0] ?? null;
    const unitPriceCents = product.priceCents + (chosenVariant?.priceDeltaCents || 0);
    const optimistic: CartItem = {
      productId: product.id,
      variantId: chosenVariant?.id ?? null,
      quantity,
      productName: product.name,
      slug: product.slug,
      sku: chosenVariant?.sku || product.sku,
      variantLabel: chosenVariant?.label || 'Standard',
      unitPriceCents,
      stock: chosenVariant?.stock ?? product.stock,
      imageUrl: product.images[0]?.url || '',
    };

    if (user) {
      try {
        const res = await apiFetch<{ items: CartItem[] }>('/api/cart', {
          method: 'POST',
          requireToken: true,
          body: JSON.stringify({
            productId: product.id,
            variantId: chosenVariant?.id ?? null,
            quantity,
          }),
        });
        setCart(res.items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to add item.', 'error');
        return;
      }
    } else {
      setCart((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === optimistic.productId && i.variantId === optimistic.variantId,
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + quantity) };
          return next;
        }
        return [optimistic, ...prev];
      });
    }

    setCartOpen(true);
    showToast(`Added ${product.name} to bag.`, 'success');
  };

  const handleUpdateQty = async (item: CartItem, nextQty: number) => {
    if (user && item.id) {
      try {
        const res = await apiFetch<{ items: CartItem[] }>(`/api/cart/${item.id}`, {
          method: 'PATCH',
          requireToken: true,
          body: JSON.stringify({ quantity: Math.max(0, nextQty) }),
        });
        setCart(res.items);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update quantity.', 'error');
      }
      return;
    }

    setCart((prev) =>
      nextQty <= 0
        ? prev.filter((i) => !(i.productId === item.productId && i.variantId === item.variantId))
        : prev.map((i) =>
            i.productId === item.productId && i.variantId === item.variantId
              ? { ...i, quantity: nextQty }
              : i,
          ),
    );
  };

  const handleRemoveCartItem = async (item: CartItem) => {
    if (user && item.id) {
      const res = await apiFetch<{ items: CartItem[] }>(`/api/cart/${item.id}`, {
        method: 'DELETE',
        requireToken: true,
      });
      setCart(res.items);
      return;
    }
    setCart((prev) =>
      prev.filter((i) => !(i.productId === item.productId && i.variantId === item.variantId)),
    );
  };

  const handleToggleWishlist = async (productId: number) => {
    if (user) {
      try {
        const res = await apiFetch<{ saved: boolean; productIds: number[] }>('/api/wishlist/toggle', {
          method: 'POST',
          requireToken: true,
          body: JSON.stringify({ productId }),
        });
        setWishlistIds(new Set(res.productIds));
        showToast(res.saved ? 'Saved to wishlist.' : 'Removed from wishlist.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update wishlist.', 'error');
      }
      return;
    }

    setWishlistIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
        showToast('Removed from wishlist.', 'success');
      } else {
        next.add(productId);
        showToast('Saved to wishlist.', 'success');
      }
      return next;
    });
  };

  const handleToggleCompare = (product: Product) => {
    setCompareProducts((prev) => {
      if (prev.some((p) => p.id === product.id)) {
        return prev.filter((p) => p.id !== product.id);
      }
      if (prev.length >= 3) {
        showToast('Compare up to 3 products at a time.', 'error');
        return prev;
      }
      return [...prev, product];
    });
  };

  const handleRecordView = (slug: string) => {
    setRecentlyViewed((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
      localStorage.setItem('kova_recent', JSON.stringify(next));
      return next;
    });
  };

  const [pathname, rawQuery = ''] = route.split('?');
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const compareIds = new Set(compareProducts.map((p) => p.id));

  let mainContent: React.ReactNode;
  if (pathname === '/' || pathname === '') {
    mainContent = (
      <HomePage
        settings={settings}
        categories={categories}
        featured={featured}
        trending={trending}
        bestSellers={bestSellers}
        newArrivals={newArrivals}
        offers={offers}
        currency={currency}
        wishlistIds={wishlistIds}
        compareIds={compareIds}
        loading={loading}
        navigate={navigate}
        onAddToCart={(p) => handleAddToCart(p)}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onToast={showToast}
      />
    );
  } else if (pathname === '/shop') {
    mainContent = (
      <ShopPage
        queryString={rawQuery}
        categories={categories}
        currency={currency}
        wishlistIds={wishlistIds}
        compareIds={compareIds}
        navigate={navigate}
        onAddToCart={(p) => handleAddToCart(p)}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
      />
    );
  } else if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.slice('/product/'.length));
    mainContent = (
      <ProductDetailPage
        slug={slug}
        currency={currency}
        user={user}
        wishlistIds={wishlistIds}
        compareIds={compareIds}
        allProducts={allProducts}
        recentlyViewedSlugs={recentlyViewed}
        onRecordView={handleRecordView}
        navigate={navigate}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onOpenAuth={() => setAuthModalOpen(true)}
        onToast={showToast}
      />
    );
  } else if (pathname === '/checkout') {
    mainContent = (
      <CheckoutPage
        items={cart}
        user={user}
        currency={currency}
        navigate={navigate}
        onOrderCompleted={() => {
          setCart([]);
          loadStorefront();
        }}
        onToast={showToast}
      />
    );
  } else if (pathname === '/account' || pathname === '/wishlist') {
    mainContent = (
      <AccountPage
        initialTab={pathname === '/wishlist' ? 'wishlist' : 'orders'}
        user={user}
        currency={currency}
        wishlistIds={wishlistIds}
        compareIds={compareIds}
        navigate={navigate}
        onUserUpdated={setUser}
        onLogout={handleLogout}
        onOpenAuth={() => setAuthModalOpen(true)}
        onAddToCart={(p) => handleAddToCart(p)}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onToast={showToast}
      />
    );
  } else if (pathname === '/admin') {
    mainContent = (
      <AdminPage
        user={user}
        categories={categories}
        currency={currency}
        navigate={navigate}
        onCatalogChanged={loadStorefront}
        onOpenAuth={() => setAuthModalOpen(true)}
        onToast={showToast}
      />
    );
  } else if (pathname === '/about') {
    mainContent = <InfoPage page="about" navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/faq') {
    mainContent = <InfoPage page="faq" navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/contact') {
    mainContent = <InfoPage page="contact" contact={settings.contact} navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/policies/privacy') {
    mainContent = <InfoPage page="privacy" navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/policies/terms') {
    mainContent = <InfoPage page="terms" navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/policies/returns') {
    mainContent = <InfoPage page="returns" navigate={navigate} onToast={showToast} />;
  } else if (pathname === '/policies/shipping') {
    mainContent = <InfoPage page="shipping" navigate={navigate} onToast={showToast} />;
  } else {
    mainContent = <InfoPage page="404" navigate={navigate} onToast={showToast} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111111] dark:bg-[#0A0A0B] dark:text-[#F4F4F5] transition-colors">
      <Header
        route={route}
        navigate={navigate}
        user={user}
        cartCount={cartCount}
        wishlistCount={wishlistIds.size}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        currency={currency}
        onToggleCurrency={() => setCurrency((c) => (c === 'USD' ? 'INR' : 'USD'))}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        announcement={settings.announcement}
      />

      <main className="flex-1">{mainContent}</main>

      <Footer navigate={navigate} contact={settings.contact} onToast={showToast} />

      <CartDrawer
        open={cartOpen}
        items={cart}
        currency={currency}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemoveCartItem}
        onCheckout={() => navigate('/checkout')}
        onBrowse={() => navigate('/shop')}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onToast={showToast}
      />

      <CompareModal
        open={compareOpen}
        products={compareProducts}
        currency={currency}
        onClose={() => setCompareOpen(false)}
        onRemove={(id) => setCompareProducts((prev) => prev.filter((p) => p.id !== id))}
        onAddToCart={(p) => handleAddToCart(p)}
      />

      {/* Compact Compare Tray */}
      {compareProducts.length > 0 && !compareOpen && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-full bg-[#111111] dark:bg-white text-white dark:text-[#111111] shadow-xl text-xs">
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span className="font-medium whitespace-nowrap">
            {compareProducts.length} selected
          </span>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="underline underline-offset-2 font-medium whitespace-nowrap cursor-pointer"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={() => setCompareProducts([])}
            aria-label="Clear comparison"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg text-xs font-medium shadow-lg border ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-[#111111] dark:bg-white text-white dark:text-[#111111] border-transparent'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
