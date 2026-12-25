import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { StoreSettings } from '../types.ts';

interface FooterProps {
  navigate: (to: string) => void;
  contact?: StoreSettings['contact'];
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function Footer({ navigate, contact, onToast }: FooterProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      onToast(res.message || 'Subscribed to KOVA.', 'success');
      setEmail('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to subscribe.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0D0D0F] text-zinc-600 dark:text-zinc-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          <div className="md:col-span-4 space-y-5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="font-display font-bold text-xl tracking-[0.14em] text-[#111111] dark:text-white cursor-pointer"
            >
              KOVA
            </button>
            <p className="text-sm leading-relaxed max-w-sm">
              Precision acoustics, minimalist footwear, mechanical timepieces, carry, and studio lighting built for enduring daily performance.
            </p>
            <form onSubmit={handleSubscribe} className="pt-1 max-w-sm">
              <label htmlFor="footer-newsletter" className="block text-xs font-medium text-[#111111] dark:text-zinc-200 mb-2">
                Receive new release notes
              </label>
              <div className="flex border border-zinc-300 dark:border-zinc-700 rounded-lg overflow-hidden bg-[#FAFAFA] dark:bg-zinc-900">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 px-3.5 py-2.5 text-sm bg-transparent text-[#111111] dark:text-white placeholder:text-zinc-400 outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  aria-label="Subscribe"
                  className="px-4 bg-[#111111] dark:bg-white text-white dark:text-[#111111] hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          <div className="md:col-span-2 space-y-3 text-sm">
            <div className="font-display font-semibold text-[#111111] dark:text-white">Catalog</div>
            <ul className="space-y-2">
              <li><button type="button" onClick={() => navigate('/shop')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">All Products</button></li>
              <li><button type="button" onClick={() => navigate('/shop?category=audio')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Audio</button></li>
              <li><button type="button" onClick={() => navigate('/shop?category=footwear')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Footwear</button></li>
              <li><button type="button" onClick={() => navigate('/shop?category=timepieces')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Timepieces</button></li>
              <li><button type="button" onClick={() => navigate('/shop?category=carry')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Carry</button></li>
              <li><button type="button" onClick={() => navigate('/shop?category=lighting')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Lighting</button></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3 text-sm">
            <div className="font-display font-semibold text-[#111111] dark:text-white">Customer Care</div>
            <ul className="space-y-2">
              <li><button type="button" onClick={() => navigate('/about')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">About KOVA</button></li>
              <li><button type="button" onClick={() => navigate('/faq')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">FAQ</button></li>
              <li><button type="button" onClick={() => navigate('/contact')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Contact Us</button></li>
              <li><button type="button" onClick={() => navigate('/policies/shipping')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Shipping Policy</button></li>
              <li><button type="button" onClick={() => navigate('/policies/returns')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Returns &amp; Refunds</button></li>
              <li><button type="button" onClick={() => navigate('/policies/privacy')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Privacy Policy</button></li>
              <li><button type="button" onClick={() => navigate('/policies/terms')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">Terms &amp; Conditions</button></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3 text-sm">
            <div className="font-display font-semibold text-[#111111] dark:text-white">Studio &amp; Support</div>
            <p className="leading-relaxed">
              {contact?.address || '420 Mission Street, Suite 300, San Francisco, CA & Bengaluru Studio, IN'}
            </p>
            <p className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {contact?.email || 'support@kova-objects.com'}
            </p>
            <p className="font-mono text-xs">
              {contact?.phone || '+1 (415) 555-0194'}
            </p>
            <p className="text-xs">{contact?.hours || 'Mon–Sat, 9:00 AM – 7:00 PM'}</p>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <span>&copy; {new Date().getFullYear()} KOVA Objects. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/sitemap.xml')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">
              Sitemap
            </button>
            <span aria-hidden="true">·</span>
            <span>Razorpay · Stripe · Cash on Delivery</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
