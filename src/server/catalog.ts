import { Router } from 'express';
import { and, desc, eq, gte, ilike, inArray, lte, or, sql, asc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  categories,
  contactMessages,
  newsletterSubscribers,
  orders,
  orderItems,
  productImages,
  productQuestions,
  products,
  productVariants,
  reviews,
  storeSettings,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';

export const catalogRouter = Router();

export async function hydrateProducts(productRows: Array<typeof products.$inferSelect>) {
  if (productRows.length === 0) return [];
  const ids = productRows.map((p) => p.id);

  const [imgRows, varRows, catRows] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, ids))
      .orderBy(asc(productImages.sortOrder)),
    db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, ids))
      .orderBy(asc(productVariants.id)),
    db.select().from(categories),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const imgMap = new Map<number, Array<typeof productImages.$inferSelect>>();
  for (const img of imgRows) {
    const arr = imgMap.get(img.productId) || [];
    arr.push(img);
    imgMap.set(img.productId, arr);
  }
  const varMap = new Map<number, Array<typeof productVariants.$inferSelect>>();
  for (const v of varRows) {
    const arr = varMap.get(v.productId) || [];
    arr.push(v);
    varMap.set(v.productId, arr);
  }

  return productRows.map((p) => {
    const cat = catMap.get(p.categoryId);
    return {
      ...p,
      ratingAvg: Number(p.ratingAvg),
      category: cat ? { id: cat.id, name: cat.name, slug: cat.slug } : null,
      images: imgMap.get(p.id) || [],
      variants: varMap.get(p.id) || [],
    };
  });
}

catalogRouter.get('/storefront', async (_req, res) => {
  try {
    const [settingsRows, categoryRows, activeProducts] = await Promise.all([
      db.select().from(storeSettings),
      db.select().from(categories).orderBy(asc(categories.sortOrder)),
      db.select().from(products).where(eq(products.isActive, true)).orderBy(desc(products.createdAt)),
    ]);

    const settings: Record<string, unknown> = {};
    for (const row of settingsRows) {
      settings[row.key] = row.valueJson;
    }

    const hydrated = await hydrateProducts(activeProducts);
    res.json({
      settings,
      categories: categoryRows,
      featured: hydrated.filter((p) => p.isFeatured),
      trending: hydrated.filter((p) => p.isTrending),
      bestSellers: hydrated.filter((p) => p.isBestSeller),
      newArrivals: hydrated.filter((p) => p.isNewArrival),
      offers: hydrated.filter((p) => p.compareAtPriceCents && p.compareAtPriceCents > p.priceCents),
      allProducts: hydrated,
    });
  } catch (err) {
    console.error('Failed to load storefront:', err);
    res.status(500).json({ error: 'Unable to load storefront catalog right now.' });
  }
});

catalogRouter.get('/categories', async (_req, res) => {
  try {
    const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder));
    res.json({ categories: rows });
  } catch (err) {
    console.error('Failed to load categories:', err);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

catalogRouter.get('/products/suggest', async (req, res) => {
  try {
    const q = String(req.query['q'] || '').trim();
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const rows = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.isActive, true),
          or(
            ilike(products.name, `%${q}%`),
            ilike(products.subtitle, `%${q}%`),
            ilike(products.brand, `%${q}%`),
            ilike(products.sku, `%${q}%`),
          ),
        ),
      )
      .limit(6);
    const hydrated = await hydrateProducts(rows);
    res.json({
      suggestions: hydrated.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        priceCents: p.priceCents,
        category: p.category?.name || '',
        imageUrl: p.images[0]?.url || '',
      })),
    });
  } catch (err) {
    console.error('Suggest query failed:', err);
    res.status(500).json({ error: 'Search suggestion failed.' });
  }
});

catalogRouter.get('/products', async (req, res) => {
  try {
    const search = String(req.query['search'] || '').trim();
    const categorySlug = String(req.query['category'] || '').trim();
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : null;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : null;
    const inStock = req.query['inStock'] === 'true';
    const filter = String(req.query['filter'] || '').trim();
    const sort = String(req.query['sort'] || 'featured');
    const page = Math.max(1, Number(req.query['page'] || 1));
    const limit = Math.min(48, Math.max(1, Number(req.query['limit'] || 24)));

    const conditions = [eq(products.isActive, true)];

    if (search) {
      conditions.push(
        or(
          ilike(products.name, `%${search}%`),
          ilike(products.subtitle, `%${search}%`),
          ilike(products.description, `%${search}%`),
          ilike(products.brand, `%${search}%`),
        )!,
      );
    }

    if (categorySlug && categorySlug !== 'all') {
      const cat = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, categorySlug))
        .limit(1);
      if (cat[0]) {
        conditions.push(eq(products.categoryId, cat[0].id));
      } else {
        res.json({ products: [], total: 0, page, limit });
        return;
      }
    }

    if (minPrice !== null && Number.isFinite(minPrice)) {
      conditions.push(gte(products.priceCents, Math.round(minPrice * 100)));
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      conditions.push(lte(products.priceCents, Math.round(maxPrice * 100)));
    }
    if (inStock) {
      conditions.push(sql`${products.stock} > 0`);
    }
    if (filter === 'trending') conditions.push(eq(products.isTrending, true));
    if (filter === 'bestsellers') conditions.push(eq(products.isBestSeller, true));
    if (filter === 'new') conditions.push(eq(products.isNewArrival, true));
    if (filter === 'featured') conditions.push(eq(products.isFeatured, true));
    if (filter === 'offers') {
      conditions.push(sql`${products.compareAtPriceCents} IS NOT NULL AND ${products.compareAtPriceCents} > ${products.priceCents}`);
    }

    const orderBy =
      sort === 'price_asc'
        ? asc(products.priceCents)
        : sort === 'price_desc'
          ? desc(products.priceCents)
          : sort === 'rating'
            ? desc(products.ratingAvg)
            : sort === 'newest'
              ? desc(products.createdAt)
              : desc(products.isFeatured);

    const whereClause = and(...conditions);
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(products)
      .where(whereClause);

    const rows = await db
      .select()
      .from(products)
      .where(whereClause)
      .orderBy(orderBy, desc(products.id))
      .limit(limit)
      .offset((page - 1) * limit);

    const hydrated = await hydrateProducts(rows);
    res.json({ products: hydrated, total, page, limit });
  } catch (err) {
    console.error('Failed to list products:', err);
    res.status(500).json({ error: 'Unable to load products.' });
  }
});

