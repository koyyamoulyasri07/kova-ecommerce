import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, Heart, ShieldCheck, Star, Truck } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatDate, formatMoney } from '../lib/format.ts';
import type { Product, ProductQuestion, ProductVariant, Review, UserProfile } from '../types.ts';
import { MediaImage } from '../components/MediaImage.tsx';
import { ProductCard } from '../components/ProductCard.tsx';

interface ProductDetailPageProps {
  slug: string;
  currency: 'USD' | 'INR';
  user: UserProfile | null;
  wishlistIds: Set<number>;
  compareIds: Set<number>;
  allProducts: Product[];
  recentlyViewedSlugs: string[];
  onRecordView: (slug: string) => void;
  navigate: (to: string) => void;
  onAddToCart: (product: Product, variant?: ProductVariant | null, qty?: number) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (product: Product) => void;
  onOpenAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function ProductDetailPage({
  slug,
  currency,
  user,
  wishlistIds,
  compareIds,
  allProducts,
  recentlyViewedSlugs,
  onRecordView,
  navigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onOpenAuth,
  onToast,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [qty, setQty] = useState(1);

  // Review form
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);

  // Question form
  const [qText, setQText] = useState('');
  const [qName, setQName] = useState('');
  const [qSubmitting, setQSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiFetch<{
          product: Product;
          reviews: Review[];
          questions: ProductQuestion[];
          related: Product[];
        }>(`/api/products/${encodeURIComponent(slug)}`);
        if (!active) return;
        setProduct(res.product);
        setReviews(res.reviews || []);
        setQuestions(res.questions || []);
        setRelated(res.related || []);
        setActiveImageIdx(0);
        setSelectedVariant(res.product.variants[0] || null);
        setQty(1);
        onRecordView(res.product.slug);
        document.title = `${res.product.name} – KOVA`;
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Product not found.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 animate-pulse">
        <div className="grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 aspect-[4/3] rounded-xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-24 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="h-9 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="h-6 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
            <div className="h-24 w-full bg-zinc-200 dark:bg-zinc-800 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display font-semibold text-2xl">Product unavailable</h1>
        <p className="text-sm text-zinc-500 mt-2">{error}</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
        >
          Back to shop
        </button>
      </div>
    );
  }

  const images = product.images.length > 0 ? product.images : [{ id: 0, productId: product.id, url: '', alt: product.name, sortOrder: 0, isPrimary: true }];
  const activeImage = images[activeImageIdx] || images[0];
  const unitPriceCents = product.priceCents + (selectedVariant?.priceDeltaCents || 0);
  const availableStock = selectedVariant ? selectedVariant.stock : product.stock;
  const hasDiscount = product.compareAtPriceCents && product.compareAtPriceCents > product.priceCents;

