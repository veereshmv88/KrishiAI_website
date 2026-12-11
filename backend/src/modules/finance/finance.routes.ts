import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const expensesRouter = Router();
export const incomeRouter = Router();

const EXPENSE_CATEGORIES = [
  'Seeds', 'Fertilizers', 'Pesticides', 'Labour', 'Irrigation',
  'Machinery', 'Equipment Rental', 'Electricity', 'Transportation', 'Land Preparation', 'Other',
] as const;

const expenseSchema = z.object({
  farmId: z.string().uuid().optional(),
  farmCropId: z.string().uuid().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().positive(),
  incurredAt: z.string(),
  description: z.string().optional(),
  receiptUrl: z.string().optional(),
});

expensesRouter.get('/', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const farmId = typeof req.query.farmId === 'string' ? req.query.farmId : undefined;
  const farmCropId = typeof req.query.farmCropId === 'string' ? req.query.farmCropId : undefined;
  const expenses = await prisma.farmExpense.findMany({
    where: { farmerId: req.user!.id, ...(farmId ? { farmId } : {}), ...(farmCropId ? { farmCropId } : {}) },
    include: { farm: { select: { name: true } }, farmCrop: { select: { cropName: true } } },
    orderBy: { incurredAt: 'desc' },
  });
  return res.json({ expenses, categories: EXPENSE_CATEGORIES });
});

expensesRouter.post('/', requireAuth, requireRole('farmer'), validateBody(expenseSchema), async (req: AuthedRequest, res) => {
  const expense = await prisma.farmExpense.create({
    data: { ...req.body, farmerId: req.user!.id, incurredAt: new Date(req.body.incurredAt) },
  });
  return res.status(201).json({ expense });
});

const incomeSchema = z.object({
  farmId: z.string().uuid().optional(),
  farmCropId: z.string().uuid().optional(),
  source: z.string().min(2),
  isEstimated: z.boolean().default(false),
  amount: z.number().positive(),
  receivedAt: z.string(),
  notes: z.string().optional(),
});

incomeRouter.get('/', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const [incomes, expenses, orders] = await Promise.all([
    prisma.farmIncome.findMany({ where: { farmerId: req.user!.id }, orderBy: { receivedAt: 'desc' } }),
    prisma.farmExpense.findMany({ where: { farmerId: req.user!.id } }),
    prisma.order.findMany({ where: { farmerId: req.user!.id, status: { in: ['confirmed', 'preparing', 'ready_for_pickup', 'in_transit', 'delivered', 'completed'] } } }),
  ]);

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const actualRecordedIncome = incomes.filter((i) => !i.isEstimated).reduce((s, i) => s + Number(i.amount), 0);
  const estimatedFutureRevenue = incomes.filter((i) => i.isEstimated).reduce((s, i) => s + Number(i.amount), 0);
  const confirmedOrdersRevenue = orders.reduce((s, o) => s + Number(o.totalAmount), 0);
  const actualGrossRevenue = Number((actualRecordedIncome + confirmedOrdersRevenue).toFixed(2));
  const netProfit = Number((actualGrossRevenue - totalExpenses).toFixed(2));

  return res.json({
    incomes,
    summary: {
      totalExpenses: Number(totalExpenses.toFixed(2)),
      actualRecordedIncome: Number(actualRecordedIncome.toFixed(2)),
      confirmedOrdersRevenue: Number(confirmedOrdersRevenue.toFixed(2)),
      actualGrossRevenue,
      estimatedFutureRevenue: Number(estimatedFutureRevenue.toFixed(2)),
      netProfit,
      note: 'Actual income is strictly separated from estimated future revenue.',
    },
  });
});

incomeRouter.post('/', requireAuth, requireRole('farmer'), validateBody(incomeSchema), async (req: AuthedRequest, res) => {
  const income = await prisma.farmIncome.create({
    data: { ...req.body, farmerId: req.user!.id, receivedAt: new Date(req.body.receivedAt) },
  });
  return res.status(201).json({ income });
});
