import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

const router = Router();

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(10).max(16).optional(),
  district: z.string().min(2).optional(),
  taluk: z.string().min(2).optional(),
  village: z.string().optional(),
  preferredLanguage: z.enum(['kn', 'en']).optional(),
  textSize: z.enum(['normal', 'large', 'xlarge']).optional(),
  highContrast: z.boolean().optional(),
  orgName: z.string().optional(),
});

router.patch('/profile', requireAuth, validateBody(updateProfileSchema), async (req: AuthedRequest, res) => {
  const { orgName, ...userFields } = req.body;
  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: userFields,
    select: {
      id: true, email: true, role: true, fullName: true, phone: true, district: true, taluk: true,
      village: true, preferredLanguage: true, textSize: true, highContrast: true, verified: true, trustScore: true,
    },
  });
  if (orgName !== undefined) {
    if (req.user!.role === 'farmer') {
      await prisma.farmerProfile.upsert({
        where: { userId: req.user!.id },
        update: { farmName: orgName },
        create: { userId: req.user!.id, farmName: orgName },
      });
    } else if (req.user!.role === 'buyer') {
      await prisma.buyerProfile.upsert({
        where: { userId: req.user!.id },
        update: { businessName: orgName },
        create: { userId: req.user!.id, businessName: orgName },
      });
    }
  }
  return res.json({ user: updated });
});

// Supplier Discovery (mask phone numbers — only disclosed via accepted order endpoints)
router.get('/suppliers', requireAuth, async (req, res) => {
  const district = typeof req.query.district === 'string' ? req.query.district : undefined;
  const farmers = await prisma.user.findMany({
    where: { role: 'farmer', suspended: false, ...(district ? { district } : {}) },
    select: {
      id: true, fullName: true, district: true, taluk: true, verified: true, trustScore: true, completedOrders: true,
      farmerProfile: { select: { farmName: true, primaryCrops: true } },
      products: { where: { status: 'active' }, select: { id: true, title: true, cropId: true, quantity: true, unit: true, pricePerUnit: true } },
    },
    take: 50,
  });
  return res.json({ suppliers: farmers });
});

export default router;
