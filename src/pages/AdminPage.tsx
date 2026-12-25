import { useEffect, useState } from 'react';
import {
  BarChart3,
  Edit3,
  Megaphone,
  Package,
  Plus,
  Printer,
  ShoppingCart,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api.ts';
import {
  ORDER_STATUS_LABEL,
  formatDate,
  formatMoney,
  printInvoice,
} from '../lib/format.ts';
import type {
  Category,
  Order,
  Product,
  ReturnRequest,
  StoreSettings,
  UserProfile,
} from '../types.ts';
import { MediaImage } from '../components/MediaImage.tsx';

interface AdminPageProps {
  user: UserProfile | null;
  categories: Category[];
  currency: 'USD' | 'INR';
  navigate: (to: string) => void;
  onCatalogChanged: () => void;
  onOpenAuth: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type AdminTab = 'overview' | 'products' | 'orders' | 'customers' | 'marketing';

interface OverviewData {
  stats: {
    totalRevenueCents: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
    pendingOrders: number;
    pendingReturns: number;
    lowStockCount: number;
    avgOrderValueCents: number;
  };
  salesSeries: Array<{ label: string; revenue: number; orders: number }>;
  topProducts: Array<{ productName: string; units: number; revenueCents: number; imageUrl: string }>;
  statusCounts: Record<string, number>;
  recentOrders: Order[];
}

interface AdminCustomer {
  id: number;
  email: string;
  name: string;
  phone: string;
  role: string;
  isBlocked: boolean;
  orderCount: number;
  totalSpentCents: number;
  createdAt: string;
}

interface Coupon {
  id: number;
  code: string;
  description: string;
  discountType: string;
  discountValue: number;
  minSubtotalCents: number;
  usedCount: number;
  isActive: boolean;
}

const IMAGE_PRESETS = [
  { label: 'Headphones', url: '/src/assets/images/product_audio_headphones_1798187840466.jpg' },
  { label: 'Sneaker', url: '/src/assets/images/product_footwear_runner_1798187841113.jpg' },
  { label: 'Watch', url: '/src/assets/images/product_watch_chronograph_1798187840828.jpg' },
  { label: 'Weekender', url: '/src/assets/images/product_bag_weekender_1798187840713.jpg' },
  { label: 'Desk Lamp', url: '/src/assets/images/product_lamp_desk_1798187841605.jpg' },
];

export function AdminPage({
  user,
  categories,
  currency,
  navigate,
  onCatalogChanged,
  onOpenAuth,
  onToast,
}: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [marketing, setMarketing] = useState<{
    subscribers: Array<{ id: number; email: string; createdAt: string }>;
    messages: Array<{ id: number; name: string; email: string; subject: string; message: string; createdAt: string }>;
    questions: Array<{ id: number; authorName: string; question: string; answer: string | null; createdAt: string }>;
    settings: StoreSettings;
  } | null>(null);

  // Product Form
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [pForm, setPForm] = useState({
    name: '',
    sku: '',
    subtitle: '',
    description: '',
    categoryId: String(categories[0]?.id || 1),
    priceDollars: '',
    compareDollars: '',
    stock: '20',
    imageUrl: IMAGE_PRESETS[0].url,
    isFeatured: false,
    isTrending: false,
    isBestSeller: false,
    isNewArrival: true,
  });

  // Category Form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Coupon Form
  const [cForm, setCForm] = useState({
    code: '',
    description: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: '15',
    minSubtotalDollars: '50',
  });

  // CMS forms
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [announceText, setAnnounceText] = useState('');
  const [announceEnabled, setAnnounceEnabled] = useState(true);
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    loadAll();
  }, [user, tab]);

  useEffect(() => {
    if (categories[0] && !pForm.categoryId) {
      setPForm((f) => ({ ...f, categoryId: String(categories[0].id) }));
    }
  }, [categories]);

  const loadAll = async () => {
    try {
      if (tab === 'overview') {
        const res = await apiFetch<OverviewData>('/api/admin/overview', { requireToken: true });
        setOverview(res);
      } else if (tab === 'products') {
        const res = await apiFetch<{ products: Product[] }>('/api/admin/products', { requireToken: true });
        setProducts(res.products || []);
      } else if (tab === 'orders') {
        const [oRes, rRes] = await Promise.all([
          apiFetch<{ orders: Order[] }>('/api/admin/orders', { requireToken: true }),
          apiFetch<{ returns: ReturnRequest[] }>('/api/admin/returns', { requireToken: true }),
        ]);
        setOrders(oRes.orders || []);
        setReturns(rRes.returns || []);
      } else if (tab === 'customers') {
        const res = await apiFetch<{ customers: AdminCustomer[] }>('/api/admin/customers', { requireToken: true });
        setCustomers(res.customers || []);
      } else if (tab === 'marketing') {
        const [cpRes, mkRes] = await Promise.all([
          apiFetch<{ coupons: Coupon[] }>('/api/admin/coupons', { requireToken: true }),
          apiFetch<NonNullable<typeof marketing>>('/api/admin/marketing', { requireToken: true }),
        ]);
        setCoupons(cpRes.coupons || []);
        setMarketing(mkRes);
        setHeroTitle(mkRes.settings?.hero?.title || '');
        setHeroSubtitle(mkRes.settings?.hero?.subtitle || '');
        setAnnounceText(mkRes.settings?.announcement?.text || '');
        setAnnounceEnabled(mkRes.settings?.announcement?.enabled ?? true);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load admin data.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display font-semibold text-2xl">Admin Sign-In Required</h1>
        <p className="text-sm text-zinc-500">Sign in with your administrator account to manage inventory, orders, and storefront settings.</p>
        <button type="button" onClick={onOpenAuth} className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
          Sign in
        </button>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display font-semibold text-2xl">Access Restricted</h1>
        <p className="text-sm text-zinc-500">This workspace is restricted to KOVA administrators.</p>
        <button type="button" onClick={() => navigate('/')} className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
          Return to storefront
        </button>
      </div>
    );
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: pForm.name,
      sku: pForm.sku,
      subtitle: pForm.subtitle,
      description: pForm.description,
      categoryId: Number(pForm.categoryId || categories[0]?.id || 1),
      priceCents: Math.round(Number(pForm.priceDollars) * 100),
      compareAtPriceCents: pForm.compareDollars ? Math.round(Number(pForm.compareDollars) * 100) : null,
      stock: Number(pForm.stock),
      imageUrl: pForm.imageUrl,
      isFeatured: pForm.isFeatured,
      isTrending: pForm.isTrending,
      isBestSeller: pForm.isBestSeller,
      isNewArrival: pForm.isNewArrival,
    };

    try {
      if (editingProductId) {
        await apiFetch(`/api/admin/products/${editingProductId}`, {
          method: 'PATCH',
          requireToken: true,
          body: JSON.stringify(payload),
        });
        onToast('Product updated.', 'success');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          requireToken: true,
          body: JSON.stringify(payload),
        });
        onToast('Product published to storefront.', 'success');
      }
      setEditingProductId(null);
      setPForm({
        name: '',
        sku: '',
        subtitle: '',
        description: '',
        categoryId: String(categories[0]?.id || 1),
        priceDollars: '',
        compareDollars: '',
        stock: '20',
        imageUrl: IMAGE_PRESETS[0].url,
        isFeatured: false,
        isTrending: false,
        isBestSeller: false,
        isNewArrival: true,
      });
      loadAll();
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save product.', 'error');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE', requireToken: true });
    onToast('Product removed.', 'success');
    loadAll();
    onCatalogChanged();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        requireToken: true,
        body: JSON.stringify({ name: catName, description: catDesc }),
      });
      setCatName('');
      setCatDesc('');
      onToast('Category created.', 'success');
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add category.', 'error');
    }
  };

  const handleUpdateOrder = async (
    orderId: number,
    patch: { status?: string; paymentStatus?: string; trackingNumber?: string },
  ) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        requireToken: true,
        body: JSON.stringify(patch),
      });
      onToast('Order updated.', 'success');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update order.', 'error');
    }
  };

  const handleUpdateReturn = async (id: number, status: string) => {
    await apiFetch(`/api/admin/returns/${id}`, {
      method: 'PATCH',
      requireToken: true,
      body: JSON.stringify({ status }),
    });
    onToast(`Return marked ${status}.`, 'success');
    loadAll();
  };

  const handleToggleBlockCustomer = async (cust: AdminCustomer) => {
    await apiFetch(`/api/admin/customers/${cust.id}`, {
      method: 'PATCH',
      requireToken: true,
      body: JSON.stringify({ isBlocked: !cust.isBlocked }),
    });
    onToast(cust.isBlocked ? 'Customer unblocked.' : 'Customer blocked.', 'success');
    loadAll();
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/coupons', {
        method: 'POST',
        requireToken: true,
        body: JSON.stringify({
          code: cForm.code,
          description: cForm.description,
          discountType: cForm.discountType,
          discountValue:
            cForm.discountType === 'fixed'
              ? Math.round(Number(cForm.discountValue) * 100)
              : Number(cForm.discountValue),
          minSubtotalCents: Math.round(Number(cForm.minSubtotalDollars || 0) * 100),
        }),
      });
      setCForm({ code: '', description: '', discountType: 'percent', discountValue: '15', minSubtotalDollars: '50' });
      onToast('Coupon created.', 'success');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create coupon.', 'error');
    }
  };

  const handleSaveHero = async () => {
    await apiFetch('/api/admin/settings/hero', {
      method: 'PATCH',
      requireToken: true,
      body: JSON.stringify({
        value: {
          ...(marketing?.settings?.hero || {}),
          title: heroTitle,
          subtitle: heroSubtitle,
        },
      }),
    });
    await apiFetch('/api/admin/settings/announcement', {
      method: 'PATCH',
      requireToken: true,
      body: JSON.stringify({
        value: {
          enabled: announceEnabled,
          text: announceText,
          linkText: 'Shop collection',
        },
      }),
    });
    onToast('Homepage banner saved.', 'success');
    onCatalogChanged();
  };

  const handleAnswerQuestion = async (id: number) => {
    const answer = (answerDrafts[id] || '').trim();
    if (!answer) return;
    await apiFetch(`/api/admin/questions/${id}`, {
      method: 'PATCH',
      requireToken: true,
      body: JSON.stringify({ answer }),
    });
    onToast('Answer published.', 'success');
    loadAll();
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'orders', label: 'Orders & Returns', icon: ShoppingCart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'marketing', label: 'Marketing & CMS', icon: Megaphone },
  ];

  const statusChartData = overview
    ? Object.entries(overview.statusCounts).map(([name, value]) => ({
        name: ORDER_STATUS_LABEL[name] || name,
        count: value,
      }))
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <p className="text-xs font-mono text-zinc-500">Store Operations</p>
          <h1 className="font-display font-semibold text-3xl tracking-tight mt-1">Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-white dark:bg-zinc-800 text-[#111111] dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8">
        {/* OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Revenue', value: formatMoney(overview.stats.totalRevenueCents, currency), sub: `AOV ${formatMoney(overview.stats.avgOrderValueCents, currency)}` },
                { label: 'Total Orders', value: String(overview.stats.totalOrders), sub: `${overview.stats.pendingOrders} pending / processing` },
                { label: 'Customers', value: String(overview.stats.totalCustomers), sub: `${overview.stats.pendingReturns} open returns` },
                { label: 'Catalog Products', value: String(overview.stats.totalProducts), sub: `${overview.stats.lowStockCount} low stock` },
              ].map((kpi) => (
                <div key={kpi.label} className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
                  <div className="text-xs text-zinc-500">{kpi.label}</div>
                  <div className="mt-2 font-mono font-semibold text-2xl tabular-nums">{kpi.value}</div>
                  <div className="mt-1 text-xs text-zinc-500">{kpi.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
                <h2 className="font-display font-semibold text-base mb-5">Revenue Trend ($)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={overview.salesSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" strokeOpacity={0.3} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="revenue" stroke="#18181b" fill="#71717a" fillOpacity={0.18} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
                <h2 className="font-display font-semibold text-base mb-5">Orders by Status</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" strokeOpacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#27272a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
                <h2 className="font-display font-semibold text-base mb-4">Top-Selling Products</h2>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {overview.topProducts.map((tp) => (
                    <div key={tp.productName} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <MediaImage src={tp.imageUrl} alt={tp.productName} className="w-10 h-8 rounded object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{tp.productName}</div>
                          <div className="text-xs text-zinc-500 font-mono tabular-nums">{tp.units} units sold</div>
                        </div>
                      </div>
                      <span className="font-mono text-sm tabular-nums shrink-0">{formatMoney(tp.revenueCents, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] overflow-x-auto">
                <h2 className="font-display font-semibold text-base mb-4">Recent Orders</h2>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                      <th className="pb-2 pr-3">Order</th>
                      <th className="pb-2 pr-3">Customer</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {overview.recentOrders.map((ro) => (
                      <tr key={ro.id}>
                        <td className="py-2.5 pr-3 font-mono text-xs">{ro.orderNumber}</td>
                        <td className="py-2.5 pr-3">{ro.customerName}</td>
                        <td className="py-2.5 pr-3 text-xs text-zinc-600 dark:text-zinc-400">{ORDER_STATUS_LABEL[ro.status] || ro.status}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formatMoney(ro.totalCents, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PRODUCTS & CATEGORIES */}
        {tab === 'products' && (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-6">
              <form onSubmit={handleSaveProduct} className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  {editingProductId ? 'Edit Product' : 'Add Product'}
                </h2>
                <input required placeholder="Product name" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="SKU (e.g. KV-99)" value={pForm.sku} onChange={(e) => setPForm({ ...pForm, sku: e.target.value })} className="px-3 py-2 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                  <select value={pForm.categoryId} onChange={(e) => setPForm({ ...pForm, categoryId: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 outline-none">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <input placeholder="Short subtitle" value={pForm.subtitle} onChange={(e) => setPForm({ ...pForm, subtitle: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <textarea rows={2} placeholder="Description" value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <div className="grid grid-cols-3 gap-2">
                  <input required type="number" step="0.01" placeholder="Price $" value={pForm.priceDollars} onChange={(e) => setPForm({ ...pForm, priceDollars: e.target.value })} className="px-3 py-2 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                  <input type="number" step="0.01" placeholder="Sale Orig $" value={pForm.compareDollars} onChange={(e) => setPForm({ ...pForm, compareDollars: e.target.value })} className="px-3 py-2 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                  <input required type="number" placeholder="Stock" value={pForm.stock} onChange={(e) => setPForm({ ...pForm, stock: e.target.value })} className="px-3 py-2 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                </div>
                <div className="space-y-1.5">
                  <input placeholder="Image URL" value={pForm.imageUrl} onChange={(e) => setPForm({ ...pForm, imageUrl: e.target.value })} className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                  <div className="flex flex-wrap gap-1">
                    {IMAGE_PRESETS.map((preset) => (
                      <button key={preset.label} type="button" onClick={() => setPForm({ ...pForm, imageUrl: preset.url })} className="px-2 py-0.5 text-[11px] rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={pForm.isFeatured} onChange={(e) => setPForm({ ...pForm, isFeatured: e.target.checked })} /> Featured</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={pForm.isTrending} onChange={(e) => setPForm({ ...pForm, isTrending: e.target.checked })} /> Trending</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={pForm.isBestSeller} onChange={(e) => setPForm({ ...pForm, isBestSeller: e.target.checked })} /> Best Seller</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={pForm.isNewArrival} onChange={(e) => setPForm({ ...pForm, isNewArrival: e.target.checked })} /> New Arrival</label>
                </div>
                <div className="flex gap-2">
                  <button type="submit" className="flex-1 py-2.5 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                    {editingProductId ? 'Save changes' : 'Publish product'}
                  </button>
                  {editingProductId && (
                    <button type="button" onClick={() => setEditingProductId(null)} className="px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer">
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <form onSubmit={handleCreateCategory} className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base">Add Category</h2>
                <input required placeholder="Category name" value={catName} onChange={(e) => setCatName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input placeholder="Short description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer">
                  Create category
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] overflow-x-auto">
              <h2 className="font-display font-semibold text-base mb-4">Inventory ({products.length})</h2>
              <table className="w-full text-sm min-w-[600px]">
                <thead>
                  <tr className="text-left text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <th className="pb-2 pr-3">Product</th>
                    <th className="pb-2 pr-3">SKU</th>
                    <th className="pb-2 pr-3">Price</th>
                    <th className="pb-2 pr-3">Stock</th>
                    <th className="pb-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <MediaImage src={p.images[0]?.url} alt={p.name} className="w-12 h-9 rounded object-cover bg-zinc-100 dark:bg-zinc-800 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium truncate max-w-[200px]">{p.name}</div>
                            <div className="text-xs text-zinc-500">{p.category?.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs">{p.sku}</td>
                      <td className="py-3 pr-3 font-mono tabular-nums">{formatMoney(p.priceCents, currency)}</td>
                      <td className="py-3 pr-3 font-mono tabular-nums">{p.stock}</td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(p.id);
                            setPForm({
                              name: p.name,
                              sku: p.sku,
                              subtitle: p.subtitle,
                              description: p.description,
                              categoryId: String(p.categoryId),
                              priceDollars: String(p.priceCents / 100),
                              compareDollars: p.compareAtPriceCents ? String(p.compareAtPriceCents / 100) : '',
                              stock: String(p.stock),
                              imageUrl: p.images[0]?.url || '',
                              isFeatured: p.isFeatured,
                              isTrending: p.isTrending,
                              isBestSeller: p.isBestSeller,
                              isNewArrival: p.isNewArrival,
                            });
                          }}
                          className="p-1.5 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                          aria-label="Edit product"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ORDERS & RETURNS */}
        {tab === 'orders' && (
          <div className="space-y-8">
            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] overflow-x-auto">
              <h2 className="font-display font-semibold text-base mb-4">All Orders ({orders.length})</h2>
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="text-left text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <th className="pb-2 pr-3">Order</th>
                    <th className="pb-2 pr-3">Customer</th>
                    <th className="pb-2 pr-3">Total</th>
                    <th className="pb-2 pr-3">Payment</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2 pr-3">Tracking</th>
                    <th className="pb-2 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3 pr-3 font-mono text-xs">{o.orderNumber}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium">{o.customerName}</div>
                        <div className="text-xs text-zinc-500">{formatDate(o.createdAt)}</div>
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums">{formatMoney(o.totalCents, currency)}</td>
                      <td className="py-3 pr-3 text-xs">{o.paymentMethod.toUpperCase()} · {o.paymentStatus}</td>
                      <td className="py-3 pr-3">
                        <select
                          value={o.status}
                          onChange={(e) => handleUpdateOrder(o.id, { status: e.target.value })}
                          className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                        >
                          {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-3">
                        <input
                          defaultValue={o.trackingNumber}
                          onBlur={(e) => {
                            if (e.target.value !== o.trackingNumber) {
                              handleUpdateOrder(o.id, { trackingNumber: e.target.value });
                            }
                          }}
                          placeholder="Add tracking"
                          className="w-28 px-2 py-1 text-xs font-mono rounded border border-zinc-200 dark:border-zinc-700 bg-transparent"
                        />
                      </td>
                      <td className="py-3 text-right">
                        <button type="button" onClick={() => printInvoice(o)} className="p-1.5 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer">
                          <Printer className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {returns.length > 0 && (
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
                <h2 className="font-display font-semibold text-base mb-4">Return &amp; Refund Requests</h2>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {returns.map((r) => (
                    <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div>
                        <div className="font-mono text-xs">{r.orderNumber} · {r.type.toUpperCase()} · {r.status}</div>
                        <div className="text-zinc-600 dark:text-zinc-400 mt-0.5">{r.reason}</div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleUpdateReturn(r.id, 'approved')} className="px-3 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer">Approve</button>
                        <button type="button" onClick={() => handleUpdateReturn(r.id, 'processed')} className="px-3 py-1 text-xs rounded bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">Process refund</button>
                        <button type="button" onClick={() => handleUpdateReturn(r.id, 'rejected')} className="px-3 py-1 text-xs rounded text-red-600 border border-red-200 cursor-pointer">Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CUSTOMERS */}
        {tab === 'customers' && (
          <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] overflow-x-auto">
            <h2 className="font-display font-semibold text-base mb-4">Customers ({customers.length})</h2>
            <table className="w-full text-sm min-w-[650px]">
              <thead>
                <tr className="text-left text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <th className="pb-2 pr-3">Customer</th>
                  <th className="pb-2 pr-3">Role</th>
                  <th className="pb-2 pr-3">Orders</th>
                  <th className="pb-2 pr-3">Lifetime Spend</th>
                  <th className="pb-2 pr-3">Status</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-3">
                      <div className="font-medium">{c.name || '—'}</div>
                      <div className="text-xs text-zinc-500">{c.email}</div>
                    </td>
                    <td className="py-3 pr-3 text-xs">{c.role}</td>
                    <td className="py-3 pr-3 font-mono tabular-nums">{c.orderCount}</td>
                    <td className="py-3 pr-3 font-mono tabular-nums">{formatMoney(c.totalSpentCents, currency)}</td>
                    <td className="py-3 pr-3 text-xs">{c.isBlocked ? 'Blocked' : 'Active'}</td>
                    <td className="py-3 text-right">
                      {c.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleBlockCustomer(c)}
                          className="px-3 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          {c.isBlocked ? 'Unblock' : 'Block'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* MARKETING & CMS */}
        {tab === 'marketing' && (
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-6">
              {/* Storefront Hero & Announcement CMS */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base">Homepage Banner &amp; Announcement</h2>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={announceEnabled} onChange={(e) => setAnnounceEnabled(e.target.checked)} />
                  Show top announcement bar
                </label>
                <input value={announceText} onChange={(e) => setAnnounceText(e.target.value)} placeholder="Announcement text" className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <input value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} placeholder="Hero headline" className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <textarea rows={2} value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} placeholder="Hero subtitle" className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none" />
                <button type="button" onClick={handleSaveHero} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                  Save homepage copy
                </button>
              </div>

              {/* Coupons */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-4">
                <h2 className="font-display font-semibold text-base">Discount Coupons</h2>
                <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 gap-2">
                  <input required placeholder="CODE" value={cForm.code} onChange={(e) => setCForm({ ...cForm, code: e.target.value.toUpperCase() })} className="px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent" />
                  <select value={cForm.discountType} onChange={(e) => setCForm({ ...cForm, discountType: e.target.value as 'percent' | 'fixed' })} className="px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
                    <option value="percent">Percent %</option>
                    <option value="fixed">Fixed $</option>
                  </select>
                  <input required type="number" placeholder="Value" value={cForm.discountValue} onChange={(e) => setCForm({ ...cForm, discountValue: e.target.value })} className="px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent" />
                  <input type="number" placeholder="Min subtotal $" value={cForm.minSubtotalDollars} onChange={(e) => setCForm({ ...cForm, minSubtotalDollars: e.target.value })} className="px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent" />
                  <input placeholder="Description" value={cForm.description} onChange={(e) => setCForm({ ...cForm, description: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent" />
                  <button type="submit" className="col-span-2 py-2 text-xs font-medium rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                    Create coupon
                  </button>
                </form>

                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {coupons.map((cp) => (
                    <div key={cp.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-semibold">{cp.code}</span>
                        <span className="text-zinc-500 ml-2">
                          {cp.discountType === 'percent' ? `${cp.discountValue}% off` : `${formatMoney(cp.discountValue, currency)} off`} · Used {cp.usedCount}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/coupons/${cp.id}`, {
                            method: 'PATCH',
                            requireToken: true,
                            body: JSON.stringify({ isActive: !cp.isActive }),
                          });
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                      >
                        {cp.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              {/* Customer Q&A */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base">Customer Questions</h2>
                {(marketing?.questions || []).length === 0 ? (
                  <p className="text-xs text-zinc-500">No questions yet.</p>
                ) : (
                  marketing!.questions.map((q) => (
                    <div key={q.id} className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 space-y-2 text-xs">
                      <div className="font-medium">{q.question}</div>
                      <div className="text-zinc-500">By {q.authorName} · {formatDate(q.createdAt)}</div>
                      {q.answer ? (
                        <div className="text-emerald-700 dark:text-emerald-400">Answered: {q.answer}</div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            placeholder="Write official studio reply..."
                            value={answerDrafts[q.id] || ''}
                            onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                            className="flex-1 px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                          />
                          <button type="button" onClick={() => handleAnswerQuestion(q.id)} className="px-3 py-1.5 rounded bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer">
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Newsletter & Messages */}
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base">
                  Newsletter Subscribers ({marketing?.subscribers.length || 0})
                </h2>
                <div className="max-h-36 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800 text-xs font-mono">
                  {(marketing?.subscribers || []).map((s) => (
                    <div key={s.id} className="py-1.5 flex justify-between">
                      <span>{s.email}</span>
                      <span className="text-zinc-400">{formatDate(s.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] space-y-3">
                <h2 className="font-display font-semibold text-base">
                  Contact Messages ({marketing?.messages.length || 0})
                </h2>
                <div className="max-h-48 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                  {(marketing?.messages || []).map((m) => (
                    <div key={m.id} className="py-2 space-y-0.5">
                      <div className="font-medium">{m.subject} · {m.name}</div>
                      <div className="text-zinc-500">{m.email}</div>
                      <div className="text-zinc-600 dark:text-zinc-400">{m.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
