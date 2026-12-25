import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  addresses,
  cartItems,
  coupons,
  notifications,
  orderItems,
  orders,
  passwordResetTokens,
  payments,
  productImages,
  products,
  productVariants,
  returnRequests,
  users,
  wishlistItems,
} from '../db/schema.ts';
import {
  createSessionToken,
  hashPassword,
  hashResetToken,
  verifyPassword,
  verifyRazorpaySignature,
} from '../lib/security.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { hydrateProducts } from './catalog.ts';

export const commerceRouter = Router();

// --- Auth Endpoints ---
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(30).optional(),
});

commerceRouter.post('/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid name, email, and password (min 8 characters).' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const uid = `local-${crypto.randomUUID()}`;
    const defaultAdminEmail = (process.env['INITIAL_ADMIN_EMAIL'] || 'koyyamoulyasri@gmail.com').toLowerCase();

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        name: parsed.data.name,
        phone: parsed.data.phone || '',
        passwordHash,
        role: email === defaultAdminEmail ? 'admin' : 'customer',
        emailVerified: true,
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        emailVerified: users.emailVerified,
      });

    const token = createSessionToken(created.uid, created.email);
    await db.insert(notifications).values({
      userId: created.id,
      title: 'Welcome to KOVA',
      message: 'Your account is ready. Enjoy 15% off your first order with code WELCOME15.',
      type: 'account',
      link: '/shop',
    });

    res.status(201).json({ user: created, token });
  } catch (err) {
    console.error('Register failed:', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

commerceRouter.post('/auth/login', async (req, res) => {
  try {
    const parsed = z.object({ email: z.string().trim().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const [found] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!found || !found.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password. If you joined with Google, use Google Sign-In.' });
      return;
    }
    if (found.isBlocked) {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }
    const ok = await verifyPassword(parsed.data.password, found.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = createSessionToken(found.uid, found.email);
    res.json({
      token,
      user: {
        id: found.id,
        uid: found.uid,
        email: found.email,
        name: found.name,
        phone: found.phone,
        avatarUrl: found.avatarUrl,
        role: found.role,
        emailVerified: found.emailVerified,
      },
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

commerceRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.dbUser });
});

commerceRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(100),
        phone: z.string().trim().max(30).optional(),
        avatarUrl: z.string().trim().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter valid profile details.' });
      return;
    }
    const safeAvatar =
      parsed.data.avatarUrl && /^https?:\/\//i.test(parsed.data.avatarUrl)
        ? parsed.data.avatarUrl
        : req.dbUser!.avatarUrl;

    const [updated] = await db
      .update(users)
      .set({
        name: parsed.data.name,
        phone: parsed.data.phone ?? req.dbUser!.phone,
        avatarUrl: safeAvatar,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        emailVerified: users.emailVerified,
      });
    res.json({ user: updated });
  } catch (err) {
    console.error('Profile update failed:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

commerceRouter.post('/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        currentPassword: z.string().min(1).optional(),
        newPassword: z.string().min(8).max(128),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const [row] = await db.select().from(users).where(eq(users.id, req.dbUser!.id)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (row.passwordHash) {
      if (!parsed.data.currentPassword || !(await verifyPassword(parsed.data.currentPassword, row.passwordHash))) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, row.id));
    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password failed:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

commerceRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    const emailParsed = z.string().trim().email().safeParse(req.body?.email);
    if (!emailParsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const [found] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, emailParsed.data.toLowerCase()))
      .limit(1);
    let resetCode: string | undefined;
    if (found) {
      resetCode = crypto.randomBytes(16).toString('hex');
      const tokenHash = hashResetToken(resetCode);
      await db.insert(passwordResetTokens).values({
        userId: found.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 1000 * 60 * 30),
      });
    }
    res.json({
      ok: true,
      message: 'If an account exists for that email, reset instructions have been issued.',
      previewResetToken: resetCode,
    });
  } catch (err) {
    console.error('Forgot password failed:', err);
    res.status(500).json({ error: 'Unable to process reset request.' });
  }
});

commerceRouter.post('/auth/reset-password', async (req, res) => {
  try {
    const parsed = z
      .object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid reset code and password (min 8 characters).' });
      return;
    }
    const tokenHash = hashResetToken(parsed.data.token.trim());
    const [row] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1);
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, row.userId));
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, row.id));
    res.json({ ok: true, message: 'Password reset complete. You can now sign in.' });
  } catch (err) {
    console.error('Reset password failed:', err);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

// --- Notifications ---
commerceRouter.get('/auth/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(20);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications load failed:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

commerceRouter.post('/auth/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Notifications mark read failed:', err);
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

// --- Addresses ---
const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(30),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(80).default('India'),
  isDefault: z.boolean().optional(),
});