  const recentlyViewed = recentlyViewedSlugs
    .filter((s) => s !== product.slug)
    .map((s) => allProducts.find((p) => p.slug === s))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 4);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setRevSubmitting(true);
    try {
      const res = await apiFetch<{ review: Review; ratingAvg: number; reviewCount: number }>(
        `/api/products/${product.id}/reviews`,
        {
          method: 'POST',
          requireToken: true,
          body: JSON.stringify({ rating: revRating, title: revTitle, body: revBody }),
        },
      );
      setReviews((prev) => [res.review, ...prev]);
      setProduct({ ...product, ratingAvg: res.ratingAvg, reviewCount: res.reviewCount });
      setRevTitle('');
      setRevBody('');
      onToast('Review published.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setRevSubmitting(false);
    }
  };

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setQSubmitting(true);
    try {
      const res = await apiFetch<{ question: ProductQuestion }>(
        `/api/products/${product.id}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({ question: qText, authorName: qName || user?.name }),
        },
      );
      setQuestions((prev) => [res.question, ...prev]);
      setQText('');
      onToast('Question posted. Our studio team will respond shortly.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to post question.', 'error');
    } finally {
      setQSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-20">
      <div>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-[#111111] dark:hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to catalog
        </button>

        {/* Contiguous Purchase Layout */}
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Gallery with hover zoom */}
          <div className="lg:col-span-7 space-y-4">
            <div
              className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F1F1F2] dark:bg-zinc-900 cursor-zoom-in"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setZoomOrigin({ x, y });
              }}
              onMouseLeave={() => setZoomOrigin(null)}
            >
              <MediaImage
                src={activeImage.url}
                alt={activeImage.alt || product.name}
                loading="eager"
                className="w-full h-full object-cover transition-transform duration-200 ease-out"
              />
              {zoomOrigin && activeImage.url && (
                <div
                  className="hidden lg:block absolute inset-0 pointer-events-none bg-no-repeat"
                  style={{
                    backgroundImage: `url("${activeImage.url}")`,
                    backgroundSize: '210%',
                    backgroundPosition: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  }}
                />
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-24 aspect-[4/3] rounded-lg overflow-hidden border-2 transition-colors shrink-0 cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-[#111111] dark:border-white'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <MediaImage src={img.url} alt={img.alt} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sticky Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span>{product.category?.name || product.brand}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Star className="w-3 h-3 fill-current text-[#111111] dark:text-white" />
                  {product.ratingAvg.toFixed(1)} ({product.reviewCount})
                </span>
              </div>
              <h1 className="mt-2 font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#111111] dark:text-white">
                {product.name}
              </h1>
              {product.subtitle && (
                <p className="mt-1.5 text-sm text-zinc-500">{product.subtitle}</p>
              )}
            </div>

            <div className="flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-[#111111] dark:text-white">
                {formatMoney(unitPriceCents, currency)}
              </span>
              {hasDiscount && (
                <span className="text-sm text-zinc-400 line-through">
                  {formatMoney(product.compareAtPriceCents!, currency)}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {product.description}
            </p>

            {/* Variants */}
            {product.variants.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="text-xs font-medium text-[#111111] dark:text-zinc-200">
                  Configuration: <span className="text-zinc-500 font-normal">{selectedVariant?.label}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => {
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] dark:border-white bg-zinc-100 dark:bg-zinc-800 text-[#111111] dark:text-white'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:border-zinc-400'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/15"
                          style={{ backgroundColor: v.colorHex }}
                          aria-hidden="true"
                        />
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
              {availableStock > 0
                ? availableStock <= 5
                  ? `Low stock · Only ${availableStock} remaining`
                  : `In stock · ${availableStock} ready to ship`
                : 'Currently out of stock'}
            </div>

            {/* Action Row */}
            <div className="flex gap-3 pt-1">
              <div className="inline-flex items-center border border-zinc-300 dark:border-zinc-700 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-3 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  −
                </button>
                <span className="px-3 text-sm font-mono tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                  className="px-3.5 py-3 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={availableStock <= 0}
                onClick={() => onAddToCart(product, selectedVariant, qty)}
                className="flex-1 py-3 px-6 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                {availableStock > 0 ? 'Add to bag' : 'Out of stock'}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Save to wishlist"
                className="p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${wishlistIds.has(product.id) ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => onToggleCompare(product)}
                aria-label="Compare"
                className="p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ArrowLeftRight className={`w-4 h-4 ${compareIds.has(product.id) ? 'text-blue-600' : ''}`} />
              </button>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs text-zinc-500">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 shrink-0" />
                <span>Complimentary express shipping on orders over $250</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>2-year studio warranty &amp; 30-day hassle-free returns</span>
              </div>
            </div>

            {/* Specifications Table */}
            {Object.keys(product.specsJson || {}).length > 0 && (
              <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800">
                <h2 className="font-display font-semibold text-sm mb-3">Specifications</h2>
                <dl className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                  {Object.entries(product.specsJson).map(([k, v]) => (
                    <div key={k} className="py-2.5 flex justify-between gap-4">
                      <dt className="text-zinc-500">{k}</dt>
                      <dd className="text-right font-medium text-[#111111] dark:text-zinc-200">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reviews & Q&A Split */}
      <div className="grid lg:grid-cols-12 gap-12 pt-12 border-t border-zinc-200 dark:border-zinc-800">
        {/* Customer Reviews */}
        <section className="lg:col-span-7 space-y-8">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display font-semibold text-2xl">Customer Reviews</h2>
            <span className="text-sm font-mono text-zinc-500 tabular-nums">
              {product.ratingAvg.toFixed(1)} avg · {reviews.length} reviews
            </span>
          </div>

          <form onSubmit={submitReview} className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Write a review</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    aria-label={`${star} stars`}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        star <= revRating
                          ? 'fill-[#111111] text-[#111111] dark:fill-white dark:text-white'
                          : 'text-zinc-300 dark:text-zinc-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              required
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Headline for your review"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
            />
            <textarea
              required
              minLength={10}
              rows={3}
              value={revBody}
              onChange={(e) => setRevBody(e.target.value)}
              placeholder="Share how this performs in daily use..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
            />
            <button
              type="submit"
              disabled={revSubmitting}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer disabled:opacity-50"
            >
              {user ? (revSubmitting ? 'Publishing...' : 'Publish review') : 'Sign in to review'}
            </button>
          </form>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {reviews.length === 0 ? (
              <p className="text-sm text-zinc-500 py-6">No reviews yet. Be the first to share feedback.</p>
            ) : (
              reviews.map((r) => (
                <article key={r.id} className="py-5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#111111] dark:text-zinc-100">{r.authorName}</span>
                      {r.isVerifiedPurchase && <span>· Verified buyer</span>}
                    </div>
                    <span className="font-mono">{formatDate(r.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < r.rating
                            ? 'fill-[#111111] text-[#111111] dark:fill-white dark:text-white'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <h4 className="font-display font-semibold text-sm">{r.title}</h4>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{r.body}</p>
                </article>
              ))
            )}
          </div>
        </section>

        {/* Q&A */}
        <section className="lg:col-span-5 space-y-6">
          <h2 className="font-display font-semibold text-2xl">Questions &amp; Answers</h2>

          <form onSubmit={submitQuestion} className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
            {!user && (
              <input
                type="text"
                value={qName}
                onChange={(e) => setQName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
              />
            )}
            <textarea
              required
              minLength={6}
              rows={2}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="Ask about sizing, compatibility, or materials..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
            />
            <button
              type="submit"
              disabled={qSubmitting}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
            >
              {qSubmitting ? 'Sending...' : 'Ask a question'}
            </button>
          </form>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {questions.length === 0 ? (
              <p className="text-sm text-zinc-500 py-4">No questions asked yet.</p>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="py-4 space-y-2 text-sm">
                  <div className="font-medium text-[#111111] dark:text-white">{q.question}</div>
                  <div className="text-xs text-zinc-500">
                    Asked by {q.authorName} · {formatDate(q.createdAt)}
                  </div>
                  {q.answer ? (
                    <p className="text-zinc-600 dark:text-zinc-400 pl-3 border-l border-zinc-300 dark:border-zinc-700">
                      {q.answer}
                    </p>
                  ) : (
                    <p className="text-xs text-zinc-400 italic">Awaiting studio reply.</p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="pt-12 border-t border-zinc-200 dark:border-zinc-800">
          <h2 className="font-display font-semibold text-2xl mb-8">Related Objects</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                isWishlisted={wishlistIds.has(p.id)}
                isCompared={compareIds.has(p.id)}
                onOpenProduct={(s) => navigate(`/product/${s}`)}
                onAddToCart={(prod) => onAddToCart(prod)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="pt-12 border-t border-zinc-200 dark:border-zinc-800">
          <h2 className="font-display font-semibold text-2xl mb-8">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentlyViewed.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                isWishlisted={wishlistIds.has(p.id)}
                isCompared={compareIds.has(p.id)}
                onOpenProduct={(s) => navigate(`/product/${s}`)}
                onAddToCart={(prod) => onAddToCart(prod)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
