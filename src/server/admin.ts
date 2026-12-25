import { Router } from 'express';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  categories,
  contactMessages,
  coupons,
  newsletterSubscribers,
  notifications,
  orderItems,
  orders,
  productImages,
  productQuestions,
  products,
  productVariants,
  returnRequests,
  storeSettings,
  users,
} from '../db/schema.ts';
import { safeImageUrl, slugify } from '../lib/security.ts';
import { requireAdmin } from '../middleware/auth.ts';
import { hydrateProducts } from './catalog.ts';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

adminRouter.get('/overview', async (_req, res) => {
  try {
    const [orderRows, itemRows, customerRows, productRows, returnRows] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(orderItems),
      db
        .select({ id: users.id, createdAt: users.createdAt })
        .from(users)
        .where(eq(users.role, 'customer')),
      db.select({ id: products.id, stock: products.stock, name: products.name, priceCents: products.priceCents }).from(products),
      db.select().from(returnRequests).where(eq(returnRequests.status, 'requested')),
    ]);

    const activeOrders = orderRows.filter((o) => o.status !== 'cancelled' && o.status !== 'refunded');
    const totalRevenueCents = activeOrders.reduce((sum, o) => sum + o.totalCents, 0);
    const pendingOrders = orderRows.filter((o) => o.status === 'pending' || o.status === 'processing').length;
    const lowStockProducts = productRows.filter((p) => p.stock <= 10);

    // Group revenue by date (last 30 days)
    const buckets = new Map<string, { label: string; revenue: number; orders: number }>();
    for (const o of activeOrders) {
      const d = new Date(o.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const curr = buckets.get(key) || { label, revenue: 0, orders: 0 };
      curr.revenue += Math.round(o.totalCents / 100);
      curr.orders += 1;
      buckets.set(key, curr);
    }
    const salesSeries = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    // Top-selling products
    const productSales = new Map<string, { productName: string; units: number; revenueCents: number; imageUrl: string }>();
    for (const item of itemRows) {
      const curr = productSales.get(item.productName) || {
        productName: item.productName,
        units: 0,
        revenueCents: 0,
        imageUrl: item.imageUrl,
      };
      curr.units += item.quantity;
      curr.revenueCents += item.totalCents;
      productSales.set(item.productName, curr);
    }
    const topProducts = [...productSales.values()]
      .sort((a, b) => b.revenueCents - a.revenueCents)
      .slice(0, 5);

    const statusCounts: Record<string, number> = {};
    for (const o of orderRows) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }

    res.json({
      stats: {
        totalRevenueCents,
        totalOrders: orderRows.length,
        totalCustomers: customerRows.length,
        totalProducts: productRows.length,
        pendingOrders,
        pendingReturns: returnRows.length,
        lowStockCount: lowStockProducts.length,
        avgOrderValueCents: activeOrders.length ? Math.round(totalRevenueCents / activeOrders.length) : 0,
      },
      salesSeries,
      topProducts,
      statusCounts,
      recentOrders: orderRows.slice(0, 8),
      lowStockProducts,
    });
  } catch (err) {
    console.error('Admin overview failed:', err);
    res.status(500).json({ error: 'Unable to load dashboard analytics.' });
  }
});