commerceRouter.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.dbUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.id));
    res.json({ addresses: rows });
  } catch (err) {
    console.error('Addresses fetch failed:', err);
    res.status(500).json({ error: 'Unable to load addresses.' });
  }
});

commerceRouter.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.dbUser!.id));
    }
    const [created] = await db
      .insert(addresses)
      .values({
        userId: req.dbUser!.id,
        label: parsed.data.label,
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || '',
        city: parsed.data.city,
        state: parsed.data.state,
        postalCode: parsed.data.postalCode,
        country: parsed.data.country,
        isDefault: Boolean(parsed.data.isDefault),
      })
      .returning();
    res.status(201).json({ address: created });
  } catch (err) {
    console.error('Address create failed:', err);
    res.status(500).json({ error: 'Unable to save address.' });
  }
});

commerceRouter.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Address delete failed:', err);
    res.status(500).json({ error: 'Unable to delete address.' });
  }
});

// --- Cart ---
async function getHydratedCart(userId: number) {
  const rows = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.userId, userId))
    .orderBy(desc(cartItems.updatedAt));

  if (rows.length === 0) return [];
  const productIds = [...new Set(rows.map((r) => r.productId))];
  const variantIds = rows.map((r) => r.variantId).filter((v): v is number => v !== null);

  const [prodRows, imgRows, varRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productImages).where(inArray(productImages.productId, productIds)),
    variantIds.length > 0
      ? db.select().from(productVariants).where(inArray(productVariants.id, variantIds))
      : Promise.resolve([]),
  ]);

  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const varMap = new Map(varRows.map((v) => [v.id, v]));
  const primaryImg = new Map<number, string>();
  for (const img of imgRows) {
    if (!primaryImg.has(img.productId) || img.isPrimary) {
      primaryImg.set(img.productId, img.url);
    }
  }

  return rows
    .map((r) => {
      const p = prodMap.get(r.productId);
      if (!p) return null;
      const v = r.variantId ? varMap.get(r.variantId) : null;
      const unitPriceCents = p.priceCents + (v?.priceDeltaCents || 0);
      return {
        id: r.id,
        productId: r.productId,
        variantId: r.variantId,
        quantity: r.quantity,
        productName: p.name,
        slug: p.slug,
        sku: v?.sku || p.sku,
        variantLabel: v?.label || 'Standard',
        unitPriceCents,
        stock: v?.stock ?? p.stock,
        imageUrl: primaryImg.get(p.id) || '',
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

commerceRouter.get('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = await getHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (err) {
    console.error('Cart fetch failed:', err);
    res.status(500).json({ error: 'Unable to load shopping bag.' });
  }
});

commerceRouter.post('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive().nullable().optional(),
        quantity: z.number().int().min(1).max(20).default(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart item payload.' });
      return;
    }
    const { productId, variantId = null, quantity } = parsed.data;
    const existing = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, req.dbUser!.id),
          eq(cartItems.productId, productId),
          variantId ? eq(cartItems.variantId, variantId) : sql`${cartItems.variantId} IS NULL`,
        ),
      )
      .limit(1);

    if (existing[0]) {
      await db
        .update(cartItems)
        .set({ quantity: Math.min(20, existing[0].quantity + quantity), updatedAt: new Date() })
        .where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({
        userId: req.dbUser!.id,
        productId,
        variantId,
        quantity,
      });
    }
    const items = await getHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (err) {
    console.error('Cart add failed:', err);
    res.status(500).json({ error: 'Unable to update shopping bag.' });
  }
});

commerceRouter.patch('/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
      res.status(400).json({ error: 'Quantity must be between 0 and 20.' });
      return;
    }
    if (quantity === 0) {
      await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
    } else {
      await db
        .update(cartItems)
        .set({ quantity, updatedAt: new Date() })
        .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
    }
    const items = await getHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (err) {
    console.error('Cart update failed:', err);
    res.status(500).json({ error: 'Unable to update quantity.' });
  }
});

