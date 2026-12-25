import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  coupons,
  orderItems,
  orders,
  payments,
  productImages,
  productQuestions,
  products,
  productVariants,
  reviews,
  storeSettings,
  users,
} from './schema.ts';

const IMG = {
  hero: '/src/assets/images/hero_flagship_showcase_1798187837893.jpg',
  headphones: '/src/assets/images/product_audio_headphones_1798187840466.jpg',
  sneaker: '/src/assets/images/product_footwear_runner_1798187841113.jpg',
  watch: '/src/assets/images/product_watch_chronograph_1798187840828.jpg',
  bag: '/src/assets/images/product_bag_weekender_1798187840713.jpg',
  lamp: '/src/assets/images/product_lamp_desk_1798187841605.jpg',
};

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    console.error('Database seed failed:', err);
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value: existingProducts }] = await db.select({ value: count() }).from(products);
  if (Number(existingProducts) > 0) return;

  console.log('Seeding KOVA storefront catalog...');

  const categoryDefs = [
    {
      name: 'Audio',
      slug: 'audio',
      description: 'Reference wireless headphones, monitors, and acoustic objects.',
      imageUrl: IMG.headphones,
      sortOrder: 1,
    },
    {
      name: 'Footwear',
      slug: 'footwear',
      description: 'Engineered knit runners and minimalist everyday silhouettes.',
      imageUrl: IMG.sneaker,
      sortOrder: 2,
    },
    {
      name: 'Timepieces',
      slug: 'timepieces',
      description: 'Brushed steel chronographs and sapphire-glass automatic watches.',
      imageUrl: IMG.watch,
      sortOrder: 3,
    },
    {
      name: 'Carry',
      slug: 'carry',
      description: 'Ballistic nylon weekenders, backpacks, and structured leather goods.',
      imageUrl: IMG.bag,
      sortOrder: 4,
    },
    {
      name: 'Lighting',
      slug: 'lighting',
      description: 'Cantilevered anodized desk lamps and warm architectural fixtures.',
      imageUrl: IMG.lamp,
      sortOrder: 5,
    },
  ];

  const categoryMap = new Map<string, number>();
  for (const cat of categoryDefs) {
    const inserted = await db
      .insert(categories)
      .values(cat)
      .onConflictDoNothing({ target: categories.slug })
      .returning({ id: categories.id, slug: categories.slug });
    if (inserted[0]) {
      categoryMap.set(inserted[0].slug, inserted[0].id);
    } else {
      const existing = await db.select().from(categories).where(eq(categories.slug, cat.slug)).limit(1);
      if (existing[0]) categoryMap.set(cat.slug, existing[0].id);
    }
  }

  const productDefs = [
    {
      sku: 'KV-AUD-001',
      name: 'Aurelia One Wireless Headphones',
      slug: 'aurelia-one-wireless-headphones',
      subtitle: 'Adaptive ANC · Anodized Aluminum · 42h Battery',
      description:
        'Machined from bead-blasted 6061 aluminum with replaceable lambskin cushions. Dual-feed hybrid active noise cancellation pairs with custom 40mm beryllium-coated drivers for uncolored studio fidelity anywhere.',
      categorySlug: 'audio',
      brand: 'KOVA Acoustics',
      priceCents: 38900,
      compareAtPriceCents: 44900,
      stock: 48,
      ratingAvg: '4.90',
      reviewCount: 2,
      isFeatured: true,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: false,
      images: [IMG.headphones, IMG.hero],
      specs: {
        Drivers: '40mm Beryllium-coated dynamic',
        Battery: '42 hours (ANC on) / 58 hours (off)',
        Connectivity: 'Bluetooth 5.4, USB-C Lossless, 3.5mm',
        Weight: '286 g',
        Materials: 'Anodized aluminum, lambskin, memory foam',
      },
      variants: [
        { label: 'Obsidian / Standard', size: 'Standard', color: 'Obsidian', colorHex: '#18181B', sku: 'KV-AUD-001-OB', priceDeltaCents: 0, stock: 24 },
        { label: 'Titanium / Standard', size: 'Standard', color: 'Titanium', colorHex: '#71717A', sku: 'KV-AUD-001-TI', priceDeltaCents: 2000, stock: 16 },
        { label: 'Slate / Standard', size: 'Standard', color: 'Slate', colorHex: '#334155', sku: 'KV-AUD-001-SL', priceDeltaCents: 0, stock: 8 },
      ],
    },
    {
      sku: 'KV-FTW-002',
      name: 'Strata Knit Runner',
      slug: 'strata-knit-runner',
      subtitle: 'Breathable Engineered Knit · Pebax Cushioning',
      description:
        'Designed for high-mileage comfort and architectural restraint. A single-piece breathable upper wraps the foot cleanly above suede mudguards and a dual-density matte charcoal outsole tuned for daily rebound.',
      categorySlug: 'footwear',
      brand: 'KOVA Motion',
      priceCents: 18500,
      compareAtPriceCents: 21000,
      stock: 64,
      ratingAvg: '4.80',
      reviewCount: 2,
      isFeatured: true,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: true,
      images: [IMG.sneaker, IMG.hero],
      specs: {
        Upper: 'Recycled 3D engineered knit + Italian suede',
        Midsole: 'Dual-density Pebax rebound foam',
        Drop: '8 mm heel-to-toe',
        Weight: '252 g (US 9)',
        Care: 'Spot clean with damp cloth',
      },
      variants: [
        { label: 'Chalk / US 8', size: 'US 8', color: 'Chalk Slate', colorHex: '#E4E4E7', sku: 'KV-FTW-002-C8', priceDeltaCents: 0, stock: 14 },
        { label: 'Chalk / US 9', size: 'US 9', color: 'Chalk Slate', colorHex: '#E4E4E7', sku: 'KV-FTW-002-C9', priceDeltaCents: 0, stock: 18 },
        { label: 'Chalk / US 10', size: 'US 10', color: 'Chalk Slate', colorHex: '#E4E4E7', sku: 'KV-FTW-002-C10', priceDeltaCents: 0, stock: 16 },
        { label: 'Charcoal / US 10', size: 'US 10', color: 'Charcoal', colorHex: '#27272A', sku: 'KV-FTW-002-K10', priceDeltaCents: 0, stock: 16 },
      ],
    },
    {
      sku: 'KV-WTC-003',
      name: 'Meridian 40 Chronograph',
      slug: 'meridian-40-chronograph',
      subtitle: '316L Brushed Steel · Domed Sapphire · 10 ATM',
      description:
        'A balanced 40mm chronograph inspired by mid-century observatory timers. Housed in satin-brushed 316L stainless steel with a matte charcoal dial, applied rhodium indices, and vegetable-tanned black calfskin strap.',
      categorySlug: 'timepieces',
      brand: 'KOVA Horology',
      priceCents: 46500,
      compareAtPriceCents: 52000,
      stock: 22,
      ratingAvg: '5.00',
      reviewCount: 2,
      isFeatured: true,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: true,
      images: [IMG.watch, IMG.hero],
      specs: {
        Case: '40mm 316L brushed stainless steel',
        Crystal: 'Domed anti-reflective sapphire',
        Movement: 'Japanese meca-quartz column chronograph',
        WaterResistance: '10 ATM / 100 meters',
        Strap: '20mm quick-release black calfskin',
      },
      variants: [
        { label: 'Black Calfskin / 40mm', size: '40mm', color: 'Black Leather', colorHex: '#18181B', sku: 'KV-WTC-003-BL', priceDeltaCents: 0, stock: 12 },
        { label: 'Steel Bracelet / 40mm', size: '40mm', color: 'Brushed Steel', colorHex: '#94A3B8', sku: 'KV-WTC-003-ST', priceDeltaCents: 4500, stock: 10 },
      ],
    },
    {
      sku: 'KV-CRY-004',
      name: 'Transit 38L Weekender',
      slug: 'transit-38l-weekender',
      subtitle: 'Ballistic Nylon · Full-Grain Handles · Carry-On Ready',
      description:
        'Engineered to hold four days of travel effortlessly while keeping a crisp architectural silhouette. Features a padded 16-inch laptop sleeve, weather-sealed gunmetal zippers, and detachable crossbody webbing strap.',
      categorySlug: 'carry',
      brand: 'KOVA Carry',
      priceCents: 24500,
      compareAtPriceCents: 28500,
      stock: 36,
      ratingAvg: '4.75',
      reviewCount: 1,
      isFeatured: true,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: false,
      images: [IMG.bag],
      specs: {
        Capacity: '38 Liters (cabin approved)',
        Fabric: '1680D water-resistant recycled ballistic nylon',
        Hardware: 'Brushed gunmetal YKK AquaGuard zippers',
        Dimensions: '53 × 30 × 24 cm',
        Laptop: 'Up to 16" suspended compartment',
      },
      variants: [
        { label: 'Slate Black / 38L', size: '38L', color: 'Slate Black', colorHex: '#1E293B', sku: 'KV-CRY-004-SB', priceDeltaCents: 0, stock: 22 },
        { label: 'Graphite / 38L', size: '38L', color: 'Graphite', colorHex: '#52525B', sku: 'KV-CRY-004-GR', priceDeltaCents: 0, stock: 14 },
      ],
    },
    {
      sku: 'KV-LGT-005',
      name: 'Cantilever Task Lamp',
      slug: 'cantilever-task-lamp',
      subtitle: 'Precision Hinge · CRI 97+ · Warm Dimming',
      description:
        'A sculptural studio task lamp crafted from extruded dark graphite aluminum. Dual friction-balanced hinges keep the beam effortlessly level while the capacitive dimmer glides smoothly from 2700K to 4000K.',
      categorySlug: 'lighting',
      brand: 'KOVA Studio',
      priceCents: 29500,
      compareAtPriceCents: null,
      stock: 28,
      ratingAvg: '4.90',
      reviewCount: 1,
      isFeatured: true,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: true,
      images: [IMG.lamp],
      specs: {
        ColorRendering: 'CRI 97+ glare-free linear LED',
        ColorTemp: '2700K – 4000K stepless dimming',
        Reach: '62 cm horizontal cantilever arm',
        Finish: 'Bead-blasted graphite anodizing',
        Lifespan: '50,000 rated hours',
      },
      variants: [
        { label: 'Graphite / Base Mount', size: 'Desk Base', color: 'Graphite', colorHex: '#3F3F46', sku: 'KV-LGT-005-GB', priceDeltaCents: 0, stock: 18 },
        { label: 'Obsidian / Clamp Mount', size: 'Edge Clamp', color: 'Obsidian', colorHex: '#09090B', sku: 'KV-LGT-005-OC', priceDeltaCents: -1500, stock: 10 },
      ],
    },
    {
      sku: 'KV-AUD-006',
      name: 'Aurelia Studio Monitor Edition',
      slug: 'aurelia-studio-monitor-edition',
      subtitle: 'Wired Reference Tuning · Coiled Braided Cable',
      description:
        'Built for mixing engineers and focused listening sessions. Features flat-response studio calibration, zero-latency braided dual-exit cable, and expanded acoustic vents for wider stereo imaging.',
      categorySlug: 'audio',
      brand: 'KOVA Acoustics',
      priceCents: 42900,
      compareAtPriceCents: 47900,
      stock: 19,
      ratingAvg: '4.85',
      reviewCount: 1,
      isFeatured: false,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: true,
      images: [IMG.hero, IMG.headphones],
      specs: {
        Impedance: '38 Ohms studio balanced',
        Response: '10 Hz – 42 kHz',
        Cable: '2.4m braided detachable OFC',
        Earpads: 'Velour + lambskin pair included',
        Warranty: '3-year hardware coverage',
      },
      variants: [
        { label: 'Matte Black / 3.5mm + 6.3mm', size: 'Standard', color: 'Matte Black', colorHex: '#18181B', sku: 'KV-AUD-006-MB', priceDeltaCents: 0, stock: 19 },
      ],
    },
    {
      sku: 'KV-FTW-007',
      name: 'Monolith Low Court Sneaker',
      slug: 'monolith-low-court-sneaker',
      subtitle: 'Minimalist Court Profile · Strobel Stitched Sole',
      description:
        'Refined low-top construction built around breathable knit paneling and structured heel stabilization. Pairs seamlessly from relaxed tailoring to weekend travel.',
      categorySlug: 'footwear',
      brand: 'KOVA Motion',
      priceCents: 16500,
      compareAtPriceCents: null,
      stock: 41,
      ratingAvg: '4.70',
      reviewCount: 0,
      isFeatured: false,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: false,
      images: [IMG.sneaker],
      specs: {
        Upper: 'Breathable technical weave',
        Lining: 'Moisture-wicking microfiber',
        Outsole: 'High-abrasion matte rubber',
        Origin: 'Hand-assembled in Portugal',
      },
      variants: [
        { label: 'Pure White / US 9', size: 'US 9', color: 'Pure White', colorHex: '#F4F4F5', sku: 'KV-FTW-007-W9', priceDeltaCents: 0, stock: 21 },
        { label: 'Slate / US 10', size: 'US 10', color: 'Slate', colorHex: '#64748B', sku: 'KV-FTW-007-S10', priceDeltaCents: 0, stock: 20 },
      ],
    },
    {
      sku: 'KV-WTC-008',
      name: 'Meridian Titanium Field Watch',
      slug: 'meridian-titanium-field-watch',
      subtitle: 'Grade 5 Titanium · Super-LumiNova · Ultra-Thin',
      description:
        'Light on the wrist yet engineered for extreme clarity. Bead-blasted titanium case pairs with a high-contrast anthracite dial and brushed integrated link bracelet.',
      categorySlug: 'timepieces',
      brand: 'KOVA Horology',
      priceCents: 54000,
      compareAtPriceCents: 59000,
      stock: 15,
      ratingAvg: '4.95',
      reviewCount: 0,
      isFeatured: false,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: false,
      images: [IMG.watch],
      specs: {
        Case: '39mm Grade 5 titanium',
        Thickness: '8.9 mm profile',
        Lume: 'Swiss Super-LumiNova BGW9',
        WaterResistance: '10 ATM',
      },
      variants: [
        { label: 'Titanium Link / 39mm', size: '39mm', color: 'Raw Titanium', colorHex: '#71717A', sku: 'KV-WTC-008-TL', priceDeltaCents: 0, stock: 15 },
      ],
    },
    {
      sku: 'KV-CRY-009',
      name: 'Transit Daily Commuter Tote',
      slug: 'transit-daily-commuter-tote',
      subtitle: 'Structured Upright Base · Magnetic Closure',
      description:
        'A sleek daily carry built to stand upright beside your desk. Internal bottle cradle, quick-stash transit pocket, and weatherproof woven shell protect gear across every commute.',
      categorySlug: 'carry',
      brand: 'KOVA Carry',
      priceCents: 14900,
      compareAtPriceCents: 17900,
      stock: 52,
      ratingAvg: '4.65',
      reviewCount: 0,
      isFeatured: false,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: true,
      images: [IMG.bag],
      specs: {
        Capacity: '18 Liters',
        Weight: '780 g',
        Fabric: 'Weather-sealed woven nylon',
        Laptop: 'Dedicated 15" padded sleeve',
      },
      variants: [
        { label: 'Obsidian / 18L', size: '18L', color: 'Obsidian', colorHex: '#18181B', sku: 'KV-CRY-009-OB', priceDeltaCents: 0, stock: 30 },
        { label: 'Ash / 18L', size: '18L', color: 'Ash', colorHex: '#94A3B8', sku: 'KV-CRY-009-AS', priceDeltaCents: 0, stock: 22 },
      ],
    },
    {
      sku: 'KV-LGT-010',
      name: 'Halo Linear Monitor Bar',
      slug: 'halo-linear-monitor-bar',
      subtitle: 'Asymmetric Optics · Zero Screen Glare',
      description:
        'Precision-milled aluminum desk illumination engineered to light your workspace without casting reflections on glass displays. Includes weighted desktop dimmer puck.',
      categorySlug: 'lighting',
      brand: 'KOVA Studio',
      priceCents: 12900,
      compareAtPriceCents: null,
      stock: 38,
      ratingAvg: '4.80',
      reviewCount: 0,
      isFeatured: false,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: true,
      images: [IMG.lamp],
      specs: {
        Length: '51 cm aluminum bar',
        Power: 'USB-C 5V / 1.5A',
        Optics: 'Asymmetric anti-glare lens',
        Control: 'Wireless rotary puck',
      },
      variants: [
        { label: 'Graphite / Standard', size: '51cm', color: 'Graphite', colorHex: '#27272A', sku: 'KV-LGT-010-GR', priceDeltaCents: 0, stock: 38 },
      ],
    },
    {
      sku: 'KV-AUD-011',
      name: 'Aurelia Acoustic Desk Stand',
      slug: 'aurelia-acoustic-desk-stand',
      subtitle: 'Solid Steel Weighted Base · Silicone Cradle',
      description:
        'Minimalist arched headphone stand machined from solid steel with a wide soft silicone rest that preserves headband leather tension over years of daily use.',
      categorySlug: 'audio',
      brand: 'KOVA Acoustics',
      priceCents: 6900,
      compareAtPriceCents: 8500,
      stock: 74,
      ratingAvg: '4.90',
      reviewCount: 0,
      isFeatured: false,
      isTrending: false,
      isBestSeller: false,
      isNewArrival: true,
      images: [IMG.headphones],
      specs: {
        Base: '1.1 kg weighted matte steel',
        Height: '27.5 cm',
        Finish: 'Micro-textured powder coat',
      },
      variants: [
        { label: 'Obsidian / One Size', size: 'One Size', color: 'Obsidian', colorHex: '#18181B', sku: 'KV-AUD-011-OB', priceDeltaCents: 0, stock: 74 },
      ],
    },
    {
      sku: 'KV-CRY-012',
      name: 'Transit Tech Organizer Folio',
      slug: 'transit-tech-organizer-folio',
      subtitle: 'Clamshell Zip · Elastic Cable Matrix',
      description:
        'Consolidates chargers, adapters, earbuds, SSDs, and pens inside a flat-opening ballistic nylon folio tailored to slide into any commuter bag or weekender.',
      categorySlug: 'carry',
      brand: 'KOVA Carry',
      priceCents: 5800,
      compareAtPriceCents: null,
      stock: 92,
      ratingAvg: '4.75',
      reviewCount: 0,
      isFeatured: false,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: false,
      images: [IMG.bag],
      specs: {
        Dimensions: '23 × 14 × 6 cm',
        Layout: '8 elastic loops + zippered mesh pocket',
        Material: 'Water-resistant recycled nylon',
      },
      variants: [
        { label: 'Slate Black / Compact', size: 'Compact', color: 'Slate Black', colorHex: '#0F172A', sku: 'KV-CRY-012-SB', priceDeltaCents: 0, stock: 92 },
      ],
    },
  ];

  const productIds: number[] = [];
  for (const p of productDefs) {
    const categoryId = categoryMap.get(p.categorySlug);
    if (!categoryId) continue;

    const inserted = await db
      .insert(products)
      .values({
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        subtitle: p.subtitle,
        description: p.description,
        categoryId,
        brand: p.brand,
        priceCents: p.priceCents,
        compareAtPriceCents: p.compareAtPriceCents,
        stock: p.stock,
        ratingAvg: p.ratingAvg,
        reviewCount: p.reviewCount,
        isFeatured: p.isFeatured,
        isTrending: p.isTrending,
        isBestSeller: p.isBestSeller,
        isNewArrival: p.isNewArrival,
        specsJson: Object.fromEntries(
          Object.entries(p.specs).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        ),
      })
      .onConflictDoNothing({ target: products.sku })
      .returning({ id: products.id });

    const productId = inserted[0]?.id;
    if (!productId) continue;
    productIds.push(productId);

    for (let i = 0; i < p.images.length; i++) {
      await db.insert(productImages).values({
        productId,
        url: p.images[i],
        alt: p.name,
        sortOrder: i,
        isPrimary: i === 0,
      });
    }

    for (const v of p.variants) {
      await db.insert(productVariants).values({
        productId,
        ...v,
      });
    }
  }

  // Seed verified reviews & Q&A on initial featured products
  if (productIds[0]) {
    await db.insert(reviews).values([
      {
        productId: productIds[0],
        authorName: 'Rohan Mehta',
        rating: 5,
        title: 'Balanced tuning and all-day clamping comfort',
        body: 'Wore these across a 14-hour flight without fatigue. The aluminum hinge tension feels built to last a decade and ANC handles cabin hum cleanly.',
        isVerifiedPurchase: true,
      },
      {
        productId: productIds[0],
        authorName: 'Elena Lindqvist',
        rating: 5,
        title: 'Quiet luxury acoustics',
        body: 'Refreshing not to have exaggerated bass. Vocals and acoustic recordings sound open and natural, and switching between laptop and phone is instant.',
        isVerifiedPurchase: true,
      },
    ]);
    await db.insert(productQuestions).values([
      {
        productId: productIds[0],
        authorName: 'Vikram S.',
        question: 'Can the lambskin ear cushions be replaced after extended wear?',
        answer: 'Yes, the ear cushions attach magnetically and snap off in seconds. Replacement pairs are always stocked in our Accessories catalog.',
        answeredAt: new Date(),
      },
    ]);
  }

  if (productIds[1]) {
    await db.insert(reviews).values([
      {
        productId: productIds[1],
        authorName: 'Arjun Nair',
        rating: 5,
        title: 'True to size with snappy heel rebound',
        body: 'Surprisingly versatile — clean enough for the office with tailored trousers and supportive enough for 8km evening walks.',
        isVerifiedPurchase: true,
      },
      {
        productId: productIds[1],
        authorName: 'Claire Moreau',
        rating: 4,
        title: 'Clean silhouette, breathable knit',
        body: 'The chalk and slate colorway looks even sharper in person. Half a size up works best if you prefer thicker wool socks.',
        isVerifiedPurchase: true,
      },
    ]);
  }

  if (productIds[2]) {
    await db.insert(reviews).values([
      {
        productId: productIds[2],
        authorName: 'Siddharth Rao',
        rating: 5,
        title: 'Exceptional finishing under natural light',
        body: 'The brushed chamfer edges rival pieces three times this price. Quick-release strap makes swapping between leather and steel effortless.',
        isVerifiedPurchase: true,
      },
      {
        productId: productIds[2],
        authorName: 'Hannah Brooks',
        rating: 5,
        title: 'Everyday heirloom feel',
        body: 'Crisp chronograph reset action and super legible dial even at dusk. Arrived in minimalist rigid packaging.',
        isVerifiedPurchase: true,
      },
    ]);
  }

  if (productIds[3]) {
    await db.insert(reviews).values([
      {
        productId: productIds[3],
        authorName: 'David Chen',
        rating: 5,
        title: 'Fits overhead effortlessly',
        body: 'Packed four outfits, dopp kit, and a 16-inch laptop with room to spare. Structured base never slumps on airport floors.',
        isVerifiedPurchase: true,
      },
    ]);
  }

  if (productIds[4]) {
    await db.insert(reviews).values([
      {
        productId: productIds[4],
        authorName: 'Ananya Kulkarni',
        rating: 5,
        title: 'Warm studio glow with zero desk clutter',
        body: 'The cantilevered arm glides effortlessly and stays exact where you position it. Color rendering makes sketching and reading much easier at night.',
        isVerifiedPurchase: true,
      },
    ]);
  }

  // Seed promotional coupons
  const couponDefs = [
    {
      code: 'WELCOME15',
      description: '15% off your first order over $100',
      discountType: 'percent',
      discountValue: 15,
      minSubtotalCents: 10000,
      maxDiscountCents: 10000,
      usageLimit: 500,
      isActive: true,
    },
    {
      code: 'KOVA50',
      description: '$50 off orders over $350',
      discountType: 'fixed',
      discountValue: 5000,
      minSubtotalCents: 35000,
      maxDiscountCents: 5000,
      usageLimit: 250,
      isActive: true,
    },
    {
      code: 'FREESHIP',
      description: '10% off seasonal essentials',
      discountType: 'percent',
      discountValue: 10,
      minSubtotalCents: 5000,
      maxDiscountCents: 5000,
      usageLimit: 1000,
      isActive: true,
    },
  ];
  for (const c of couponDefs) {
    await db.insert(coupons).values(c).onConflictDoNothing({ target: coupons.code });
  }

  // Seed store settings (editable from Admin Dashboard)
  const settings = [
    {
      key: 'announcement',
      valueJson: {
        enabled: true,
        text: 'Complimentary express shipping on orders over $250 · Use WELCOME15 for 15% off',
        linkText: 'Shop collection',
      },
    },
    {
      key: 'hero',
      valueJson: {
        kicker: 'Autumn / Winter Edition',
        title: 'Objects engineered for quiet daily performance',
        subtitle:
          'Precision acoustics, architectural footwear, mechanical timepieces, and studio lighting designed to age gracefully.',
        ctaLabel: 'Explore Collection',
        imageUrl: IMG.hero,
      },
    },
    {
      key: 'contact',
      valueJson: {
        email: 'support@kova-objects.com',
        phone: '+1 (415) 555-0194',
        address: '420 Mission Street, Suite 300, San Francisco, CA & Bengaluru Studio, IN',
        hours: 'Mon–Sat, 9:00 AM – 7:00 PM',
      },
    },
    {
      key: 'testimonials',
      valueJson: {
        items: [
          {
            name: 'Rohan Mehta',
            role: 'Principal Product Designer',
            location: 'Bengaluru',
            quote: 'Every object from KOVA arrives with thoughtful tolerances and zero visual noise. The Aurelia headphones replaced my studio cans.',
          },
          {
            name: 'Elena Lindqvist',
            role: 'Architect',
            location: 'Stockholm',
            quote: 'The Cantilever lamp casts the cleanest warm pool over blueprints without glare. Seamlessly elevates the entire studio desk.',
          },
          {
            name: 'David Chen',
            role: 'Creative Director',
            location: 'Singapore',
            quote: 'Travelled across six cities with the Transit 38L weekender. Still holds its exact crisp shape and shrugs off monsoon rain.',
          },
        ],
      },
    },
  ];
  for (const s of settings) {
    await db.insert(storeSettings).values(s).onConflictDoNothing({ target: storeSettings.key });
  }

  // Seed a sample demo customer & realistic historical orders for immediate Admin Dashboard analytics
  const [{ value: orderCount }] = await db.select({ value: count() }).from(orders);
  if (Number(orderCount) === 0 && productIds.length >= 5) {
    const demoCustomers = [
      { uid: 'seed-cust-1', email: 'rohan.mehta@example.com', name: 'Rohan Mehta', phone: '+91 98450 11223', city: 'Bengaluru', state: 'Karnataka', country: 'India', postalCode: '560001' },
      { uid: 'seed-cust-2', email: 'elena.l@example.com', name: 'Elena Lindqvist', phone: '+46 70 123 4567', city: 'Stockholm', state: 'Stockholm', country: 'Sweden', postalCode: '111 22' },
      { uid: 'seed-cust-3', email: 'david.chen@example.com', name: 'David Chen', phone: '+65 9123 4567', city: 'Singapore', state: 'Central', country: 'Singapore', postalCode: '049145' },
    ];

    const customerIds: number[] = [];
    for (const dc of demoCustomers) {
      const res = await db
        .insert(users)
        .values({
          uid: dc.uid,
          email: dc.email,
          name: dc.name,
          phone: dc.phone,
          role: 'customer',
          emailVerified: true,
        })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });
      if (res[0]) customerIds.push(res[0].id);
    }

    const seedOrders = [
      { num: 'KOVA-1041', daysAgo: 26, custIdx: 0, status: 'delivered', payMethod: 'razorpay', payStatus: 'paid', pIdx: 0, qty: 1, price: 38900, pName: 'Aurelia One Wireless Headphones', img: IMG.headphones },
      { num: 'KOVA-1042', daysAgo: 19, custIdx: 1, status: 'delivered', payMethod: 'stripe', payStatus: 'paid', pIdx: 4, qty: 2, price: 29500, pName: 'Cantilever Task Lamp', img: IMG.lamp },
      { num: 'KOVA-1043', daysAgo: 12, custIdx: 2, status: 'delivered', payMethod: 'stripe', payStatus: 'paid', pIdx: 2, qty: 1, price: 46500, pName: 'Meridian 40 Chronograph', img: IMG.watch },
      { num: 'KOVA-1044', daysAgo: 7, custIdx: 0, status: 'shipped', payMethod: 'razorpay', payStatus: 'paid', pIdx: 1, qty: 1, price: 18500, pName: 'Strata Knit Runner', img: IMG.sneaker },
      { num: 'KOVA-1045', daysAgo: 3, custIdx: 2, status: 'processing', payMethod: 'razorpay', payStatus: 'paid', pIdx: 3, qty: 1, price: 24500, pName: 'Transit 38L Weekender', img: IMG.bag },
      { num: 'KOVA-1046', daysAgo: 1, custIdx: 1, status: 'pending', payMethod: 'cod', payStatus: 'pending', pIdx: 0, qty: 1, price: 38900, pName: 'Aurelia One Wireless Headphones', img: IMG.headphones },
    ];

    for (const so of seedOrders) {
      const cust = demoCustomers[so.custIdx];
      const subtotal = so.price * so.qty;
      const shipping = subtotal >= 25000 ? 0 : 1500;
      const tax = Math.round(subtotal * 0.08);
      const total = subtotal + shipping + tax;
      const createdAt = new Date(Date.now() - so.daysAgo * 86400 * 1000);
      const addr = {
        fullName: cust.name,
        phone: cust.phone,
        line1: '18 Horizon Avenue',
        line2: 'Floor 4',
        city: cust.city,
        state: cust.state,
        postalCode: cust.postalCode,
        country: cust.country,
      };
      const [insertedOrder] = await db
        .insert(orders)
        .values({
          orderNumber: so.num,
          userId: customerIds[so.custIdx] ?? null,
          status: so.status,
          paymentMethod: so.payMethod,
          paymentStatus: so.payStatus,
          currency: 'USD',
          subtotalCents: subtotal,
          discountCents: 0,
          shippingCents: shipping,
          taxCents: tax,
          totalCents: total,
          shippingMethod: shipping === 0 ? 'express' : 'standard',
          shippingAddressJson: addr,
          billingAddressJson: addr,
          trackingNumber: so.status === 'shipped' || so.status === 'delivered' ? `KVTRK${so.num.slice(-4)}98` : '',
          customerEmail: cust.email,
          customerName: cust.name,
          customerPhone: cust.phone,
          createdAt,
          updatedAt: createdAt,
        })
        .onConflictDoNothing({ target: orders.orderNumber })
        .returning({ id: orders.id });

      if (insertedOrder) {
        await db.insert(orderItems).values({
          orderId: insertedOrder.id,
          productId: productIds[so.pIdx],
          productName: so.pName,
          variantLabel: 'Standard',
          sku: productDefs[so.pIdx].sku,
          unitPriceCents: so.price,
          quantity: so.qty,
          totalCents: subtotal,
          imageUrl: so.img,
        });
        await db.insert(payments).values({
          orderId: insertedOrder.id,
          provider: so.payMethod,
          providerOrderId: `ord_${so.num}`,
          providerPaymentId: so.payStatus === 'paid' ? `pay_${so.num}` : '',
          amountCents: total,
          currency: 'USD',
          status: so.payStatus,
          signatureVerified: so.payStatus === 'paid',
          createdAt,
        });
      }
    }
  }
}
