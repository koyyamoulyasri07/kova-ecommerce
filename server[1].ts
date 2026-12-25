import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { products } from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { catalogRouter } from './src/server/catalog.ts';
import { commerceRouter } from './src/server/commerce.ts';
import { adminRouter } from './src/server/admin.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple per-IP rate limiter for sensitive POST endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

app.use('/api/auth/login', rateLimit(20, 60_000));
app.use('/api/auth/register', rateLimit(15, 60_000));
app.use('/api/auth/forgot-password', rateLimit(10, 60_000));
app.use('/api/newsletter', rateLimit(10, 60_000));
app.use('/api/contact', rateLimit(10, 60_000));

// Lazy idempotent DB seeding on first API call (no eager startup probes)
app.use('/api', async (_req, _res, next) => {
  await ensureDatabaseSeeded();
  next();
});

// API Routes
app.use('/api', catalogRouter);
app.use('/api', commerceRouter);
app.use('/api/admin', adminRouter);

// Dynamic SEO files
app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const baseUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
    const rows = await db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(eq(products.isActive, true));
    const staticRoutes = ['', '/shop', '/about', '/faq', '/contact', '/policies/privacy', '/policies/terms', '/policies/returns', '/policies/shipping'];
    const urls = [
      ...staticRoutes.map((route) => `<url><loc>${baseUrl}${route}</loc><changefreq>weekly</changefreq></url>`),
      ...rows.map(
        (r) => `<url><loc>${baseUrl}/product/${r.slug}</loc><lastmod>${r.updatedAt.toISOString().split('T')[0]}</lastmod><changefreq>daily</changefreq></url>`,
      ),
    ];
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  } catch (err) {
    console.error('Sitemap failed:', err);
    res.status(500).send('Unable to generate sitemap');
  }
});

const port = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production' && fs.existsSync(path.resolve('dist/index.html'));

async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`KOVA server listening on http://0.0.0.0:${port}`);
  });
}

start().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