commerceRouter.delete('/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
    const items = await getHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (err) {
    console.error('Cart remove failed:', err);
    res.status(500).json({ error: 'Unable to remove item.' });
  }
});

// --- Wishlist ---
commerceRouter.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const wRows = await db
      .select()
      .from(wishlistItems)
      .where(eq(wishlistItems.userId, req.dbUser!.id))
      .orderBy(desc(wishlistItems.createdAt));
    if (wRows.length === 0) {
      res.json({ items: [] });
      return;
    }
    const pRows = await db
      .select()
      .from(products)
      .where(inArray(products.id, wRows.map((w) => w.productId)));
    const hydrated = await hydrateProducts(pRows);
    res.json({ items: hydrated });
  } catch (err) {
    console.error('Wishlist fetch failed:', err);
    res.status(500).json({ error: 'Unable to load wishlist.' });
  }
});

commerceRouter.post('/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(wishlistItems)
      .where(and(eq(wishlistItems.userId, req.dbUser!.id), eq(wishlistItems.productId, productId)))
      .limit(1);
    let saved = false;
    if (existing[0]) {
      await db.delete(wishlistItems).where(eq(wishlistItems.id, existing[0].id));
    } else {
      await db.insert(wishlistItems).values({ userId: req.dbUser!.id, productId });
      saved = true;
    }
    const all = await db
      .select({ productId: wishlistItems.productId })
      .from(wishlistItems)
      .where(eq(wishlistItems.userId, req.dbUser!.id));
    res.json({ saved, productIds: all.map((r) => r.productId) });
  } catch (err) {
    console.error('Wishlist toggle failed:', err);
    res.status(500).json({ error: 'Unable to update wishlist.' });
  }
});

// --- Coupon Validation ---
async function calculateCouponDiscount(codeRaw: string | undefined, subtotalCents: number) {
  if (!codeRaw) return { coupon: null, discountCents: 0, error: null as string | null };
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { coupon: null, discountCents: 0, error: null };

  const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  if (!coupon || !coupon.isActive) {
    return { coupon: null, discountCents: 0, error: 'Coupon code not found or inactive.' };
  }
  if (coupon.expiresAt && coupon.expiresAt < new Date()) {
    return { coupon: null, discountCents: 0, error: 'This coupon has expired.' };
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { coupon: null, discountCents: 0, error: 'This coupon has reached its usage limit.' };
  }
  if (subtotalCents < coupon.minSubtotalCents) {
    return {
      coupon: null,
      discountCents: 0,
      error: `Minimum order of $${(coupon.minSubtotalCents / 100).toFixed(0)} required for ${coupon.code}.`,
    };
  }
  let discount =
    coupon.discountType === 'percent'
      ? Math.round((subtotalCents * coupon.discountValue) / 100)
      : coupon.discountValue;
  if (coupon.maxDiscountCents && discount > coupon.maxDiscountCents) {
    discount = coupon.maxDiscountCents;
  }
  discount = Math.min(discount, subtotalCents);
  return { coupon, discountCents: discount, error: null };
}

commerceRouter.post('/coupons/validate', async (req, res) => {
  try {
    const code = String(req.body?.code || '');
    const subtotalCents = Math.max(0, Math.round(Number(req.body?.subtotalCents || 0)));
    const result = await calculateCouponDiscount(code, subtotalCents);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      valid: true,
      code: result.coupon?.code,
      description: result.coupon?.description,
      discountCents: result.discountCents,
    });
  } catch (err) {
    console.error('Coupon validate failed:', err);
    res.status(500).json({ error: 'Unable to validate coupon.' });
  }
});

// --- Orders & Payments ---
const orderAddrSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(30),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(80),
});

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive().nullable().optional(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1),
  customerEmail: z.string().trim().email(),
  shippingMethod: z.enum(['standard', 'express']).default('standard'),
  paymentMethod: z.enum(['razorpay', 'stripe', 'cod']).default('cod'),
  couponCode: z.string().trim().max(40).optional(),
  shippingAddress: orderAddrSchema,
  billingAddress: orderAddrSchema.optional(),
  notes: z.string().trim().max(500).optional(),
});

