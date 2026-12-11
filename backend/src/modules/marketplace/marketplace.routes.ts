import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const marketplaceRouter = Router();
export const productsRouter = Router();

const createProductSchema = z.object({
  cropId: z.string().min(1),
  title: z.string().min(2).max(160),
  variety: z.string().optional(),
  quality: z.enum(['Grade A', 'Grade B', 'Organic']).default('Grade A'),
  quantity: z.number().positive(),
  unit: z.enum(['quintal', 'kg', 'ton']).default('quintal'),
  pricePerUnit: z.number().positive(),
  district: z.string().min(2),
  taluk: z.string().min(2),
  village: z.string().optional(),
  harvestDate: z.string().optional(),
  description: z.string().optional(),
  imageUrls: z.array(z.string()).max(5).optional(),
});

// Public / Shared marketplace search with pagination & multi-filter
marketplaceRouter.get('/', async (req, res) => {
  const { cropId, district, taluk, quality, q, minQty, maxPrice, page = '1', limit = '24' } = req.query;
  const take = Math.min(50, Math.max(1, Number(limit) || 24));
  const skip = (Math.max(1, Number(page) || 1) - 1) * take;

  const where: Record<string, unknown> = { status: 'active' };
  if (typeof cropId === 'string' && cropId) where.cropId = cropId;
  if (typeof district === 'string' && district) where.district = district;
  if (typeof taluk === 'string' && taluk) where.taluk = { equals: taluk, mode: 'insensitive' };
  if (typeof quality === 'string' && quality) where.quality = quality;
  if (minQty && Number(minQty) > 0) where.quantity = { gte: Number(minQty) };
  if (maxPrice && Number(maxPrice) > 0) where.pricePerUnit = { lte: Number(maxPrice) };
  if (typeof q === 'string' && q.trim()) {
    where.OR = [
      { title: { contains: q.trim(), mode: 'insensitive' } },
      { variety: { contains: q.trim(), mode: 'insensitive' } },
      { district: { contains: q.trim(), mode: 'insensitive' } },
      { taluk: { contains: q.trim(), mode: 'insensitive' } },
      { description: { contains: q.trim(), mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        farmer: { select: { id: true, fullName: true, district: true, taluk: true, verified: true, trustScore: true } },
        images: true,
      },
      orderBy: { createdAt: 'desc' },
      take,
      skip,
    }),
    prisma.product.count({ where }),
  ]);

  return res.json({ items, total, page: Number(page) || 1, limit: take });
});

marketplaceRouter.get('/saved', requireAuth, async (req: AuthedRequest, res) => {
  const saved = await prisma.savedItem.findMany({
    where: { userId: req.user!.id },
    include: { product: { include: { farmer: { select: { id: true, fullName: true, trustScore: true } }, images: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ saved });
});

marketplaceRouter.post('/saved/:productId', requireAuth, async (req: AuthedRequest, res) => {
  const productId = String(req.params.productId);
  const existing = await prisma.savedItem.findUnique({
    where: { userId_productId: { userId: req.user!.id, productId } },
  });
  if (existing) {
    await prisma.savedItem.delete({ where: { id: existing.id } });
    return res.json({ saved: false });
  }
  await prisma.savedItem.create({ data: { userId: req.user!.id, productId } });
  return res.json({ saved: true });
});

// Farmer Product CRUD
productsRouter.get('/mine', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const products = await prisma.product.findMany({
    where: { farmerId: req.user!.id },
    include: { images: true },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ products });
});

productsRouter.post('/', requireAuth, requireRole('farmer'), validateBody(createProductSchema), async (req: AuthedRequest, res) => {
  const { imageUrls, harvestDate, ...fields } = req.body;
  const product = await prisma.product.create({
    data: {
      ...fields,
      farmerId: req.user!.id,
      harvestDate: harvestDate ? new Date(harvestDate) : null,
      images: imageUrls?.length
        ? { create: imageUrls.map((url: string, idx: number) => ({ objectKey: `ext/${Date.now()}_${idx}`, url, isPrimary: idx === 0 })) }
        : undefined,
    },
    include: { images: true },
  });
  return res.status(201).json({ product });
});

productsRouter.patch('/:id', requireAuth, requireRole('farmer', 'admin'), async (req: AuthedRequest, res) => {
  const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  if (req.user!.role !== 'admin' && existing.farmerId !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const updateSchema = createProductSchema.partial().extend({
    status: z.enum(['active', 'paused', 'sold', 'flagged', 'closed']).optional(),
  });
  const parsed = updateSchema.parse(req.body);
  const { imageUrls: _imgs, harvestDate, ...data } = parsed;
  const updated = await prisma.product.update({
    where: { id: existing.id },
    data: { ...data, ...(harvestDate ? { harvestDate: new Date(harvestDate) } : {}) },
  });
  return res.json({ product: updated });
});

productsRouter.delete('/:id', requireAuth, requireRole('farmer', 'admin'), async (req: AuthedRequest, res) => {
  const existing = await prisma.product.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  if (req.user!.role !== 'admin' && existing.farmerId !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.product.delete({ where: { id: existing.id } });
  return res.json({ ok: true });
});
