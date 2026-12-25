import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import type { CartItem } from '../types.ts';
import { MediaImage } from './MediaImage.tsx';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  currency: 'USD' | 'INR';
  onClose: () => void;
  onUpdateQty: (item: CartItem, nextQty: number) => void;
  onRemove: (item: CartItem) => void;
  onCheckout: () => void;
  onBrowse: () => void;
}

export function CartDrawer({
  open,
  items,
  currency,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
  onBrowse,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotalCents = items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0);
  const freeShippingRemaining = Math.max(0, 25000 - subtotalCents);
  const shippingCents = subtotalCents === 0 || subtotalCents >= 25000 ? 0 : 1500;
  const taxCents = Math.round(subtotalCents * 0.08);
  const totalCents = subtotalCents + shippingCents + taxCents;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md bg-white dark:bg-[#121214] text-[#111111] dark:text-zinc-100 h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl">
        <div className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="font-display font-semibold text-lg">Shopping Bag</h2>
            <p className="text-xs text-zinc-500 font-mono tabular-nums">
              {items.reduce((s, i) => s + i.quantity, 0)} items
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {items.length > 0 && (
          <div className="px-6 py-3 bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
            {freeShippingRemaining === 0
              ? 'You unlocked complimentary express shipping.'
              : `Add ${formatMoney(freeShippingRemaining, currency)} more for complimentary shipping.`}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-zinc-100 dark:divide-zinc-800">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-zinc-300 dark:text-zinc-700 mb-4 stroke-[1.5]" />
              <h3 className="font-display font-semibold text-base">Your bag is empty</h3>
              <p className="text-sm text-zinc-500 mt-1 max-w-xs">
                Explore precision audio, architectural footwear, and enduring studio essentials.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowse();
                }}
                className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] text-white dark:bg-white dark:text-[#111111] hover:opacity-90 cursor-pointer"
              >
                Browse collection
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId ?? 'std'}`}
                className="py-4 flex gap-4"
              >
                <MediaImage
                  src={item.imageUrl}
                  alt={item.productName}
                  className="w-20 h-16 object-cover rounded-md bg-zinc-100 dark:bg-zinc-800 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-medium text-sm leading-snug truncate">
                      {item.productName}
                    </h4>
                    <button
                      type="button"
                      onClick={() => onRemove(item)}
                      aria-label={`Remove ${item.productName}`}
                      className="text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">{item.variantLabel}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-zinc-200 dark:border-zinc-700 rounded-md">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item, Math.min(20, item.quantity + 1))}
                        aria-label="Increase quantity"
                        className="p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-sm font-mono font-medium tabular-nums">
                      {formatMoney(item.unitPriceCents * item.quantity, currency)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-500">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMoney(subtotalCents, currency)}</span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Shipping</span>
                <span className="font-mono tabular-nums">
                  {shippingCents === 0 ? 'Free' : formatMoney(shippingCents, currency)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Estimated tax (8%)</span>
                <span className="font-mono tabular-nums">{formatMoney(taxCents, currency)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 font-semibold text-base">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatMoney(totalCents, currency)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-3 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              Proceed to checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
