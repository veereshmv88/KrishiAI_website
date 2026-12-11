import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const farmsRouter = Router();
export const soilRouter = Router();

const farmSchema = z.object({
  name: z.string().min(2).max(120),
  areaAcres: z.number().positive(),
  district: z.string().min(2),
  taluk: z.string().min(2),
  village: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  soilType: z.string().optional(),
  irrigationType: z.string().optional(),
  notes: z.string().optional(),
});

farmsRouter.get('/', requireAuth, requireRole('farmer', 'admin'), async (req: AuthedRequest, res) => {
  const farms = await prisma.farm.findMany({
    where: req.user!.role === 'admin' ? {} : { farmerId: req.user!.id },
    include: { crops: true, soilReports: { orderBy: { testedAt: 'desc' }, take: 3 } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ farms });
});

farmsRouter.post('/', requireAuth, requireRole('farmer'), validateBody(farmSchema), async (req: AuthedRequest, res) => {
  const farm = await prisma.farm.create({
    data: { ...req.body, farmerId: req.user!.id },
  });
  return res.status(201).json({ farm });
});

farmsRouter.patch('/:id', requireAuth, requireRole('farmer'), validateBody(farmSchema.partial()), async (req: AuthedRequest, res) => {
  const existing = await prisma.farm.findUnique({ where: { id: String(req.params.id) } });
  if (!existing || existing.farmerId !== req.user!.id) return res.status(404).json({ error: 'Farm not found' });
  const farm = await prisma.farm.update({ where: { id: existing.id }, data: req.body });
  return res.json({ farm });
});

farmsRouter.delete('/:id', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const existing = await prisma.farm.findUnique({ where: { id: String(req.params.id) } });
  if (!existing || existing.farmerId !== req.user!.id) return res.status(404).json({ error: 'Farm not found' });
  await prisma.farm.delete({ where: { id: existing.id } });
  return res.json({ ok: true });
});

const soilSchema = z.object({
  farmId: z.string().uuid(),
  testedAt: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  ph: z.number().min(0).max(14).optional(),
  organicCarbon: z.number().min(0).max(20).optional(),
  nitrogenLevel: z.string().optional(),
  phosphorusLevel: z.string().optional(),
  potassiumLevel: z.string().optional(),
  notes: z.string().optional(),
});

soilRouter.get('/', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const reports = await prisma.soilReport.findMany({
    where: { farm: { farmerId: req.user!.id } },
    include: { farm: { select: { name: true, district: true } } },
    orderBy: { testedAt: 'desc' },
  });
  return res.json({ reports });
});

soilRouter.post('/', requireAuth, requireRole('farmer'), validateBody(soilSchema), async (req: AuthedRequest, res) => {
  const farm = await prisma.farm.findUnique({ where: { id: req.body.farmId } });
  if (!farm || farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Farm not found' });
  const report = await prisma.soilReport.create({
    data: { ...req.body, testedAt: new Date(req.body.testedAt) },
  });
  return res.status(201).json({ report });
});
