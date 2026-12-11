import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { KARNATAKA_DISTRICTS_META, resolveDistrictMeta } from '../market-prices/market.routes';

export const demandsRouter = Router();
export const cartRouter = Router();
export const communityRouter = Router();
export const logisticsRouter = Router();
export const kycRouter = Router();
export const traceabilityRouter = Router();

// --- Reverse Marketplace: Buyer Crop Demands & Farmer Quotes (#11, #19) ---
demandsRouter.get('/', async (_req, res) => {
  try {
    const demands = await prisma.buyerDemand.findMany({
      include: { quotes: { orderBy: { createdAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    return res.json({ demands });
  } catch {
    return res.json({ demands: [] });
  }
});

demandsRouter.post('/', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  const body = z.object({
    cropId: z.string().min(1),
    cropName: z.string().min(1),
    quantityQtl: z.coerce.number().positive(),
    maxPricePerQtl: z.coerce.number().positive(),
    quality: z.string().default('Grade A'),
    district: z.string().min(2),
    taluk: z.string().optional(),
    deliveryBy: z.string().optional(),
    notes: z.string().max(400).optional(),
  }).parse(req.body);

  const demand = await prisma.buyerDemand.create({
    data: { ...body, buyerId: req.user!.id },
  });
  return res.status(201).json({ demand });
});

demandsRouter.post('/:id/quotes', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const body = z.object({
    offeredPricePerQtl: z.coerce.number().positive(),
    quantityQtl: z.coerce.number().positive(),
    notes: z.string().max(300).optional(),
  }).parse(req.body);

  const quote = await prisma.demandQuote.create({
    data: {
      demandId: String(req.params.id),
      farmerId: req.user!.id,
      ...body,
    },
  });
  return res.status(201).json({ quote });
});

demandsRouter.patch('/quotes/:quoteId', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  const status = z.enum(['accepted', 'rejected']).parse(req.body?.status);
  const quote = await prisma.demandQuote.update({
    where: { id: String(req.params.quoteId) },
    data: { status },
  });
  if (status === 'accepted') {
    await prisma.buyerDemand.update({ where: { id: quote.demandId }, data: { status: 'fulfilled' } });
  }
  return res.json({ quote });
});

// --- Multi-Lot Buyer Cart (#17) ---
cartRouter.get('/', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  const items = await prisma.buyerCartItem.findMany({
    where: { buyerId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ items });
});

cartRouter.post('/', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  const body = z.object({
    productId: z.string().uuid(),
    quantity: z.coerce.number().positive(),
  }).parse(req.body);
  const item = await prisma.buyerCartItem.upsert({
    where: { buyerId_productId: { buyerId: req.user!.id, productId: body.productId } },
    update: { quantity: body.quantity },
    create: { buyerId: req.user!.id, productId: body.productId, quantity: body.quantity },
  });
  return res.status(201).json({ item });
});

cartRouter.delete('/:id', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  await prisma.buyerCartItem.deleteMany({ where: { id: String(req.params.id), buyerId: req.user!.id } });
  return res.json({ ok: true });
});

// --- Community Forum & Expert Helpline (#48) ---
communityRouter.get('/', async (_req, res) => {
  try {
    const posts = await prisma.communityPost.findMany({
      include: { replies: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return res.json({ posts });
  } catch {
    return res.json({ posts: [] });
  }
});

communityRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({
    category: z.string().min(2).max(50),
    title: z.string().min(3).max(160),
    body: z.string().min(5).max(3000),
    district: z.string().min(2),
  }).parse(req.body);
  const post = await prisma.communityPost.create({
    data: { ...body, authorId: req.user!.id },
  });
  return res.status(201).json({ post });
});

communityRouter.post('/:id/replies', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ body: z.string().min(2).max(1500) }).parse(req.body);
  const reply = await prisma.communityReply.create({
    data: {
      postId: String(req.params.id),
      authorId: req.user!.id,
      body: body.body,
      isExpert: req.user!.role === 'admin',
    },
  });
  return res.status(201).json({ reply });
});

communityRouter.post('/:id/upvote', requireAuth, async (req, res) => {
  const post = await prisma.communityPost.update({
    where: { id: String(req.params.id) },
    data: { upvotes: { increment: 1 } },
  });
  return res.json({ post });
});

