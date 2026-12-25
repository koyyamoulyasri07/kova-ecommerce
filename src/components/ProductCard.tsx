import { ArrowLeftRight, Heart, Plus, Star } from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import type { Product } from '../types.ts';
import { MediaImage } from './MediaImage.tsx';

interface ProductCardProps {
  product: Product;
  currency: 'USD' | 'INR';
  isWishlisted: boolean;
  isCompared: boolean;
  onOpenProduct: (slug: string) => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (product: Product) => void;
}

export function ProductCard({
  product,
  currency,
  isWishlisted,
  isCompared,
  onOpenProduct,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const primaryImage = product.images[0]?.url || '';
  const hasDiscount =
    product.compareAtPriceCents !== null &&
    product.compareAtPriceCents > product.priceCents;
  const discountPct = hasDiscount
    ? Math.round(
        ((product.compareAtPriceCents! - product.priceCents) /
          product.compareAtPriceCents!) *
          100,
      )
    : 0;

  return (
    <article className="group flex flex-col bg-transparent transition-transform duration-200 hover:-translate-y-0.5">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F1F1F2] dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="block w-full h-full cursor-pointer"
        >
          <MediaImage
            src={primaryImage}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </button>

        {/* Quick actions on top-right */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`p-2 rounded-full backdrop-blur-md transition-colors cursor-pointer ${
              isWishlisted
                ? 'bg-[#111111] text-white dark:bg-white dark:text-[#111111]'
                : 'bg-white/85 dark:bg-zinc-900/85 text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onToggleCompare(product)}
            aria-label={isCompared ? 'Remove from comparison' : 'Compare product'}
            className={`p-2 rounded-full backdrop-blur-md transition-colors cursor-pointer ${
              isCompared
                ? 'bg-[#111111] text-white dark:bg-white dark:text-[#111111]'
                : 'bg-white/85 dark:bg-zinc-900/85 text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-800 opacity-0 group-hover:opacity-100 focus:opacity-100'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Single quiet text tag when discounted or sold out */}
        {product.stock <= 0 ? (
          <span className="absolute top-3 left-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white/90 dark:bg-zinc-900/90 px-2.5 py-1 rounded">
            Sold out
          </span>
        ) : hasDiscount ? (
          <span className="absolute top-3 left-3 text-xs font-mono font-medium text-[#111111] dark:text-white bg-white/90 dark:bg-zinc-900/90 px-2 py-0.5 rounded tabular-nums">
            -{discountPct}%
          </span>
        ) : null}

        {/* Subtle Quick Add */}
        {product.stock > 0 && (
          <button
            type="button"
            onClick={() => onAddToCart(product)}
            className="absolute bottom-3 left-3 right-3 py-2 px-3 bg-[#111111]/92 dark:bg-white/95 text-white dark:text-[#111111] text-xs font-medium rounded-md flex items-center justify-center gap-1.5 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus:opacity-100 focus:translate-y-0 transition-all duration-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add to bag
          </button>
        )}
      </div>

      <div className="pt-3.5 flex flex-col flex-1">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="truncate">{product.category?.name || product.brand}</span>
          {product.ratingAvg > 0 && (
            <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
              <Star className="w-3 h-3 fill-current text-[#111111] dark:text-white" />
              {product.ratingAvg.toFixed(1)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenProduct(product.slug)}
          className="mt-1 text-left font-display font-semibold text-[15px] leading-snug text-[#111111] dark:text-zinc-100 hover:underline underline-offset-4 cursor-pointer"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-2 flex items-baseline gap-2 font-mono text-sm tabular-nums">
          <span className="font-medium text-[#111111] dark:text-white">
            {formatMoney(product.priceCents, currency)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-zinc-400 line-through">
              {formatMoney(product.compareAtPriceCents!, currency)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
