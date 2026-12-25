import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { Category, Product } from '../types.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface ShopPageProps {
  queryString: string;
  categories: Category[];
  currency: 'USD' | 'INR';
  wishlistIds: Set<number>;
  compareIds: Set<number>;
  navigate: (to: string) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (product: Product) => void;
}

export function ShopPage({
  queryString,
  categories,
  currency,
  wishlistIds,
  compareIds,
  navigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: ShopPageProps) {
  const params = new URLSearchParams(queryString);
  const initialCategory = params.get('category') || 'all';
  const initialSearch = params.get('search') || '';
  const initialFilter = params.get('filter') || '';

  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState(initialFilter);
  const [sort, setSort] = useState('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const p = new URLSearchParams(queryString);
    setCategory(p.get('category') || 'all');
    setSearch(p.get('search') || '');
    setFilter(p.get('filter') || '');
    setPage(1);
  }, [queryString]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const sp = new URLSearchParams();
        if (category && category !== 'all') sp.set('category', category);
        if (search.trim()) sp.set('search', search.trim());
        if (filter) sp.set('filter', filter);
        if (sort) sp.set('sort', sort);
        if (inStockOnly) sp.set('inStock', 'true');
        if (maxPrice) sp.set('maxPrice', maxPrice);
        sp.set('page', String(page));
        sp.set('limit', '9');

        const res = await apiFetch<{ products: Product[]; total: number }>(
          `/api/products?${sp.toString()}`,
        );
        if (active) {
          setProducts(res.products || []);
          setTotal(res.total || 0);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load products.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [category, search, filter, sort, inStockOnly, maxPrice, page]);

  const totalPages = Math.max(1, Math.ceil(total / 9));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="font-display font-semibold text-3xl sm:text-4xl tracking-tight text-[#111111] dark:text-white">
            {category !== 'all'
              ? categories.find((c) => c.slug === category)?.name || 'Catalog'
              : filter === 'offers'
                ? 'Seasonal Offers'
                : 'All Products'}
          </h1>
          <p className="text-sm text-zinc-500 mt-1 font-mono tabular-nums">
            {total} {total === 1 ? 'object' : 'objects'}
            {search ? ` matching "${search}"` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by keyword..."
              className="pl-9 pr-8 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none focus:border-[#111111] dark:focus:border-white w-52 sm:w-60"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort products"
            className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none cursor-pointer"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="newest">Newest First</option>
          </select>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="py-5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setFilter('');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              category === 'all' && !filter
                ? 'bg-[#111111] dark:bg-white text-white dark:text-[#111111]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.slug);
                setFilter('');
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                category === c.slug
                  ? 'bg-[#111111] dark:bg-white text-white dark:text-[#111111]'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {c.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setFilter(filter === 'offers' ? '' : 'offers');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === 'offers'
                ? 'bg-[#111111] dark:bg-white text-white dark:text-[#111111]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            On Sale
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <label htmlFor="max-price">Max $</label>
            <input
              id="max-price"
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="Any"
              className="w-20 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono tabular-nums outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => {
                setInStockOnly(e.target.checked);
                setPage(1);
              }}
              className="accent-[#111111] dark:accent-white"
            />
            In stock only
          </label>
        </div>
      </div>

      {/* Results Grid */}
      <div className="mt-10">
        {error && (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300 mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="h-4 w-44 bg-zinc-200 dark:bg-zinc-800 rounded" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="py-24 text-center">
            <h2 className="font-display font-semibold text-xl">No products match those filters</h2>
            <p className="text-sm text-zinc-500 mt-2">Try clearing your search term or selecting all categories.</p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setSearch('');
                setFilter('');
                setMaxPrice('');
                setInStockOnly(false);
              }}
              className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {products.map((product) => (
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-14 flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="px-3 text-xs font-mono text-zinc-500 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
