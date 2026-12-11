import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { getAiKillSwitches, setInMemoryAiFlags, DEFAULT_AI_KILL_SWITCHES } from '../ai/copilot.routes';

export const adminRouter = Router();
export const supportRouter = Router();
export const reportsRouter = Router();

// Support Tickets (Farmer & Buyer)
supportRouter.get('/tickets', requireAuth, async (req: AuthedRequest, res) => {
  const tickets = await prisma.supportTicket.findMany({
    where: req.user!.role === 'admin' ? {} : { userId: req.user!.id },
    include: { user: { select: { fullName: true, email: true, role: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ tickets });
});

supportRouter.post('/tickets', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ category: z.string().min(2), subject: z.string().min(3), details: z.string().min(5) }).parse(req.body);
  const ticket = await prisma.supportTicket.create({ data: { ...body, userId: req.user!.id } });
  return res.status(201).json({ ticket });
});

// Business Reports (Farmer Profit & Buyer Purchase)
reportsRouter.get('/summary', requireAuth, async (req: AuthedRequest, res) => {
  if (req.user!.role === 'farmer') {
    const [expenses, incomes, orders] = await Promise.all([
      prisma.farmExpense.findMany({ where: { farmerId: req.user!.id } }),
      prisma.farmIncome.findMany({ where: { farmerId: req.user!.id } }),
      prisma.order.findMany({ where: { farmerId: req.user!.id }, include: { items: true } }),
    ]);
    return res.json({ role: 'farmer', expensesCount: expenses.length, incomesCount: incomes.length, ordersCount: orders.length, orders });
  }
  const orders = await prisma.order.findMany({ where: { buyerId: req.user!.id }, include: { items: true, farmer: { select: { fullName: true, district: true } } } });
  return res.json({ role: 'buyer', ordersCount: orders.length, orders });
});

// Admin Only Endpoints
adminRouter.use(requireAuth, requireRole('admin'));

async function logAdmin(adminId: string, action: string, targetId?: string, details?: Record<string, unknown>) {
  await prisma.adminLog.create({ data: { adminId, action, targetId: targetId || null, details: details as object | undefined } });
}

adminRouter.get('/overview', async (_req, res) => {
  const [users, products, orders, openTickets, aiMessages, aiFeedback] = await Promise.all([
    prisma.user.count(),
    prisma.product.count(),
    prisma.order.count(),
    prisma.supportTicket.count({ where: { status: 'open' } }),
    prisma.aiMessage.count(),
    prisma.aiFeedback.count(),
  ]);
  return res.json({ stats: { users, products, orders, openTickets, aiMessages, aiFeedback } });
});

adminRouter.get('/users', async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, fullName: true, role: true, district: true, taluk: true, verified: true, suspended: true, trustScore: true, completedOrders: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ users });
});

adminRouter.patch('/users/:id/verify', async (req: AuthedRequest, res) => {
  const verified = z.boolean().parse(req.body.verified);
  const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: { verified } });
  await logAdmin(req.user!.id, verified ? 'VERIFY_USER' : 'UNVERIFY_USER', user.id);
  return res.json({ user });
});

adminRouter.patch('/users/:id/suspend', async (req: AuthedRequest, res) => {
  const suspended = z.boolean().parse(req.body.suspended);
  const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: { suspended } });
  if (suspended) {
    await prisma.userSession.updateMany({ where: { userId: user.id }, data: { revoked: true } });
  }
  await logAdmin(req.user!.id, suspended ? 'SUSPEND_USER' : 'RESTORE_USER', user.id);
  return res.json({ user });
});