// Products CRUD
adminRouter.get('/products', async (_req, res) => {
  try {
    const rows = await db.select().from(products).orderBy(desc(products.createdAt));
    const hydrated = await hydrateProducts(rows);
    res.json({ products: hydrated });
  } catch (err) {
    console.error('Admin products fetch failed:', err);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

const productBodySchema = z.object({
  name: z.string().trim().min(2).max(150),
  sku: z.string().trim().min(2).max(60),
  subtitle: z.string().trim().max(200).optional(),
  description: z.string().trim().max(3000).optional(),
  categoryId: z.number().int().positive(),
  brand: z.string().trim().max(80).optional(),
  priceCents: z.number().int().positive(),
  compareAtPriceCents: z.number().int().positive().nullable().optional(),
  stock: z.number().int().min(0),
  isFeatured: z.boolean().optional(),
  isTrending: z.boolean().optional(),
  isBestSeller: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  isActive: z.boolean().optional(),
  imageUrl: z.string().trim().max(600).optional(),
  specsJson: z.record(z.string(), z.string()).optional(),
  variantColor: z.string().trim().max(60).optional(),
  variantSize: z.string().trim().max(60).optional(),
});

adminRouter.post('/products', async (req, res) => {
  try {
    const parsed = productBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete required product fields (name, SKU, category, price, stock).' });
      return;
    }
    const data = parsed.data;
    const baseSlug = slugify(data.name) || slugify(data.sku);
    const slug = `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`;

    const [created] = await db
      .insert(products)
      .values({
        sku: data.sku.toUpperCase(),
        name: data.name,
        slug,
        subtitle: data.subtitle || '',
        description: data.description || '',
        categoryId: data.categoryId,
        brand: data.brand || 'KOVA',
        priceCents: data.priceCents,
        compareAtPriceCents: data.compareAtPriceCents ?? null,
        stock: data.stock,
        isFeatured: Boolean(data.isFeatured),
        isTrending: Boolean(data.isTrending),
        isBestSeller: Boolean(data.isBestSeller),
        isNewArrival: data.isNewArrival ?? true,
        isActive: data.isActive ?? true,
        specsJson: data.specsJson || {},
      })
      .returning();

    const imgUrl = safeImageUrl(data.imageUrl || '') || '/src/assets/images/product_audio_headphones_1798187840466.jpg';
    await db.insert(productImages).values({
      productId: created.id,
      url: imgUrl,
      alt: created.name,
      sortOrder: 0,
      isPrimary: true,
    });

    await db.insert(productVariants).values({
      productId: created.id,
      label: `${data.variantColor || 'Obsidian'} / ${data.variantSize || 'Standard'}`,
      size: data.variantSize || 'Standard',
      color: data.variantColor || 'Obsidian',
      colorHex: '#18181B',
      sku: `${created.sku}-STD`,
      priceDeltaCents: 0,
      stock: created.stock,
    });

    const [hydrated] = await hydrateProducts([created]);
    res.status(201).json({ product: hydrated });
  } catch (err) {
    console.error('Admin create product failed:', err);
    res.status(500).json({ error: 'Unable to create product. Ensure SKU is unique.' });
  }
});

adminRouter.patch('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = productBodySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update payload.' });
      return;
    }
    const { imageUrl, variantColor: _vc, variantSize: _vs, ...fields } = parsed.data;
    const [updated] = await db
      .update(products)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (imageUrl) {
      const safe = safeImageUrl(imageUrl);
      if (safe) {
        await db.delete(productImages).where(eq(productImages.productId, id));
        await db.insert(productImages).values({
          productId: id,
          url: safe,
          alt: updated.name,
          sortOrder: 0,
          isPrimary: true,
        });
      }
    }
    const [hydrated] = await hydrateProducts([updated]);
    res.json({ product: hydrated });
  } catch (err) {
    console.error('Admin update product failed:', err);
    res.status(500).json({ error: 'Unable to update product.' });
  }
});

adminRouter.delete('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(products).where(eq(products.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Admin delete product failed:', err);
    res.status(500).json({ error: 'Unable to delete product.' });
  }
});

// Categories
adminRouter.post('/categories', async (req, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(60),
        description: z.string().trim().max(250).optional(),
        imageUrl: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid category name.' });
      return;
    }
    const [created] = await db
      .insert(categories)
      .values({
        name: parsed.data.name,
        slug: slugify(parsed.data.name),
        description: parsed.data.description || '',
        imageUrl: safeImageUrl(parsed.data.imageUrl || '') || '/src/assets/images/hero_flagship_showcase_1798187837893.jpg',
      })
      .returning();
    res.status(201).json({ category: created });
  } catch (err) {
    console.error('Admin create category failed:', err);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

adminRouter.delete('/categories/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(categories).where(eq(categories.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Admin delete category failed:', err);
    res.status(400).json({ error: 'Remove or reassign products in this category first.' });
  }
});

