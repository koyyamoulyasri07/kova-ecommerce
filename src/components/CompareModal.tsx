import { X } from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import type { Product } from '../types.ts';
import { MediaImage } from './MediaImage.tsx';

interface CompareModalProps {
  open: boolean;
  products: Product[];
  currency: 'USD' | 'INR';
  onClose: () => void;
  onRemove: (id: number) => void;
  onAddToCart: (p: Product) => void;
}

export function CompareModal({
  open,
  products,
  currency,
  onClose,
  onRemove,
  onAddToCart,
}: CompareModalProps) {
  if (!open) return null;

  const allSpecKeys = Array.from(
    new Set(products.flatMap((p) => Object.keys(p.specsJson || {}))),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-5xl max-h-[85vh] bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display font-semibold text-lg">Compare Products</h2>
          <button type="button" onClick={onClose} aria-label="Close comparison" className="p-1.5 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-auto p-6">
          <table className="w-full text-sm border-collapse min-w-[540px]">
            <thead>
              <tr>
                <th className="text-left text-xs font-medium text-zinc-500 pb-4 pr-4 w-40">Specification</th>
                {products.map((p) => (
                  <th key={p.id} className="text-left pb-4 px-3 align-top">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => onRemove(p.id)}
                        className="absolute top-1.5 right-1.5 p-1 bg-white/90 dark:bg-zinc-900/90 rounded-full text-zinc-600 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${p.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <MediaImage
                        src={p.images[0]?.url}
                        alt={p.name}
                        className="w-full aspect-[4/3] object-cover rounded-lg bg-zinc-100 dark:bg-zinc-800 mb-3"
                      />
                    </div>
                    <div className="font-display font-semibold text-[#111111] dark:text-white">{p.name}</div>
                    <div className="font-mono text-sm mt-1 tabular-nums">{formatMoney(p.priceCents, currency)}</div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(p)}
                      className="mt-2.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
                    >
                      Add to bag
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <tr>
                <td className="py-3 pr-4 text-xs text-zinc-500">Brand</td>
                {products.map((p) => <td key={p.id} className="py-3 px-3">{p.brand}</td>)}
              </tr>
              <tr>
                <td className="py-3 pr-4 text-xs text-zinc-500">Rating</td>
                {products.map((p) => (
                  <td key={p.id} className="py-3 px-3 font-mono tabular-nums">
                    {p.ratingAvg.toFixed(1)} / 5.0 ({p.reviewCount})
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 text-xs text-zinc-500">Availability</td>
                {products.map((p) => (
                  <td key={p.id} className="py-3 px-3 font-mono tabular-nums">
                    {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                  </td>
                ))}
              </tr>
              {allSpecKeys.map((key) => (
                <tr key={key}>
                  <td className="py-3 pr-4 text-xs text-zinc-500">{key}</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-zinc-700 dark:text-zinc-300">
                      {p.specsJson?.[key] || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
