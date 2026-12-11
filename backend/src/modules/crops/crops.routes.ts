import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const cropsRouter = Router();
export const harvestRouter = Router();

const cropSchema = z.object({
  farmId: z.string().uuid(),
  cropId: z.string().min(1),
  cropName: z.string().min(2),
  variety: z.string().optional(),
  season: z.string().min(2),
  sowingDate: z.string(),
  expectedHarvestDate: z.string().optional(),
  areaAcres: z.number().positive(),
});

const activitySchema = z.object({
  activityType: z.string().min(2),
  title: z.string().min(2),
  scheduledAt: z.string(),
  notes: z.string().optional(),
});

cropsRouter.get('/', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const crops = await prisma.farmCrop.findMany({
    where: { farm: { farmerId: req.user!.id } },
    include: { farm: { select: { name: true, district: true } }, activities: { orderBy: { scheduledAt: 'asc' } }, harvests: true },
    orderBy: { sowingDate: 'desc' },
  });
  return res.json({ crops });
});

cropsRouter.post('/', requireAuth, requireRole('farmer'), validateBody(cropSchema), async (req: AuthedRequest, res) => {
  const farm = await prisma.farm.findUnique({ where: { id: req.body.farmId } });
  if (!farm || farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Farm not found' });
  const crop = await prisma.farmCrop.create({
    data: {
      ...req.body,
      sowingDate: new Date(req.body.sowingDate),
      expectedHarvestDate: req.body.expectedHarvestDate ? new Date(req.body.expectedHarvestDate) : null,
    },
  });
  return res.status(201).json({ crop });
});

cropsRouter.patch('/:id/status', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const existing = await prisma.farmCrop.findUnique({ where: { id: String(req.params.id) }, include: { farm: true } });
  if (!existing || existing.farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Crop not found' });
  const status = z.enum(['planned', 'growing', 'ready_to_harvest', 'harvested', 'archived']).parse(req.body.status);
  const updated = await prisma.farmCrop.update({ where: { id: existing.id }, data: { status } });
  return res.json({ crop: updated });
});

// Farming Calendar / Activities
cropsRouter.get('/calendar', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const activities = await prisma.cropActivity.findMany({
    where: { farmCrop: { farm: { farmerId: req.user!.id } } },
    include: { farmCrop: { select: { cropName: true, farm: { select: { name: true } } } } },
    orderBy: { scheduledAt: 'asc' },
  });
  return res.json({ activities });
});

cropsRouter.post('/:id/activities', requireAuth, requireRole('farmer'), validateBody(activitySchema), async (req: AuthedRequest, res) => {
  const existing = await prisma.farmCrop.findUnique({ where: { id: String(req.params.id) }, include: { farm: true } });
  if (!existing || existing.farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Crop not found' });
  const activity = await prisma.cropActivity.create({
    data: { ...req.body, farmCropId: existing.id, scheduledAt: new Date(req.body.scheduledAt) },
  });
  return res.status(201).json({ activity });
});

cropsRouter.patch('/activities/:activityId/toggle', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const act = await prisma.cropActivity.findUnique({ where: { id: String(req.params.activityId) }, include: { farmCrop: { include: { farm: true } } } });
  if (!act || act.farmCrop.farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Activity not found' });
  const updated = await prisma.cropActivity.update({
    where: { id: act.id },
    data: { completed: !act.completed, completedAt: !act.completed ? new Date() : null },
  });
  return res.json({ activity: updated });
});

// Harvest Management
const harvestSchema = z.object({
  farmCropId: z.string().uuid(),
  harvestDate: z.string(),
  quantity: z.number().positive(),
  unit: z.string().default('quintal'),
  qualityGrade: z.string().optional(),
  notes: z.string().optional(),
});

harvestRouter.get('/', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const harvests = await prisma.harvestRecord.findMany({
    where: { farmCrop: { farm: { farmerId: req.user!.id } } },
    include: { farmCrop: { select: { cropName: true, farm: { select: { name: true } } } } },
    orderBy: { harvestDate: 'desc' },
  });
  return res.json({ harvests });
});

harvestRouter.post('/', requireAuth, requireRole('farmer'), validateBody(harvestSchema), async (req: AuthedRequest, res) => {
  const crop = await prisma.farmCrop.findUnique({ where: { id: req.body.farmCropId }, include: { farm: true } });
  if (!crop || crop.farm.farmerId !== req.user!.id) return res.status(404).json({ error: 'Crop not found' });
  const harvest = await prisma.$transaction(async (tx) => {
    const rec = await tx.harvestRecord.create({
      data: { ...req.body, harvestDate: new Date(req.body.harvestDate) },
    });
    await tx.farmCrop.update({ where: { id: crop.id }, data: { status: 'harvested' } });
    return rec;
  });
  return res.status(201).json({ harvest });
});