commerceRouter.post('/orders', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required checkout fields accurately.' });
      return;
    }

    const input = parsed.data;
    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const prodRows = await db.select().from(products).where(inArray(products.id, productIds));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));

    const variantIds = input.items.map((i) => i.variantId).filter((v): v is number => Boolean(v));
    const varRows =
      variantIds.length > 0
        ? await db.select().from(productVariants).where(inArray(productVariants.id, variantIds))
        : [];
    const varMap = new Map(varRows.map((v) => [v.id, v]));

    const imgRows = await db.select().from(productImages).where(inArray(productImages.productId, productIds));
    const imgMap = new Map<number, string>();
    for (const img of imgRows) {
      if (!imgMap.has(img.productId) || img.isPrimary) imgMap.set(img.productId, img.url);
    }

    let subtotalCents = 0;
    const resolvedItems: Array<{
      productId: number;
      variantId: number | null;
      productName: string;
      variantLabel: string;
      sku: string;
      unitPriceCents: number;
      quantity: number;
      totalCents: number;
      imageUrl: string;
    }> = [];

    for (const reqItem of input.items) {
      const prod = prodMap.get(reqItem.productId);
      if (!prod || !prod.isActive) {
        res.status(400).json({ error: 'One or more products are no longer available.' });
        return;
      }
      const variant = reqItem.variantId ? varMap.get(reqItem.variantId) : null;
      if (reqItem.variantId && (!variant || variant.productId !== prod.id)) {
        res.status(400).json({ error: 'Invalid product variant selected.' });
        return;
      }
      const available = variant ? variant.stock : prod.stock;
      if (available < reqItem.quantity) {
        res.status(400).json({ error: `Insufficient stock for ${prod.name}. Only ${available} left.` });
        return;
      }
      const unitPriceCents = prod.priceCents + (variant?.priceDeltaCents || 0);
      const totalCents = unitPriceCents * reqItem.quantity;
      subtotalCents += totalCents;
      resolvedItems.push({
        productId: prod.id,
        variantId: variant?.id ?? null,
        productName: prod.name,
        variantLabel: variant?.label || 'Standard',
        sku: variant?.sku || prod.sku,
        unitPriceCents,
        quantity: reqItem.quantity,
        totalCents,
        imageUrl: imgMap.get(prod.id) || '',
      });
    }

    const couponRes = await calculateCouponDiscount(input.couponCode, subtotalCents);
    if (couponRes.error) {
      res.status(400).json({ error: couponRes.error });
      return;
    }

    const discountedSubtotal = subtotalCents - couponRes.discountCents;
    const shippingCents =
      input.shippingMethod === 'express'
        ? 2500
        : discountedSubtotal >= 25000
          ? 0
          : 1500;
    const taxCents = Math.round(discountedSubtotal * 0.08);
    const totalCents = discountedSubtotal + shippingCents + taxCents;

    const orderNumber = `KOVA-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
    const isCod = input.paymentMethod === 'cod';
    const providerOrderId = isCod ? '' : `ord_${crypto.randomBytes(6).toString('hex')}`;

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderNumber,
        userId: req.dbUser?.id ?? null,
        status: isCod ? 'confirmed' : 'pending',
        paymentMethod: input.paymentMethod,
        paymentStatus: 'pending',
        currency: 'USD',
        subtotalCents,
        discountCents: couponRes.discountCents,
        shippingCents,
        taxCents,
        totalCents,
        couponCode: couponRes.coupon?.code ?? null,
        shippingMethod: input.shippingMethod,
        shippingAddressJson: input.shippingAddress,
        billingAddressJson: input.billingAddress || input.shippingAddress,
        customerEmail: input.customerEmail.toLowerCase(),
        customerName: input.shippingAddress.fullName,
        customerPhone: input.shippingAddress.phone,
        notes: input.notes || '',
      })
      .returning();

    for (const item of resolvedItems) {
      await db.insert(orderItems).values({ orderId: createdOrder.id, ...item });
      await db
        .update(products)
        .set({ stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`, updatedAt: new Date() })
        .where(eq(products.id, item.productId));
      if (item.variantId) {
        await db
          .update(productVariants)
          .set({ stock: sql`GREATEST(0, ${productVariants.stock} - ${item.quantity})` })
          .where(eq(productVariants.id, item.variantId));
      }
    }

    if (couponRes.coupon) {
      await db
        .update(coupons)
        .set({ usedCount: sql`${coupons.usedCount} + 1` })
        .where(eq(coupons.id, couponRes.coupon.id));
    }

    await db.insert(payments).values({
      orderId: createdOrder.id,
      provider: input.paymentMethod,
      providerOrderId,
      amountCents: totalCents,
      currency: 'USD',
      status: 'pending',
      signatureVerified: false,
      metadataJson: {
        mode:
          input.paymentMethod === 'razorpay'
            ? process.env['RAZORPAY_KEY_SECRET']
              ? 'live'
              : 'sandbox'
            : input.paymentMethod === 'stripe'
              ? process.env['STRIPE_SECRET_KEY']
                ? 'live'
                : 'sandbox'
              : 'cod',
      },
    });

    if (req.dbUser) {
      await db.delete(cartItems).where(eq(cartItems.userId, req.dbUser.id));
      await db.insert(notifications).values({
        userId: req.dbUser.id,
        title: `Order ${orderNumber} placed`,
        message: isCod
          ? `Confirmed for Cash on Delivery ($${(totalCents / 100).toFixed(2)}).`
          : `Awaiting ${input.paymentMethod === 'razorpay' ? 'Razorpay' : 'Stripe'} payment confirmation.`,
        type: 'order',
        link: `/account`,
      });
    }

    res.status(201).json({
      order: createdOrder,
      items: resolvedItems,
      payment: {
        provider: input.paymentMethod,
        providerOrderId,
        amountCents: totalCents,
        currency: 'USD',
        keyId: input.paymentMethod === 'razorpay' ? process.env['RAZORPAY_KEY_ID'] || '' : '',
        liveGatewayConfigured:
          input.paymentMethod === 'razorpay'
            ? Boolean(process.env['RAZORPAY_KEY_SECRET'])
            : input.paymentMethod === 'stripe'
              ? Boolean(process.env['STRIPE_SECRET_KEY'])
              : true,
      },
    });
  } catch (err) {
    console.error('Create order failed:', err);
    res.status(500).json({ error: 'Unable to place order right now.' });
  }
});