catalogRouter.get('/products/:slug', async (req, res) => {
  try {
    const slug = String(req.params['slug']);
    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.isActive, true)))
      .limit(1);

    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [hydrated] = await hydrateProducts([prod]);
    const [reviewRows, questionRows, relatedRows] = await Promise.all([
      db
        .select()
        .from(reviews)
        .where(eq(reviews.productId, prod.id))
        .orderBy(desc(reviews.createdAt)),
      db
        .select()
        .from(productQuestions)
        .where(eq(productQuestions.productId, prod.id))
        .orderBy(desc(productQuestions.createdAt)),
      db
        .select()
        .from(products)
        .where(
          and(
            eq(products.isActive, true),
            sql`${products.id} != ${prod.id}`,
          ),
        )
        .orderBy(sql`CASE WHEN ${products.categoryId} = ${prod.categoryId} THEN 0 ELSE 1 END`, desc(products.isBestSeller))
        .limit(4),
    ]);

    const related = await hydrateProducts(relatedRows);
    res.json({
      product: hydrated,
      reviews: reviewRows,
      questions: questionRows,
      related,
    });
  } catch (err) {
    console.error('Failed to load product detail:', err);
    res.status(500).json({ error: 'Unable to load product details.' });
  }
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(10).max(1500),
});

catalogRouter.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params['id']);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a rating, title, and review (min 10 characters).' });
      return;
    }

    const user = req.dbUser!;
    const purchased = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(eq(orders.userId, user.id), eq(orderItems.productId, productId)))
      .limit(1);

    const [created] = await db
      .insert(reviews)
      .values({
        productId,
        userId: user.id,
        authorName: user.name || user.email.split('@')[0],
        rating: parsed.data.rating,
        title: parsed.data.title,
        body: parsed.data.body,
        isVerifiedPurchase: purchased.length > 0,
      })
      .returning();

    const [{ avg, total }] = await db
      .select({
        avg: sql<string>`ROUND(AVG(${reviews.rating})::numeric, 2)::text`,
        total: sql<number>`count(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.productId, productId));

    await db
      .update(products)
      .set({
        ratingAvg: avg || '0.00',
        reviewCount: total || 0,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId));

    res.status(201).json({ review: created, ratingAvg: Number(avg || 0), reviewCount: total || 0 });
  } catch (err) {
    console.error('Review creation failed:', err);
    res.status(500).json({ error: 'Unable to save review right now.' });
  }
});

const questionSchema = z.object({
  authorName: z.string().trim().min(2).max(80).optional(),
  question: z.string().trim().min(6).max(500),
});

catalogRouter.post('/products/:id/questions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params['id']);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a clear question (min 6 characters).' });
      return;
    }
    const [created] = await db
      .insert(productQuestions)
      .values({
        productId,
        userId: req.dbUser?.id ?? null,
        authorName: req.dbUser?.name || parsed.data.authorName || 'Customer',
        question: parsed.data.question,
      })
      .returning();
    res.status(201).json({ question: created });
  } catch (err) {
    console.error('Question submission failed:', err);
    res.status(500).json({ error: 'Unable to submit question right now.' });
  }
});

catalogRouter.post('/newsletter', async (req, res) => {
  try {
    const email = z.string().trim().email().safeParse(req.body?.email);
    if (!email.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    await db
      .insert(newsletterSubscribers)
      .values({ email: email.data.toLowerCase() })
      .onConflictDoNothing({ target: newsletterSubscribers.email });
    res.status(201).json({ ok: true, message: 'Thank you for subscribing to KOVA.' });
  } catch (err) {
    console.error('Newsletter signup failed:', err);
    res.status(500).json({ error: 'Unable to subscribe right now.' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  subject: z.string().trim().min(2).max(150),
  message: z.string().trim().min(10).max(2000),
});

catalogRouter.post('/contact', async (req, res) => {
  try {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all fields with a valid email and message.' });
      return;
    }
    const [created] = await db.insert(contactMessages).values(parsed.data).returning();
    res.status(201).json({ ok: true, messageId: created.id });
  } catch (err) {
    console.error('Contact form failed:', err);
    res.status(500).json({ error: 'Unable to send message right now.' });
  }
});