adminRouter.get('/listings', async (_req, res) => {
  const listings = await prisma.product.findMany({
    include: { farmer: { select: { fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ listings });
});

adminRouter.patch('/listings/:id/status', async (req: AuthedRequest, res) => {
  const status = z.enum(['active', 'paused', 'flagged', 'closed']).parse(req.body.status);
  const listing = await prisma.product.update({ where: { id: String(req.params.id) }, data: { status } });
  await logAdmin(req.user!.id, 'MODERATE_LISTING', listing.id, { status });
  return res.json({ listing });
});

adminRouter.get('/orders', async (_req, res) => {
  const orders = await prisma.order.findMany({
    include: {
      buyer: { select: { fullName: true } },
      farmer: { select: { fullName: true } },
      items: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return res.json({ orders });
});

adminRouter.patch('/tickets/:id', async (req: AuthedRequest, res) => {
  const body = z.object({ status: z.enum(['open', 'resolved', 'dismissed']), adminNote: z.string().optional() }).parse(req.body);
  const ticket = await prisma.supportTicket.update({ where: { id: String(req.params.id) }, data: body });
  await logAdmin(req.user!.id, 'UPDATE_SUPPORT_TICKET', ticket.id, body);
  return res.json({ ticket });
});

adminRouter.get('/ai-monitor', async (_req, res) => {
  const [recentMessages, feedback] = await Promise.all([
    prisma.aiMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.aiFeedback.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
  ]);
  return res.json({ recentMessages, feedback });
});

adminRouter.get('/logs', async (_req, res) => {
  const logs = await prisma.adminLog.findMany({
    include: { admin: { select: { fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return res.json({ logs });
});

adminRouter.get('/settings', async (_req, res) => {
  const settings = await prisma.platformSetting.findMany();
  return res.json({ settings });
});

adminRouter.put('/settings/:key', async (req: AuthedRequest, res) => {
  const key = String(req.params.key);
  const setting = await prisma.platformSetting.upsert({
    where: { key },
    update: { valueJson: req.body.value },
    create: { key, valueJson: req.body.value },
  });
  await logAdmin(req.user!.id, 'UPDATE_SETTING', key);
  return res.json({ setting });
});

adminRouter.get('/feature-flags', async (_req, res) => {
  const flags = await getAiKillSwitches();
  return res.json({ flags });
});

adminRouter.patch('/feature-flags', async (req: AuthedRequest, res) => {
  const schema = z.object({
    copilotEnabled: z.boolean().optional(),
    leafScannerEnabled: z.boolean().optional(),
    ocrScannerEnabled: z.boolean().optional(),
    qualityGraderEnabled: z.boolean().optional(),
    mandiGeminiEnabled: z.boolean().optional(),
    translationEnabled: z.boolean().optional(),
    voiceAssistantEnabled: z.boolean().optional(),
  });
  const patch = schema.parse(req.body || {});
  const next = setInMemoryAiFlags({ ...DEFAULT_AI_KILL_SWITCHES, ...(await getAiKillSwitches()), ...patch });
  await prisma.platformSetting
    .upsert({
      where: { key: 'ai_kill_switches' },
      update: { valueJson: next },
      create: { key: 'ai_kill_switches', valueJson: next },
    })
    .catch(() => undefined);
  await logAdmin(req.user!.id, 'UPDATE_AI_KILL_SWITCHES', 'ai_kill_switches', next).catch(() => undefined);
  return res.json({ flags: next });
});

adminRouter.get('/callbacks', async (_req, res) => {
  const callbacks = await prisma.agentCallbackRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return res.json({ callbacks });
});

adminRouter.patch('/callbacks/:id', async (req: AuthedRequest, res) => {
  const body = z.object({
    status: z.enum(['pending', 'assigned', 'completed', 'cancelled']),
    assignedAgent: z.string().optional(),
    adminNote: z.string().optional(),
  }).parse(req.body);
  const callbackRequest = await prisma.agentCallbackRequest.update({
    where: { id: String(req.params.id) },
    data: body,
  });
  await logAdmin(req.user!.id, 'UPDATE_AGENT_CALLBACK', callbackRequest.id, body);
  return res.json({ callbackRequest });
});

adminRouter.get('/kyc', async (_req, res) => {
  const submissions = await prisma.kycSubmission.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return res.json({ submissions });
});

adminRouter.patch('/kyc/:id', async (req: AuthedRequest, res) => {
  const body = z.object({
    status: z.enum(['pending', 'approved', 'rejected']),
    reviewNote: z.string().optional(),
  }).parse(req.body);
  const submission = await prisma.kycSubmission.update({
    where: { id: String(req.params.id) },
    data: body,
  });
  await prisma.user.update({
    where: { id: submission.userId },
    data: { verified: body.status === 'approved' },
  });
  await logAdmin(req.user!.id, 'REVIEW_KYC', submission.id, body);
  return res.json({ submission });
});

adminRouter.get('/demands', async (_req, res) => {
  const demands = await prisma.buyerDemand.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return res.json({ demands });
});

adminRouter.patch('/demands/:id', async (req: AuthedRequest, res) => {
  const status = z.enum(['open', 'fulfilled', 'closed', 'flagged']).parse(req.body?.status);
  const demand = await prisma.buyerDemand.update({ where: { id: String(req.params.id) }, data: { status } });
  await logAdmin(req.user!.id, 'MODERATE_DEMAND', demand.id, { status });
  return res.json({ demand });
});