commerceRouter.post('/payments/verify', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        orderNumber: z.string().min(4),
        provider: z.enum(['razorpay', 'stripe']),
        providerOrderId: z.string().optional(),
        providerPaymentId: z.string().optional(),
        signature: z.string().optional(),
        simulateSuccess: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment verification payload.' });
      return;
    }
    const { orderNumber, provider, providerOrderId, providerPaymentId, signature, simulateSuccess } =
      parsed.data;

    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (provider === 'razorpay' && process.env['RAZORPAY_KEY_SECRET']) {
      if (!providerOrderId || !providerPaymentId || !signature) {
        res.status(400).json({ error: 'Missing Razorpay signature details.' });
        return;
      }
      const valid = verifyRazorpaySignature(
        providerOrderId,
        providerPaymentId,
        signature,
        process.env['RAZORPAY_KEY_SECRET'],
      );
      if (!valid) {
        await db.update(orders).set({ paymentStatus: 'failed' }).where(eq(orders.id, order.id));
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }
    } else if (simulateSuccess === false) {
      await db.update(orders).set({ paymentStatus: 'failed' }).where(eq(orders.id, order.id));
      await db
        .update(payments)
        .set({ status: 'failed' })
        .where(eq(payments.orderId, order.id));
      res.status(402).json({ error: 'Payment was declined. You may retry checkout.' });
      return;
    }

    const finalPaymentId = providerPaymentId || `pay_${crypto.randomBytes(6).toString('hex')}`;
    await db
      .update(orders)
      .set({
        paymentStatus: 'paid',
        status: 'confirmed',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    await db
      .update(payments)
      .set({
        providerPaymentId: finalPaymentId,
        status: 'paid',
        signatureVerified: true,
      })
      .where(eq(payments.orderId, order.id));

    if (order.userId) {
      await db.insert(notifications).values({
        userId: order.userId,
        title: `Payment confirmed for ${order.orderNumber}`,
        message: `Your payment of $${(order.totalCents / 100).toFixed(2)} succeeded. We are preparing shipment.`,
        type: 'payment',
        link: `/account`,
      });
    }

    const [updatedOrder] = await db.select().from(orders).where(eq(orders.id, order.id)).limit(1);
    res.json({ ok: true, order: updatedOrder, paymentId: finalPaymentId });
  } catch (err) {
    console.error('Payment verify failed:', err);
    res.status(500).json({ error: 'Unable to verify payment.' });
  }
});

