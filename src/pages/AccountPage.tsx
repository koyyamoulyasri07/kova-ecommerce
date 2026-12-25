import { useEffect, useState } from 'react';
import { Bell, LogOut, MapPin, Package, Printer, Shield, Trash2, User } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  ORDER_FLOW_STEPS,
  ORDER_STATUS_LABEL,
  formatDate,
  formatMoney,
  printInvoice,
} from '../lib/format.ts';
import type {
  Address,
  NotificationItem,
  Order,
  Product,
  UserProfile,
} from '../types.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface AccountPageProps {
  initialTab?: 'orders' | 'profile' | 'addresses' | 'wishlist' | 'notifications';
  user: UserProfile | null;
  currency: 'USD' | 'INR';
  wishlistIds: Set<number>;
  compareIds: Set<number>;
  navigate: (to: string) => void;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
  onOpenAuth: () => void;
  onAddToCart: (product: Product) => void;
  onToggleWishlist: (productId: number) => void;
  onToggleCompare: (product: Product) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export function AccountPage({
  initialTab = 'orders',
  user,
  currency,
  wishlistIds,
  compareIds,
  navigate,
  onUserUpdated,
  onLogout,
  onOpenAuth,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onToast,
}: AccountPageProps) {
  const [tab, setTab] = useState(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Profile form
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Address form
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    isDefault: true,
  });

  // Return modal
  const [returnTarget, setReturnTarget] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnType, setReturnType] = useState<'return' | 'refund'>('return');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone || '');
    setAddrForm((f) => ({ ...f, fullName: f.fullName || user.name, phone: f.phone || user.phone || '' }));
    loadData();
  }, [user, wishlistIds.size]);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [oRes, aRes, wRes, nRes] = await Promise.all([
        apiFetch<{ orders: Order[] }>('/api/orders', { requireToken: true }),
        apiFetch<{ addresses: Address[] }>('/api/addresses', { requireToken: true }),
        apiFetch<{ items: Product[] }>('/api/wishlist', { requireToken: true }),
        apiFetch<{ notifications: NotificationItem[] }>('/api/auth/notifications', { requireToken: true }),
      ]);
      setOrders(oRes.orders || []);
      setAddresses(aRes.addresses || []);
      setWishlistProducts(wRes.items || []);
      setNotifications(nRes.notifications || []);
    } catch {
      // Quiet fallback if partial error
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display font-semibold text-2xl">
          {tab === 'wishlist' ? 'Your saved wishlist' : 'Sign in to view your account'}
        </h1>
        <p className="text-sm text-zinc-500">
          Track orders, manage saved delivery addresses, request returns, and sync your wishlist across devices.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-2.5 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium cursor-pointer"
        >
          Sign in or register
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        requireToken: true,
        body: JSON.stringify({ name, phone }),
      });
      onUserUpdated(res.user);
      onToast('Profile updated.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        requireToken: true,
        body: JSON.stringify({ currentPassword: currentPassword || undefined, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      onToast(res.message, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Password update failed.', 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/addresses', {
        method: 'POST',
        requireToken: true,
        body: JSON.stringify(addrForm),
      });
      setAddrForm({ ...addrForm, line1: '', line2: '', city: '', state: '', postalCode: '' });
      onToast('Address saved.', 'success');
      loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save address.', 'error');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await apiFetch(`/api/addresses/${id}`, { method: 'DELETE', requireToken: true });
    setAddresses((prev) => prev.filter((a) => a.id !== id));
    onToast('Address removed.', 'success');
  };

  const handleCancelOrder = async (orderId: number) => {
    try {
      await apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST', requireToken: true });
      onToast('Order cancelled.', 'success');
      loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to cancel order.', 'error');
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    try {
      await apiFetch(`/api/orders/${returnTarget.id}/returns`, {
        method: 'POST',
        requireToken: true,
        body: JSON.stringify({ type: returnType, reason: returnReason }),
      });
      setReturnTarget(null);
      setReturnReason('');
      onToast('Return request submitted.', 'success');
      loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit request.', 'error');
    }
  };

  const markAllRead = async () => {
    await apiFetch('/api/auth/notifications/read-all', { method: 'POST', requireToken: true });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="font-display font-semibold text-3xl tracking-tight">
            {user.name || 'My Account'}
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            {user.email} · {user.role === 'admin' ? 'Administrator' : 'Member'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 py-4 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
        {(
          [
            { id: 'orders', label: 'Orders', icon: Package },
            { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: User },
            { id: 'addresses', label: 'Addresses', icon: MapPin },
            { id: 'profile', label: 'Profile & Security', icon: User },
            { id: 'notifications', label: `Updates${unreadCount ? ` (${unreadCount})` : ''}`, icon: Bell },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-[#111111] dark:bg-white text-white dark:text-[#111111]'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'orders' && (
          <div className="space-y-6">
            {loading && orders.length === 0 ? (
              <p className="text-sm text-zinc-500">Loading order history...</p>
            ) : orders.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm text-zinc-500">You have not placed any orders yet.</p>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="mt-4 px-5 py-2.5 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
                >
                  Start shopping
                </button>
              </div>
            ) : (
              orders.map((order) => {
                const stepIdx = ORDER_FLOW_STEPS.indexOf(order.status);
                const canCancel = ['pending', 'confirmed', 'processing'].includes(order.status);
                const canReturn = ['delivered'].includes(order.status);
                return (
                  <article key={order.id} className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="font-mono text-sm font-semibold">{order.orderNumber}</div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          {formatDate(order.createdAt)} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                          {order.trackingNumber ? ` · Tracking ${order.trackingNumber}` : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">{ORDER_STATUS_LABEL[order.status] || order.status}</div>
                        <div className="font-mono text-sm tabular-nums text-zinc-600 dark:text-zinc-300">
                          {formatMoney(order.totalCents, currency)}
                        </div>
                      </div>
                    </div>

                    {/* Visual Progress Tracker */}
                    {stepIdx >= 0 && (
                      <div className="grid grid-cols-6 gap-1.5 pt-2">
                        {ORDER_FLOW_STEPS.map((st, idx) => (
                          <div key={st} className="space-y-1.5">
                            <div
                              className={`h-1 rounded-full ${
                                idx <= stepIdx
                                  ? 'bg-[#111111] dark:bg-white'
                                  : 'bg-zinc-200 dark:bg-zinc-800'
                              }`}
                            />
                            <div className="hidden sm:block text-[10px] text-zinc-500 truncate">
                              {ORDER_STATUS_LABEL[st]}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border-t border-zinc-100 dark:border-zinc-800 pt-2">
                      {(order.items || []).map((item, idx) => (
                        <div key={idx} className="py-2.5 flex items-center justify-between text-sm">
                          <span className="truncate">
                            {item.productName}{' '}
                            <span className="text-zinc-500 text-xs">({item.variantLabel} × {item.quantity})</span>
                          </span>
                          <span className="font-mono tabular-nums shrink-0">{formatMoney(item.totalCents, currency)}</span>
                        </div>
                      ))}
                    </div>

                    {(order.returns || []).length > 0 && (
                      <div className="text-xs text-zinc-500 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 rounded-lg">
                        Return request: {order.returns![0].type} · Status: {order.returns![0].status}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => printInvoice(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Invoice
                      </button>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order.id)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          Cancel order
                        </button>
                      )}
                      {canReturn && (
                        <button
                          type="button"
                          onClick={() => setReturnTarget(order)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          Request return / refund
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {tab === 'wishlist' && (
          <div>
            {wishlistProducts.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm text-zinc-500">Your wishlist is empty.</p>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="mt-4 px-5 py-2.5 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
                >
                  Browse objects
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {wishlistProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    currency={currency}
                    isWishlisted={wishlistIds.has(p.id)}
                    isCompared={compareIds.has(p.id)}
                    onOpenProduct={(slug) => navigate(`/product/${slug}`)}
                    onAddToCart={onAddToCart}
                    onToggleWishlist={onToggleWishlist}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'addresses' && (
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-display font-semibold text-lg">Saved Addresses</h2>
              {addresses.length === 0 ? (
                <p className="text-sm text-zinc-500">No saved addresses yet.</p>
              ) : (
                addresses.map((addr) => (
                  <div key={addr.id} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] flex justify-between gap-4">
                    <div className="text-sm space-y-0.5">
                      <div className="font-medium">
                        {addr.label} {addr.isDefault && <span className="text-xs text-zinc-500 font-normal">· Default</span>}
                      </div>
                      <div>{addr.fullName} · {addr.phone}</div>
                      <div className="text-zinc-500">{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</div>
                      <div className="text-zinc-500">{addr.city}, {addr.state} {addr.postalCode}, {addr.country}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                      className="text-zinc-400 hover:text-red-600 self-start cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddAddress} className="lg:col-span-6 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3.5 h-fit">
              <h2 className="font-display font-semibold text-lg">Add Delivery Address</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <input required placeholder="Label (Home, Studio)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="Full name" value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="Phone" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="sm:col-span-2 px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="Address line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="sm:col-span-2 px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="Postal code" value={addrForm.postalCode} onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input required placeholder="Country" value={addrForm.country} onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value })} className="px-3.5 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
              </div>
              <button type="submit" className="px-5 py-2.5 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                Save address
              </button>
            </form>
          </div>
        )}

        {tab === 'profile' && (
          <div className="grid lg:grid-cols-2 gap-8">
            <form onSubmit={handleSaveProfile} className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-4">
              <h2 className="font-display font-semibold text-lg">Personal Details</h2>
              <div>
                <label className="block text-xs font-medium mb-1">Full name</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone number</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
              </div>
              <button type="submit" className="px-5 py-2.5 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                Save profile
              </button>
            </form>

            <form onSubmit={handleChangePassword} className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-4">
              <h2 className="font-display font-semibold text-lg">Change Password</h2>
              <div>
                <label className="block text-xs font-medium mb-1">Current password (if previously set)</label>
                <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">New password (min 8 characters)</label>
                <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
              </div>
              <button type="submit" className="px-5 py-2.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer">
                Update password
              </button>
            </form>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-lg">Order &amp; Account Updates</h2>
              {unreadCount > 0 && (
                <button type="button" onClick={markAllRead} className="text-xs underline underline-offset-4 cursor-pointer">
                  Mark all read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-zinc-500">No updates yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-[#121214]">
                {notifications.map((n) => (
                  <div key={n.id} className="p-4 flex justify-between gap-4">
                    <div>
                      <div className={`text-sm ${n.isRead ? 'font-normal' : 'font-semibold'}`}>{n.title}</div>
                      <p className="text-xs text-zinc-500 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] font-mono text-zinc-400 shrink-0">{formatDate(n.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Return/Refund Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setReturnTarget(null)} />
          <form onSubmit={handleReturnSubmit} className="relative w-full max-w-md bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display font-semibold text-lg">Request return or refund</h3>
            <p className="text-xs text-zinc-500 font-mono">{returnTarget.orderNumber}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setReturnType('return')} className={`flex-1 py-2 text-xs rounded-lg border cursor-pointer ${returnType === 'return' ? 'border-[#111111] dark:border-white bg-zinc-100 dark:bg-zinc-800' : 'border-zinc-200 dark:border-zinc-700'}`}>Return Item</button>
              <button type="button" onClick={() => setReturnType('refund')} className={`flex-1 py-2 text-xs rounded-lg border cursor-pointer ${returnType === 'refund' ? 'border-[#111111] dark:border-white bg-zinc-100 dark:bg-zinc-800' : 'border-zinc-200 dark:border-zinc-700'}`}>Refund</button>
            </div>
            <textarea
              required
              minLength={5}
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Briefly describe the reason..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnTarget(null)} className="px-4 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">Submit request</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
