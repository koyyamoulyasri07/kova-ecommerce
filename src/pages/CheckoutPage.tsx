import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Printer, ShieldCheck, Truck, Wallet, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatMoney, printInvoice } from '../lib/format.ts';
import type { Address, CartItem, Order, UserProfile } from '../types.ts';
import { MediaImage } from '../components/MediaImage.tsx';

interface CheckoutPageProps {
  items: CartItem[];
  user: UserProfile | null;
  currency: 'USD' | 'INR';
  navigate: (to: string) => void;
  onOrderCompleted: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function CheckoutPage({
  items,
  user,
  currency,
  navigate,
  onOrderCompleted,
  onToast,
}: CheckoutPageProps) {
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('India');
  const [notes, setNotes] = useState('');
  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [billLine1, setBillLine1] = useState('');
  const [billCity, setBillCity] = useState('');
  const [billState, setBillState] = useState('');
  const [billPostal, setBillPostal] = useState('');
  const [billCountry, setBillCountry] = useState('India');

  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'stripe' | 'cod'>('razorpay');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountCents: number; description?: string } | null>(null);
  const [couponError, setCouponError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Pending gateway payment sheet
  const [pendingPayment, setPendingPayment] = useState<{
    order: Order;
    provider: 'razorpay' | 'stripe';
    providerOrderId: string;
    liveConfigured: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerEmail((e) => e || user.email);
      setFullName((n) => n || user.name);
      setPhone((p) => p || user.phone);
      apiFetch<{ addresses: Address[] }>('/api/addresses', { requireToken: true })
        .then((res) => {
          setSavedAddresses(res.addresses || []);
          const def = res.addresses.find((a) => a.isDefault) || res.addresses[0];
          if (def && !line1) {
            setFullName(def.fullName);
            setPhone(def.phone);
            setLine1(def.line1);
            setLine2(def.line2 || '');
            setCity(def.city);
            setState(def.state);
            setPostalCode(def.postalCode);
            setCountry(def.country);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const subtotalCents = items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0);
  const discountCents = appliedCoupon?.discountCents || 0;
  const discounted = Math.max(0, subtotalCents - discountCents);
  const shippingCents = shippingMethod === 'express' ? 2500 : discounted >= 25000 ? 0 : 1500;
  const taxCents = Math.round(discounted * 0.08);
  const totalCents = discounted + shippingCents + taxCents;

  const applyCoupon = async () => {
    setCouponError('');
    if (!couponInput.trim()) return;
    try {
      const res = await apiFetch<{ code: string; discountCents: number; description?: string }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponInput.trim(), subtotalCents }),
        },
      );
      setAppliedCoupon(res);
      onToast(`Coupon ${res.code} applied.`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const shippingAddress = { fullName, phone, line1, line2, city, state, postalCode, country };
      const billingAddress = sameAsBilling
        ? shippingAddress
        : {
            fullName,
            phone,
            line1: billLine1 || line1,
            city: billCity || city,
            state: billState || state,
            postalCode: billPostal || postalCode,
            country: billCountry || country,
          };

      const res = await apiFetch<{
        order: Order;
        items: Order['items'];
        payment: {
          provider: 'razorpay' | 'stripe' | 'cod';
          providerOrderId: string;
          liveGatewayConfigured: boolean;
        };
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
          customerEmail,
          shippingMethod,
          paymentMethod,
          couponCode: appliedCoupon?.code,
          shippingAddress,
          billingAddress,
          notes,
        }),
      });

      const hydratedOrder: Order = { ...res.order, items: res.items };

