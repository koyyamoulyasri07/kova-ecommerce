import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { Category, Product, StoreSettings } from '../types.ts';
import { MediaImage } from '../components/MediaImage.tsx';
import { ProductCard } from '../components/ProductCard.tsx';

interface HomePageProps {
  settings: StoreSettings;
  categories: Category[];
  featured: Product[];
  trending: Product[];
  bestSellers: Product[];
  newArrivals: Product[];
  offers: Product[];
  currency: 'USD' | 'INR';
  wishlistIds: Set<number>;
  compareIds: Set<number>;
  loading: boolean;
  navigate: (to: string) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (product: Product) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type CollectionTab = 'featured' | 'trending' | 'bestSellers' | 'newArrivals' | 'offers';

export function HomePage({
  settings,
  categories,
  featured,
  trending,
  bestSellers,
  newArrivals,
  offers,
  currency,
  wishlistIds,
  compareIds,
  loading,
  navigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onToast,
}: HomePageProps) {
  const [tab, setTab] = useState<CollectionTab>('featured');
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const hero = settings.hero || {
    kicker: 'Autumn / Winter Edition',
    title: 'Objects engineered for quiet daily performance',
    subtitle:
      'Precision acoustics, architectural footwear, mechanical timepieces, and studio lighting designed to age gracefully.',
    ctaLabel: 'Explore Collection',
    imageUrl: '/src/assets/images/hero_flagship_showcase_1798187837893.jpg',
  };

  const tabProducts: Record<CollectionTab, Product[]> = {
    featured,
    trending,
    bestSellers,
    newArrivals,
    offers,
  };

  const visibleProducts = (tabProducts[tab].length ? tabProducts[tab] : featured).slice(0, 6);

  const testimonials = settings.testimonials?.items || [];

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSubscribed(true);
      setEmail('');
      onToast('Thank you for joining KOVA.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Subscription failed.', 'error');
    }
  };

  return (
    <div className="space-y-24 pb-24">
      {/* 1. Editorial Hero Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-12">
            <p className="text-xs font-medium tracking-[0.08em] text-zinc-500 dark:text-zinc-400">
              {hero.kicker}
            </p>
            <h1 className="mt-4 font-display font-semibold text-[clamp(2.25rem,4vw,3.6rem)] leading-[1.08] tracking-tight text-[#111111] dark:text-white">
              {hero.title}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 dark:text-zinc-400 max-w-md">
              {hero.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                {hero.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/shop?filter=offers')}
                className="px-4 py-3 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white underline underline-offset-4 cursor-pointer"
              >
                Seasonal offers
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-900 min-h-[300px] lg:min-h-[480px]">
            <MediaImage
              src={hero.imageUrl}
              alt="KOVA flagship collection showcase"
              loading="eager"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Full-width quiet service bar */}
        <div className="mt-10 pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
          <div>
            <div className="font-display font-semibold text-[#111111] dark:text-white">Free Express Shipping</div>
            <div className="text-xs text-zinc-500 mt-0.5">On orders over $250 globally</div>
          </div>
          <div>
            <div className="font-display font-semibold text-[#111111] dark:text-white">30-Day Returns</div>
            <div className="text-xs text-zinc-500 mt-0.5">Simple pickup &amp; full refund</div>
          </div>
          <div>
            <div className="font-display font-semibold text-[#111111] dark:text-white">Verified Payments</div>
            <div className="text-xs text-zinc-500 mt-0.5">Razorpay, Stripe &amp; COD</div>
          </div>
          <div>
            <div className="font-display font-semibold text-[#111111] dark:text-white">2-Year Warranty</div>
            <div className="text-xs text-zinc-500 mt-0.5">Direct studio repair &amp; parts</div>
          </div>
        </div>
      </section>

      {/* 2. Featured Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-8">
          <h2 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#111111] dark:text-white">
            Shop by Category
          </h2>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111111] dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.slug)}`)}
              className="group text-left cursor-pointer"
            >
              <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F1F1F2] dark:bg-zinc-900">
                <MediaImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="mt-3 font-display font-semibold text-sm text-[#111111] dark:text-white group-hover:underline underline-offset-4">
                {cat.name}
              </div>
              <div className="text-xs text-zinc-500 line-clamp-1 mt-0.5">{cat.description}</div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Tabbed Collection Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-10">
          <div>
            <h2 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#111111] dark:text-white">
              Curated Collection
            </h2>
            <p className="text-sm text-zinc-500 mt-1">
              Engineered objects across acoustics, motion, horology, carry, and lighting.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 overflow-x-auto max-w-full">
            {(
              [
                ['featured', 'Featured'],
                ['trending', 'Trending'],
                ['bestSellers', 'Best Sellers'],
                ['newArrivals', 'New Arrivals'],
                ['offers', 'Offers'],
              ] as Array<[CollectionTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === key
                    ? 'bg-white dark:bg-zinc-800 text-[#111111] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="h-4 w-16 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                currency={currency}
                isWishlisted={wishlistIds.has(product.id)}
                isCompared={compareIds.has(product.id)}
                onOpenProduct={(slug) => navigate(`/product/${slug}`)}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. Editorial Promotional Split & Story */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid lg:grid-cols-12 rounded-xl overflow-hidden bg-zinc-100 dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800">
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center">
            <p className="text-xs font-mono text-zinc-500">Limited Member Privilege</p>
            <h2 className="mt-3 font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#111111] dark:text-white">
              Take 15% off your first studio order
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 max-w-md">
              Apply code <span className="font-mono font-semibold text-[#111111] dark:text-white">WELCOME15</span> at checkout on orders over $100, or save $50 on $350+ with <span className="font-mono font-semibold text-[#111111] dark:text-white">KOVA50</span>.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/shop?filter=offers')}
                className="px-5 py-2.5 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 cursor-pointer"
              >
                Shop offers
              </button>
              <button
                type="button"
                onClick={() => navigate('/about')}
                className="px-5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium hover:bg-white dark:hover:bg-zinc-900 cursor-pointer"
              >
                Our materials
              </button>
            </div>
          </div>
          <div className="lg:col-span-6 min-h-[260px]">
            <MediaImage
              src="/src/assets/images/product_watch_chronograph_1798187840828.jpg"
              alt="Meridian 40 brushed steel chronograph"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 5. Customer Testimonials & Studio Journal */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16">
        {testimonials.length > 0 && (
          <div>
            <h2 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#111111] dark:text-white mb-8">
              From the Community
            </h2>
            <div className="grid md:grid-cols-3 gap-8 pt-6 border-t border-zinc-200 dark:border-zinc-800">
              {testimonials.map((t, idx) => (
                <blockquote key={idx} className="flex flex-col justify-between">
                  <p className="text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <footer className="mt-5 text-xs text-zinc-500">
                    <span className="font-medium text-[#111111] dark:text-zinc-100">{t.name}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{t.role}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{t.location}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        )}

        {/* Newsletter Section */}
        <div className="pt-12 border-t border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h3 className="font-display font-semibold text-xl text-[#111111] dark:text-white">
              Quiet drops, straight to your inbox
            </h3>
            <p className="text-sm text-zinc-500 mt-1">
              Early access to numbered hardware batches, seasonal releases, and restocks.
            </p>
          </div>
          {subscribed ? (
            <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              You are on the list.
            </div>
          ) : (
            <form onSubmit={handleNewsletter} className="flex w-full max-w-md gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none focus:border-[#111111] dark:focus:border-white"
              />
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Subscribe
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
