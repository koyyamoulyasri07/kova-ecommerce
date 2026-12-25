import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { StoreSettings } from '../types.ts';
import { MediaImage } from '../components/MediaImage.tsx';

interface InfoPageProps {
  page: 'about' | 'faq' | 'contact' | 'privacy' | 'terms' | 'returns' | 'shipping' | '404';
  contact?: StoreSettings['contact'];
  navigate: (to: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const FAQS = [
  {
    q: 'How long does shipping take?',
    a: 'Standard orders arrive in 3–5 business days. Express air shipping delivers in 1–2 business days worldwide. Orders over $250 qualify for complimentary standard shipping.',
  },
  {
    q: 'What payment methods do you support?',
    a: 'We support Razorpay (UPI, cards, and netbanking across India), Stripe for international credit and debit cards, and Cash on Delivery on eligible orders.',
  },
  {
    q: 'How do returns and refunds work?',
    a: 'Eligible items can be returned within 30 days of delivery in original condition. Submit a return directly inside your Account > Orders page and our team will arrange pickup.',
  },
  {
    q: 'Are replacement parts available after warranty?',
    a: 'Yes. We stock magnetic headphone earpads, watch straps, cables, and diffuser modules for at least 5 years after each hardware release.',
  },
  {
    q: 'Can I cancel an order after placing it?',
    a: 'Any order in Pending, Confirmed, or Processing status can be cancelled immediately from your Account page with instant inventory release.',
  },
];

export function InfoPage({ page, contact, navigate, onToast }: InfoPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      onToast('Message received. Our support team will reply within one business day.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (page === '404') {
    return (
      <div className="max-w-xl mx-auto px-4 py-28 text-center space-y-4">
        <p className="font-mono text-xs text-zinc-500">404</p>
        <h1 className="font-display font-semibold text-3xl">Page not found</h1>
        <p className="text-sm text-zinc-500">The page you requested does not exist or may have moved.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
        >
          Return home
        </button>
      </div>
    );
  }

  if (page === 'about') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 space-y-12">
        <div className="space-y-4 max-w-2xl">
          <p className="text-xs font-mono text-zinc-500">About KOVA</p>
          <h1 className="font-display font-semibold text-3xl sm:text-5xl tracking-tight leading-tight">
            Built to replace disposable clutter with enduring objects
          </h1>
          <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
            KOVA began between our industrial design studio in Bengaluru and acoustic lab partners in Europe. Every headphone, runner, timepiece, bag, and lamp is engineered around repairable assemblies, honest metals, and calm functional ergonomics.
          </p>
        </div>
        <div className="aspect-[16/9] rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-900">
          <MediaImage
            src="/src/assets/images/hero_flagship_showcase_1798187837893.jpg"
            alt="KOVA industrial design showcase"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="grid md:grid-cols-3 gap-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 text-sm">
          <div>
            <h2 className="font-display font-semibold text-base">Honest Materials</h2>
            <p className="text-zinc-500 mt-2 leading-relaxed">Bead-blasted 6061 aluminum, 316L brushed steel, recycled ballistic nylon, and vegetable-tanned leathers chosen for longevity.</p>
          </div>
          <div>
            <h2 className="font-display font-semibold text-base">Modular Repair</h2>
            <p className="text-zinc-500 mt-2 leading-relaxed">Earcups, watch straps, batteries, and linear LED modules remain serviceable for years rather than sealed away.</p>
          </div>
          <div>
            <h2 className="font-display font-semibold text-base">Direct Pricing</h2>
            <p className="text-zinc-500 mt-2 leading-relaxed">We design, test, and ship directly from our studios to eliminate traditional retail distributor markups.</p>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'faq') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <h1 className="font-display font-semibold text-3xl sm:text-4xl mb-8">Frequently Asked Questions</h1>
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
          {FAQS.map((item, idx) => (
            <div key={idx}>
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full py-5 flex items-center justify-between gap-4 text-left font-medium text-sm sm:text-base cursor-pointer"
              >
                <span>{item.q}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === idx && (
                <p className="pb-5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.a}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'contact') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 grid lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-5">
          <h1 className="font-display font-semibold text-3xl sm:text-4xl">Contact Studio Support</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Questions about orders, sizing, corporate gifting, or hardware service? Reach our specialists directly.
          </p>
          <div className="space-y-2 text-sm pt-2">
            <div className="font-mono text-xs">{contact?.email || 'support@kova-objects.com'}</div>
            <div className="font-mono text-xs text-zinc-500">{contact?.phone || '+1 (415) 555-0194'}</div>
            <div className="text-zinc-500">{contact?.address || '420 Mission Street, Suite 300, San Francisco, CA & Bengaluru Studio, IN'}</div>
            <div className="text-xs text-zinc-500">{contact?.hours || 'Mon–Sat, 9:00 AM – 7:00 PM'}</div>
          </div>
        </div>
        <form onSubmit={handleContact} className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <input required placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
            <input required type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
          </div>
          <input required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
          <textarea required minLength={10} rows={5} placeholder="How can we help?" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
          <button type="submit" disabled={sending} className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer disabled:opacity-50">
            {sending ? 'Sending...' : 'Send message'}
          </button>
        </form>
      </div>
    );
  }

  const policies: Record<'privacy' | 'terms' | 'returns' | 'shipping', { title: string; body: string[] }> = {
    privacy: {
      title: 'Privacy Policy',
      body: [
        'We collect only the account, shipping, and order metadata required to fulfill purchases, provide tracking notifications, and deliver warranty support.',
        'Payment card numbers are never stored on KOVA servers. Transactions are processed securely via verified payment gateways (Razorpay and Stripe) or Cash on Delivery.',
        'You may update your profile details, saved addresses, or request account data removal at any time via support@kova-objects.com.',
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      body: [
        'By placing an order with KOVA, you agree to provide accurate delivery and contact information. Prices and taxes are verified server-side at checkout.',
        'Discount coupons apply to eligible subtotals and cannot be retroactively combined across separate completed orders.',
        'Hardware warranties cover manufacturing defects for 24 months from the delivery date.',
      ],
    },
    returns: {
      title: 'Return & Refund Policy',
      body: [
        'Unworn, undamaged objects in original packaging may be returned within 30 days of delivery.',
        'Submit a return or refund request directly from Account > Orders. Once inspected at our studio, approved refunds return to the original payment method within 5–7 business days.',
        'Orders in Pending, Confirmed, or Processing status may be cancelled immediately prior to shipment.',
      ],
    },
    shipping: {
      title: 'Shipping Policy',
      body: [
        'Standard delivery takes 3–5 business days and is complimentary on all orders exceeding $250. Express air courier arrives in 1–2 business days for a flat $25 rate.',
        'Tracking numbers are issued inside your Account updates and order history as soon as parcels leave our fulfillment studio.',
        'International shipments may be subject to local import duties determined by destination customs authorities.',
      ],
    },
  };

  const p = policies[page];
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <h1 className="font-display font-semibold text-3xl sm:text-4xl">{p.title}</h1>
      <p className="text-xs font-mono text-zinc-500">Effective 2026</p>
      <div className="space-y-4 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed pt-4 border-t border-zinc-200 dark:border-zinc-800">
        {p.body.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>
    </div>
  );
}