      if (paymentMethod === 'cod') {
        setConfirmedOrder(hydratedOrder);
        onOrderCompleted();
        onToast(`Order ${hydratedOrder.orderNumber} confirmed!`, 'success');
      } else {
        setPendingPayment({
          order: hydratedOrder,
          provider: paymentMethod,
          providerOrderId: res.payment.providerOrderId,
          liveConfigured: res.payment.liveGatewayConfigured,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async (succeed: boolean) => {
    if (!pendingPayment) return;
    setVerifying(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: pendingPayment.order.orderNumber,
          provider: pendingPayment.provider,
          providerOrderId: pendingPayment.providerOrderId,
          simulateSuccess: succeed,
        }),
      });
      setConfirmedOrder({ ...res.order, items: pendingPayment.order.items });
      setPendingPayment(null);
      onOrderCompleted();
      onToast(`Payment verified. Order ${res.order.orderNumber} confirmed.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Payment failed.', 'error');
      setPendingPayment(null);
      setError('Payment was declined or cancelled. Please verify your payment method and try again.');
    } finally {
      setVerifying(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="p-8 sm:p-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-sm font-medium mb-2">
                <CheckCircle2 className="w-4 h-4" />
                Order confirmed
              </div>
              <h1 className="font-display font-semibold text-2xl sm:text-3xl text-[#111111] dark:text-white">
                Thank you, {confirmedOrder.customerName.split(' ')[0]}
              </h1>
              <p className="text-sm text-zinc-500 mt-1 font-mono">
                Order {confirmedOrder.orderNumber} · {confirmedOrder.paymentMethod.toUpperCase()} ({confirmedOrder.paymentStatus})
              </p>
            </div>

            <button
              type="button"
              onClick={() => printInvoice(confirmedOrder)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Download invoice
            </button>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {(confirmedOrder.items || []).map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <MediaImage src={item.imageUrl} alt={item.productName} className="w-12 h-10 object-cover rounded bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.productName}</div>
                    <div className="text-xs text-zinc-500">{item.variantLabel} · Qty {item.quantity}</div>
                  </div>
                </div>
                <span className="font-mono tabular-nums shrink-0">{formatMoney(item.totalCents, currency)}</span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-sm">
            <div className="flex justify-between text-zinc-500"><span>Subtotal</span><span className="font-mono tabular-nums">{formatMoney(confirmedOrder.subtotalCents, currency)}</span></div>
            {confirmedOrder.discountCents > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Discount</span><span className="font-mono tabular-nums">-{formatMoney(confirmedOrder.discountCents, currency)}</span></div>
            )}
            <div className="flex justify-between text-zinc-500"><span>Shipping</span><span className="font-mono tabular-nums">{confirmedOrder.shippingCents === 0 ? 'Free' : formatMoney(confirmedOrder.shippingCents, currency)}</span></div>
            <div className="flex justify-between text-zinc-500"><span>Tax</span><span className="font-mono tabular-nums">{formatMoney(confirmedOrder.taxCents, currency)}</span></div>
            <div className="flex justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 font-semibold text-base"><span>Total</span><span className="font-mono tabular-nums">{formatMoney(confirmedOrder.totalCents, currency)}</span></div>
          </div>

          <div className="pt-4 flex flex-wrap gap-3">
            {user && (
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
              >
                Track order
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer"
            >
              Continue shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display font-semibold text-2xl">Your bag is empty</h1>
        <p className="text-sm text-zinc-500 mt-2">Add products to proceed with checkout.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
        >
          Explore catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <h1 className="font-display font-semibold text-3xl tracking-tight mb-8">Checkout</h1>

      <form onSubmit={handlePlaceOrder} className="grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-8">
          {/* Contact */}
          <section className="space-y-4">
            <h2 className="font-display font-semibold text-base border-b border-zinc-200 dark:border-zinc-800 pb-2">
              1. Contact Information
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Email address</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none"
                />
              </div>
            </div>
          </section>

          {/* Shipping */}
          <section className="space-y-4">
            <h2 className="font-display font-semibold text-base border-b border-zinc-200 dark:border-zinc-800 pb-2">
              2. Shipping Address
            </h2>

            {savedAddresses.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setFullName(addr.fullName);
                      setPhone(addr.phone);
                      setLine1(addr.line1);
                      setLine2(addr.line2 || '');
                      setCity(addr.city);
                      setState(addr.state);
                      setPostalCode(addr.postalCode);
                      setCountry(addr.country);
                    }}
                    className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Use {addr.label}: {addr.city}
                  </button>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Full name</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Address line 1</label>
                <input required value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Street address, apartment, or suite" className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Address line 2 (optional)</label>
                <input value={line2} onChange={(e) => setLine2(e.target.value)} placeholder="Landmark, floor" className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City</label>
                <input required value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State / Province</label>
                <input required value={state} onChange={(e) => setState(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Postal code</label>
                <input required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Country</label>
                <input required value={country} onChange={(e) => setCountry(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={sameAsBilling}
                onChange={(e) => setSameAsBilling(e.target.checked)}
                className="accent-[#111111] dark:accent-white"
              />
              Billing address is the same as shipping address
            </label>

            {!sameAsBilling && (
              <div className="grid sm:grid-cols-2 gap-4 pt-2">
                <div className="sm:col-span-2">
                  <input required placeholder="Billing street address" value={billLine1} onChange={(e) => setBillLine1(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
                </div>
                <input required placeholder="City" value={billCity} onChange={(e) => setBillCity(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
                <input required placeholder="State" value={billState} onChange={(e) => setBillState(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
                <input required placeholder="Postal code" value={billPostal} onChange={(e) => setBillPostal(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
                <input required placeholder="Country" value={billCountry} onChange={(e) => setBillCountry(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none" />
              </div>
            )}
          </section>

          {/* Delivery Option */}
          <section className="space-y-3">
            <h2 className="font-display font-semibold text-base border-b border-zinc-200 dark:border-zinc-800 pb-2">
              3. Delivery Option
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShippingMethod('standard')}
                className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${
                  shippingMethod === 'standard'
                    ? 'border-[#111111] dark:border-white bg-zinc-50 dark:bg-zinc-900'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="flex justify-between text-sm font-medium">
                  <span>Standard Delivery</span>
                  <span className="font-mono tabular-nums">{discounted >= 25000 ? 'Free' : formatMoney(1500, currency)}</span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">3–5 business days</p>
              </button>
              <button
                type="button"
                onClick={() => setShippingMethod('express')}
                className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${
                  shippingMethod === 'express'
                    ? 'border-[#111111] dark:border-white bg-zinc-50 dark:bg-zinc-900'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="flex justify-between text-sm font-medium">
                  <span>Express Air Courier</span>
                  <span className="font-mono tabular-nums">{formatMoney(2500, currency)}</span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">1–2 business days with priority handling</p>
              </button>
            </div>
          </section>

          {/* Payment Method */}
          <section className="space-y-3">
            <h2 className="font-display font-semibold text-base border-b border-zinc-200 dark:border-zinc-800 pb-2">
              4. Payment Method
            </h2>
            <div className="space-y-2.5">
              {(
                [
                  {
                    id: 'razorpay',
                    title: 'Razorpay (India · UPI, Cards, Netbanking)',
                    desc: 'Instant verification through secure server HMAC signature validation.',
                    icon: Wallet,
                  },
                  {
                    id: 'stripe',
                    title: 'Stripe (International Cards & Apple Pay)',
                    desc: 'Global encrypted checkout. Card details are never stored on our servers.',
                    icon: CreditCard,
                  },
                  {
                    id: 'cod',
                    title: 'Cash on Delivery (COD)',
                    desc: 'Pay in cash or UPI upon delivery at your doorstep.',
                    icon: Truck,
                  },
                ] as const
              ).map((pm) => {
                const Icon = pm.icon;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`w-full p-4 rounded-lg border text-left flex items-start gap-3.5 transition-colors cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'border-[#111111] dark:border-white bg-zinc-50 dark:bg-zinc-900'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Icon className="w-5 h-5 mt-0.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
                    <div>
                      <div className="text-sm font-medium">{pm.title}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">{pm.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions (optional)"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none mt-2"
            />
          </section>

          {error && (
            <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* Sticky Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-5">
          <h2 className="font-display font-semibold text-lg">Order Summary</h2>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-72 overflow-y-auto pr-1">
            {items.map((item) => (
              <div key={`${item.productId}-${item.variantId ?? 'std'}`} className="py-3 flex gap-3">
                <MediaImage src={item.imageUrl} alt={item.productName} className="w-16 h-12 object-cover rounded bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{item.productName}</div>
                  <div className="text-xs text-zinc-500">{item.variantLabel} · Qty {item.quantity}</div>
                </div>
                <span className="text-sm font-mono tabular-nums shrink-0">
                  {formatMoney(item.unitPriceCents * item.quantity, currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code (e.g. WELCOME15)"
                className="flex-1 px-3 py-2 text-xs font-mono uppercase rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
              />
              <button
                type="button"
                onClick={applyCoupon}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Apply
              </button>
            </div>
            {couponError && <p className="text-xs text-red-600">{couponError}</p>}
            {appliedCoupon && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Applied {appliedCoupon.code} (-{formatMoney(appliedCoupon.discountCents, currency)})
              </p>
            )}
          </div>

          <div className="space-y-2 text-sm pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex justify-between text-zinc-500"><span>Subtotal</span><span className="font-mono tabular-nums">{formatMoney(subtotalCents, currency)}</span></div>
            {discountCents > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>Discount</span><span className="font-mono tabular-nums">-{formatMoney(discountCents, currency)}</span></div>
            )}
            <div className="flex justify-between text-zinc-500"><span>Shipping</span><span className="font-mono tabular-nums">{shippingCents === 0 ? 'Free' : formatMoney(shippingCents, currency)}</span></div>
            <div className="flex justify-between text-zinc-500"><span>Tax (8%)</span><span className="font-mono tabular-nums">{formatMoney(taxCents, currency)}</span></div>
            <div className="flex justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800 font-semibold text-base">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatMoney(totalCents, currency)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Preparing order...'
              : paymentMethod === 'cod'
                ? `Place COD order · ${formatMoney(totalCents, currency)}`
                : `Continue to ${paymentMethod === 'razorpay' ? 'Razorpay' : 'Stripe'} · ${formatMoney(totalCents, currency)}`}
          </button>

          <p className="text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Server-side price calculation &amp; verified checkout
          </p>
        </aside>
      </form>

      {/* Gateway Payment Verification Modal */}
      {pendingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
          <div className="relative w-full max-w-md bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-7 space-y-5 shadow-2xl">
            <div>
              <p className="text-xs font-mono text-zinc-500">
                {pendingPayment.provider.toUpperCase()} Secure Checkout
              </p>
              <h3 className="font-display font-semibold text-xl mt-1">
                Complete Payment · {formatMoney(pendingPayment.order.totalCents, currency)}
              </h3>
              <p className="text-xs text-zinc-500 mt-1 font-mono">
                Order {pendingPayment.order.orderNumber} · Ref {pendingPayment.providerOrderId}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {pendingPayment.liveConfigured
                ? 'Your live payment gateway credentials are active. Complete verification below.'
                : 'Sandbox verification mode is active because live gateway secret keys are not set in environment variables. Test payment success or decline below.'}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerifyPayment(true)}
                className="w-full py-3 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {verifying ? 'Verifying...' : 'Confirm & Complete Payment'}
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerifyPayment(false)}
                className="w-full py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Simulate Payment Failure
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