// Orders Management
adminRouter.get('/orders', async (_req, res) => {
  try {
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
    if (rows.length === 0) {
      res.json({ orders: [] });
      return;
    }
    const ids = rows.map((o) => o.id);
    const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, ids));
    const map = new Map<number, Array<typeof orderItems.$inferSelect>>();
    for (const item of items) {
      const list = map.get(item.orderId) || [];
      list.push(item);
      map.set(item.orderId, list);
    }
    res.json({ orders: rows.map((o) => ({ ...o, items: map.get(o.id) || [] })) });
  } catch (err) {
    console.error('Admin orders fetch failed:', err);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

const orderStatusValues = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
  'refunded',
] as const;

adminRouter.patch('/orders/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(orderStatusValues).optional(),
        paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded']).optional(),
        trackingNumber: z.string().trim().max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order update values.' });
      return;
    }
    const [updated] = await db
      .update(orders)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (updated.userId && parsed.data.status) {
      await db.insert(notifications).values({
        userId: updated.userId,
        title: `Order ${updated.orderNumber} updated`,
        message: `Status changed to ${parsed.data.status.replace(/_/g, ' ')}.${updated.trackingNumber ? ` Tracking: ${updated.trackingNumber}` : ''}`,
        type: 'order',
        link: '/account',
      });
    }
    res.json({ order: updated });
  } catch (err) {
    console.error('Admin order update failed:', err);
    res.status(500).json({ error: 'Unable to update order.' });
  }
});

// Returns & Refunds
adminRouter.get('/returns', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: returnRequests.id,
        orderId: returnRequests.orderId,
        orderNumber: orders.orderNumber,
        customerEmail: orders.customerEmail,
        type: returnRequests.type,
        reason: returnRequests.reason,
        status: returnRequests.status,
        refundAmountCents: returnRequests.refundAmountCents,
        adminNote: returnRequests.adminNote,
        createdAt: returnRequests.createdAt,
      })
      .from(returnRequests)
      .innerJoin(orders, eq(returnRequests.orderId, orders.id))
      .orderBy(desc(returnRequests.createdAt));
    res.json({ returns: rows });
  } catch (err) {
    console.error('Admin returns fetch failed:', err);
    res.status(500).json({ error: 'Unable to load return requests.' });
  }
});

adminRouter.patch('/returns/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        status: z.enum(['requested', 'approved', 'rejected', 'processed']),
        adminNote: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid return update.' });
      return;
    }
    const [updated] = await db
      .update(returnRequests)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(returnRequests.id, id))
      .returning();
    if (updated && parsed.data.status === 'processed') {
      await db
        .update(orders)
        .set({ status: updated.type === 'refund' ? 'refunded' : 'returned', paymentStatus: 'refunded', updatedAt: new Date() })
        .where(eq(orders.id, updated.orderId));
    }
    res.json({ returnRequest: updated });
  } catch (err) {
    console.error('Admin return update failed:', err);
    res.status(500).json({ error: 'Unable to update return request.' });
  }
});

// Customers
adminRouter.get('/customers', async (_req, res) => {
  try {
    const custRows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        phone: users.phone,
        role: users.role,
        isBlocked: users.isBlocked,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const statsRows = await db
      .select({
        userId: orders.userId,
        orderCount: sql<number>`count(*)::int`,
        totalSpentCents: sql<number>`COALESCE(SUM(${orders.totalCents}), 0)::int`,
      })
      .from(orders)
      .groupBy(orders.userId);
    const statMap = new Map(statsRows.map((s) => [s.userId, s]));

    res.json({
      customers: custRows.map((c) => ({
        ...c,
        orderCount: statMap.get(c.id)?.orderCount || 0,
        totalSpentCents: statMap.get(c.id)?.totalSpentCents || 0,
      })),
    });
  } catch (err) {
    console.error('Admin customers fetch failed:', err);
    res.status(500).json({ error: 'Unable to load customers.' });
  }
});