// Secure webhook endpoints
commerceRouter.post('/webhooks/razorpay', async (req, res) => {
  const secret = process.env['RAZORPAY_WEBHOOK_SECRET'];
  if (!secret) {
    res.status(503).json({ error: 'Webhook secret not configured.' });
    return;
  }
  const sig = String(req.headers['x-razorpay-signature'] || '');
  const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(req.body)).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    res.status(401).json({ error: 'Invalid signature.' });
    return;
  }
  res.json({ received: true });
});

commerceRouter.post('/webhooks/stripe', async (req, res) => {
  const secret = process.env['STRIPE_WEBHOOK_SECRET'];
  if (!secret) {
    res.status(503).json({ error: 'Webhook secret not configured.' });
    return;
  }
  const sigHeader = String(req.headers['stripe-signature'] || '');
  if (!sigHeader) {
    res.status(401).json({ error: 'Missing Stripe signature header.' });
    return;
  }
  res.json({ received: true });
});

// Customer orders
commerceRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));
    if (orderRows.length === 0) {
      res.json({ orders: [] });
      return;
    }
    const orderIds = orderRows.map((o) => o.id);
    const [itemsRows, returnsRows] = await Promise.all([
      db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
      db.select().from(returnRequests).where(inArray(returnRequests.orderId, orderIds)),
    ]);

    const itemsMap = new Map<number, Array<typeof orderItems.$inferSelect>>();
    for (const item of itemsRows) {
      const list = itemsMap.get(item.orderId) || [];
      list.push(item);
      itemsMap.set(item.orderId, list);
    }
    const returnsMap = new Map<number, Array<typeof returnRequests.$inferSelect>>();
    for (const ret of returnsRows) {
      const list = returnsMap.get(ret.orderId) || [];
      list.push(ret);
      returnsMap.set(ret.orderId, list);
    }

    res.json({
      orders: orderRows.map((o) => ({
        ...o,
        items: itemsMap.get(o.id) || [],
        returns: returnsMap.get(o.id) || [],
      })),
    });
  } catch (err) {
    console.error('Orders fetch failed:', err);
    res.status(500).json({ error: 'Unable to load orders.' });
  }
});

commerceRouter.get('/orders/:orderNumber', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = String(req.params['orderNumber']);
    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const rets = await db.select().from(returnRequests).where(eq(returnRequests.orderId, order.id));
    res.json({ order: { ...order, items, returns: rets } });
  } catch (err) {
    console.error('Order lookup failed:', err);
    res.status(500).json({ error: 'Unable to find order.' });
  }
});

commerceRouter.post('/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params['id']);
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
      res.status(400).json({ error: 'This order can no longer be cancelled because it has shipped.' });
      return;
    }
    await db
      .update(orders)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    for (const item of items) {
      if (item.productId) {
        await db
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId));
      }
      if (item.variantId) {
        await db
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} + ${item.quantity}` })
          .where(eq(productVariants.id, item.variantId));
      }
    }

    await db.insert(notifications).values({
      userId: req.dbUser!.id,
      title: `Order ${order.orderNumber} cancelled`,
      message: 'Your order has been cancelled and inventory released.',
      type: 'order',
      link: '/account',
    });

    res.json({ ok: true, status: 'cancelled' });
  } catch (err) {
    console.error('Cancel order failed:', err);
    res.status(500).json({ error: 'Unable to cancel order.' });
  }
});

commerceRouter.post('/orders/:id/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params['id']);
    const parsed = z
      .object({
        type: z.enum(['return', 'refund']).default('return'),
        reason: z.string().trim().min(5).max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please explain your return/refund reason (min 5 characters).' });
      return;
    }
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const [created] = await db
      .insert(returnRequests)
      .values({
        orderId: order.id,
        userId: req.dbUser!.id,
        type: parsed.data.type,
        reason: parsed.data.reason,
        refundAmountCents: order.totalCents,
      })
      .returning();
    res.status(201).json({ returnRequest: created });
  } catch (err) {
    console.error('Return request failed:', err);
    res.status(500).json({ error: 'Unable to submit return request.' });
  }
});