// --- Transport Booking & Live Overpass Cold Storage / Agri Shops (#46, #51) ---
logisticsRouter.get('/transport', requireAuth, async (req: AuthedRequest, res) => {
  const bookings = await prisma.transportBooking.findMany({
    where: req.user!.role === 'admin' ? {} : { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ bookings });
});

logisticsRouter.post('/transport', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({
    orderId: z.string().optional(),
    cropName: z.string().min(2),
    weightQtl: z.coerce.number().positive(),
    vehicleType: z.string().min(2),
    pickupDistrict: z.string().min(2),
    pickupTaluk: z.string().min(2),
    dropLocation: z.string().min(2),
    pickupDate: z.string().min(4),
    notes: z.string().max(400).optional(),
  }).parse(req.body);
  const booking = await prisma.transportBooking.create({
    data: { ...body, userId: req.user!.id },
  });
  return res.status(201).json({ booking });
});

logisticsRouter.get('/osm-nearby', async (req, res) => {
  const kind = req.query.kind === 'cold_storage' ? 'cold_storage' : 'agri_shop';
  const rawDist = String(req.query.district || 'belagavi');
  const meta = resolveDistrictMeta(rawDist) || KARNATAKA_DISTRICTS_META[0];
  const lat = Number(req.query.lat) || meta.lat;
  const lng = Number(req.query.lng) || meta.lng;
  const radiusM = Math.min(50000, Math.max(5000, Number(req.query.radiusM || 25000)));

  const tagClause =
    kind === 'cold_storage'
      ? `node["industrial"="cold_storage"](around:${radiusM},${lat},${lng});way["industrial"="cold_storage"](around:${radiusM},${lat},${lng});node["building"="warehouse"](around:${radiusM},${lat},${lng});node["shop"="warehouse"](around:${radiusM},${lat},${lng});`
      : `node["shop"="agrarian"](around:${radiusM},${lat},${lng});node["shop"="farm"](around:${radiusM},${lat},${lng});node["amenity"="marketplace"](around:${radiusM},${lat},${lng});`;

  const query = `[out:json][timeout:12];(${tagClause});out center 20;`;

  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!r.ok) {
      return res.json({ source: 'openstreetmap_unavailable', places: [], district: meta.en });
    }
    const json = (await r.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    const places = (json.elements || [])
      .map((el) => ({
        id: `osm_${el.id}`,
        name: el.tags?.name || (kind === 'cold_storage' ? 'Cold Storage / Warehouse' : 'Agri Store / Market'),
        category: el.tags?.shop || el.tags?.industrial || el.tags?.amenity || el.tags?.building || kind,
        phone: el.tags?.phone || el.tags?.['contact:phone'] || '',
        lat: el.lat ?? el.center?.lat ?? lat,
        lng: el.lon ?? el.center?.lon ?? lng,
        address: el.tags?.['addr:full'] || el.tags?.['addr:street'] || meta.en,
        source: 'OpenStreetMap Live',
      }))
      .slice(0, 20);

    return res.json({ source: 'openstreetmap_overpass', district: meta.en, places });
  } catch {
    return res.json({ source: 'openstreetmap_unavailable', places: [], district: meta.en });
  }
});

// --- KYC Submission (#53) ---
kycRouter.get('/mine', requireAuth, async (req: AuthedRequest, res) => {
  const submissions = await prisma.kycSubmission.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ submissions });
});

kycRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({
    docType: z.enum(['FRUITS_FID', 'AADHAAR_MASKED', 'APMC_LICENSE', 'GST_REG']),
    docLast4: z.string().min(4).max(16),
    holderName: z.string().min(2).max(120),
    district: z.string().min(2),
    documentUrl: z.string().optional(),
  }).parse(req.body);

  const sub = await prisma.kycSubmission.create({
    data: { ...body, userId: req.user!.id },
  });
  return res.status(201).json({ submission: sub });
});

// --- Batch Traceability Public Lookup (#51) ---
traceabilityRouter.get('/:id', async (req, res) => {
  const id = String(req.params.id);
  try {
    const product = await prisma.product.findUnique({
      where: { id },
      include: { farmer: { select: { fullName: true, district: true, taluk: true, verified: true, trustScore: true } } },
    });
    if (product) return res.json({ type: 'product', verified: true, data: product });

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        events: { orderBy: { createdAt: 'asc' } },
        farmer: { select: { fullName: true, district: true, taluk: true, verified: true } },
      },
    });
    if (order) return res.json({ type: 'order', verified: true, data: order });
  } catch {
    // Non-UUID local ID or DB offline
  }
  return res.status(404).json({ verified: false, error: 'Traceability record not found in central PostgreSQL ledger' });
});