adminRouter.patch('/customers/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        isBlocked: z.boolean().optional(),
        role: z.enum(['customer', 'admin']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid customer update.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        isBlocked: users.isBlocked,
      });
    res.json({ customer: updated });
  } catch (err) {
    console.error('Admin customer update failed:', err);
    res.status(500).json({ error: 'Unable to update customer.' });
  }
});

// Coupons
adminRouter.get('/coupons', async (_req, res) => {
  const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  res.json({ coupons: rows });
});

adminRouter.post('/coupons', async (req, res) => {
  try {
    const parsed = z
      .object({
        code: z.string().trim().min(3).max(30),
        description: z.string().trim().max(200).optional(),
        discountType: z.enum(['percent', 'fixed']),
        discountValue: z.number().int().positive(),
        minSubtotalCents: z.number().int().min(0).default(0),
        maxDiscountCents: z.number().int().positive().nullable().optional(),
        usageLimit: z.number().int().positive().nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter valid coupon details.' });
      return;
    }
    const [created] = await db
      .insert(coupons)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase(), isActive: true })
      .returning();
    res.status(201).json({ coupon: created });
  } catch (err) {
    console.error('Admin create coupon failed:', err);
    res.status(500).json({ error: 'Unable to create coupon. Ensure code is unique.' });
  }
});

adminRouter.patch('/coupons/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const [updated] = await db
      .update(coupons)
      .set({ isActive: Boolean(req.body?.isActive) })
      .where(eq(coupons.id, id))
      .returning();
    res.json({ coupon: updated });
  } catch (err) {
    console.error('Admin coupon toggle failed:', err);
    res.status(500).json({ error: 'Unable to update coupon.' });
  }
});

adminRouter.delete('/coupons/:id', async (req, res) => {
  const id = Number(req.params['id']);
  await db.delete(coupons).where(eq(coupons.id, id));
  res.json({ ok: true });
});

// Marketing, Subscribers, Messages, Q&A & Settings
adminRouter.get('/marketing', async (_req, res) => {
  try {
    const [subscribers, messages, questions, settingsRows] = await Promise.all([
      db.select().from(newsletterSubscribers).orderBy(desc(newsletterSubscribers.createdAt)),
      db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)),
      db.select().from(productQuestions).orderBy(desc(productQuestions.createdAt)),
      db.select().from(storeSettings),
    ]);
    const settings: Record<string, unknown> = {};
    for (const s of settingsRows) settings[s.key] = s.valueJson;
    res.json({ subscribers, messages, questions, settings });
  } catch (err) {
    console.error('Admin marketing fetch failed:', err);
    res.status(500).json({ error: 'Unable to load marketing data.' });
  }
});

adminRouter.patch('/questions/:id', async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const answer = z.string().trim().min(2).max(1000).safeParse(req.body?.answer);
    if (!answer.success) {
      res.status(400).json({ error: 'Please provide an answer.' });
      return;
    }
    const [updated] = await db
      .update(productQuestions)
      .set({ answer: answer.data, answeredAt: new Date() })
      .where(eq(productQuestions.id, id))
      .returning();
    res.json({ question: updated });
  } catch (err) {
    console.error('Admin answer question failed:', err);
    res.status(500).json({ error: 'Unable to save answer.' });
  }
});

adminRouter.patch('/settings/:key', async (req, res) => {
  try {
    const key = String(req.params['key']);
    if (!['announcement', 'hero', 'contact', 'testimonials'].includes(key)) {
      res.status(400).json({ error: 'Unsupported setting key.' });
      return;
    }
    const valueJson = (req.body?.value || {}) as Record<string, unknown>;
    const [updated] = await db
      .insert(storeSettings)
      .values({ key, valueJson, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: storeSettings.key,
        set: { valueJson, updatedAt: new Date() },
      })
      .returning();
    res.json({ setting: updated });
  } catch (err) {
    console.error('Admin settings update failed:', err);
    res.status(500).json({ error: 'Unable to save storefront setting.' });
  }
});
