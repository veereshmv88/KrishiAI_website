import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth, requireRole } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { emitToUser } from '../../sockets';

export const purchaseRequestsRouter = Router();
export const ordersRouter = Router();

const createRequestSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().positive(),
  offeredPrice: z.number().positive(),
  message: z.string().max(600).optional(),
  idempotencyKey: z.string().min(6).max(120).optional(),
});

// Buyer submits purchase request
purchaseRequestsRouter.post('/', requireAuth, requireRole('buyer'), validateBody(createRequestSchema), async (req: AuthedRequest, res) => {
  const { productId, quantity, offeredPrice, message, idempotencyKey } = req.body;
  if (idempotencyKey) {
    const dup = await prisma.purchaseRequest.findUnique({ where: { idempotencyKey } });
    if (dup) return res.json({ request: dup, deduplicated: true });
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.status !== 'active') {
    return res.status(400).json({ error: 'Product is not available' });
  }
  if (Number(product.quantity) < quantity) {
    return res.status(400).json({ error: `Requested quantity (${quantity}) exceeds available stock (${product.quantity})` });
  }

  const created = await prisma.purchaseRequest.create({
    data: {
      productId: product.id,
      buyerId: req.user!.id,
      farmerId: product.farmerId,
      quantity,
      unit: product.unit,
      offeredPrice,
      message: message || null,
      idempotencyKey: idempotencyKey || null,
      status: Number(product.pricePerUnit) === offeredPrice ? 'pending' : 'negotiating',
    },
    include: { product: true },
  });

  const notif = await prisma.notification.create({
    data: {
      userId: product.farmerId,
      title: 'New Purchase Request',
      body: `${req.user!.fullName} requested ${quantity} ${product.unit} of ${product.title} at ₹${offeredPrice}.`,
      linkView: 'buyer_requests',
    },
  });
  emitToUser(product.farmerId, 'notification', notif);
  emitToUser(product.farmerId, 'purchase_request_created', created);

  return res.status(201).json({ request: created });
});

purchaseRequestsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const where = req.user!.role === 'farmer'
    ? { farmerId: req.user!.id }
    : req.user!.role === 'buyer'
      ? { buyerId: req.user!.id }
      : {};
  const requests = await prisma.purchaseRequest.findMany({
    where,
    include: {
      product: { select: { id: true, title: true, cropId: true, pricePerUnit: true, unit: true, quantity: true } },
      buyer: { select: { id: true, fullName: true, district: true, trustScore: true } },
      farmer: { select: { id: true, fullName: true, district: true, trustScore: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ requests });
});

// Farmer negotiates or rejects a request
purchaseRequestsRouter.patch('/:id/negotiate', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const offeredPrice = z.number().positive().parse(req.body.offeredPrice);
  const existing = await prisma.purchaseRequest.findUnique({ where: { id: String(req.params.id) }, include: { product: true } });
  if (!existing || existing.farmerId !== req.user!.id) return res.status(404).json({ error: 'Request not found' });
  if (!['pending', 'negotiating'].includes(existing.status)) return res.status(400).json({ error: 'Request is already finalized' });

  const updated = await prisma.purchaseRequest.update({
    where: { id: existing.id },
    data: { offeredPrice, status: 'negotiating' },
  });
  const notif = await prisma.notification.create({
    data: {
      userId: existing.buyerId,
      title: 'Price Counter Offer',
      body: `Farmer countered ₹${offeredPrice}/${existing.unit} for ${existing.product.title}.`,
      linkView: 'orders',
    },
  });
  emitToUser(existing.buyerId, 'notification', notif);
  return res.json({ request: updated });
});

purchaseRequestsRouter.post('/:id/reject', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  const existing = await prisma.purchaseRequest.findUnique({ where: { id: String(req.params.id) }, include: { product: true } });
  if (!existing || existing.farmerId !== req.user!.id) return res.status(404).json({ error: 'Request not found' });
  if (!['pending', 'negotiating'].includes(existing.status)) return res.status(400).json({ error: 'Request cannot be rejected' });

  const updated = await prisma.purchaseRequest.update({ where: { id: existing.id }, data: { status: 'rejected' } });
  const notif = await prisma.notification.create({
    data: {
      userId: existing.buyerId,
      title: 'Purchase Request Declined',
      body: `Your request for ${existing.product.title} was declined by the farmer.`,
      linkView: 'orders',
    },
  });
  emitToUser(existing.buyerId, 'notification', notif);
  return res.json({ request: updated });
});

/**
 * Atomic PostgreSQL Transaction:
 * Accepts purchase request, prevents double-acceptance/negative stock under concurrency,
 * deducts listing stock, snapshots OrderItem, and logs OrderEvents.
 */
ordersRouter.post('/accept-request/:requestId', requireAuth, requireRole('farmer'), async (req: AuthedRequest, res) => {
  try {
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined;
    if (idempotencyKey) {
      const existingOrd = await prisma.order.findUnique({ where: { idempotencyKey }, include: { items: true, events: true } });
      if (existingOrd) return res.json({ order: existingOrd, deduplicated: true });
    }

    const result = await prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseRequest.findUnique({
        where: { id: String(req.params.requestId) },
        include: { product: true },
      });
      if (!pr || pr.farmerId !== req.user!.id) {
        throw new Error('Purchase request not found');
      }
      if (!['pending', 'negotiating'].includes(pr.status)) {
        throw new Error('Purchase request already processed');
      }

      // Atomic conditional stock deduction prevents race conditions / negative stock
      const stockUpdate = await tx.product.updateMany({
        where: {
          id: pr.productId,
          status: 'active',
          quantity: { gte: pr.quantity },
        },
        data: {
          quantity: { decrement: pr.quantity },
        },
      });
      if (stockUpdate.count === 0) {
        throw new Error('Insufficient stock or listing no longer active');
      }

      const freshProd = await tx.product.findUnique({ where: { id: pr.productId } });
      if (freshProd && Number(freshProd.quantity) <= 0) {
        await tx.product.update({ where: { id: freshProd.id }, data: { status: 'sold' } });
      }

      await tx.purchaseRequest.update({ where: { id: pr.id }, data: { status: 'confirmed' } });

      const totalAmount = Number((Number(pr.quantity) * Number(pr.offeredPrice)).toFixed(2));
      const order = await tx.order.create({
        data: {
          purchaseRequestId: pr.id,
          buyerId: pr.buyerId,
          farmerId: pr.farmerId,
          totalAmount,
          status: 'confirmed',
          stageIndex: 2,
          idempotencyKey: idempotencyKey || null,
          items: {
            create: {
              productId: pr.productId,
              productTitle: pr.product.title,
              cropId: pr.product.cropId,
              quantity: pr.quantity,
              unit: pr.unit,
              unitPrice: pr.offeredPrice,
              subtotal: totalAmount,
            },
          },
          events: {
            create: [
              { stageKey: 'request_submitted', note: 'Buyer submitted request', actorId: pr.buyerId },
              { stageKey: 'farmer_accepted', note: 'Farmer accepted request', actorId: pr.farmerId },
              { stageKey: 'order_confirmed', note: 'Stock reserved & order confirmed', actorId: pr.farmerId },
            ],
          },
        },
        include: { items: true, events: true },
      });

      return order;
    });

    const notif = await prisma.notification.create({
      data: {
        userId: result.buyerId,
        title: 'Order Confirmed',
        body: `Farmer accepted your request. Total: ₹${result.totalAmount}.`,
        linkView: 'orders',
      },
    });
    emitToUser(result.buyerId, 'notification', notif);
    emitToUser(result.buyerId, 'order_updated', result);

    return res.status(201).json({ order: result });
  } catch (err) {
    return res.status(400).json({ error: (err as Error).message });
  }
});

// List orders (reveals peer phone numbers strictly for confirmed/active orders!)
ordersRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const where = req.user!.role === 'farmer'
    ? { farmerId: req.user!.id }
    : req.user!.role === 'buyer'
      ? { buyerId: req.user!.id }
      : {};
  const orders = await prisma.order.findMany({
    where,
    include: {
      items: true,
      events: { orderBy: { createdAt: 'asc' } },
      buyer: { select: { id: true, fullName: true, phone: true, district: true, trustScore: true } },
      farmer: { select: { id: true, fullName: true, phone: true, district: true, trustScore: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ orders });
});

const STAGE_TRANSITIONS: Record<number, { status: 'preparing' | 'ready_for_pickup' | 'in_transit' | 'delivered' | 'completed'; key: string }> = {
  3: { status: 'preparing', key: 'preparing_crop' },
  4: { status: 'ready_for_pickup', key: 'ready_for_pickup' },
  5: { status: 'in_transit', key: 'in_transit' },
  6: { status: 'delivered', key: 'delivered' },
  7: { status: 'completed', key: 'completed' },
};

ordersRouter.patch('/:id/stage', requireAuth, async (req: AuthedRequest, res) => {
  const nextStage = z.number().int().min(3).max(7).parse(req.body.stageIndex);
  const ord = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!ord) return res.status(404).json({ error: 'Order not found' });
  if (ord.farmerId !== req.user!.id && ord.buyerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (nextStage <= ord.stageIndex) {
    return res.status(400).json({ error: 'Invalid backward order stage transition' });
  }
  const meta = STAGE_TRANSITIONS[nextStage];
  const updated = await prisma.order.update({
    where: { id: ord.id },
    data: {
      stageIndex: nextStage,
      status: meta.status,
      events: { create: { stageKey: meta.key, actorId: req.user!.id } },
    },
    include: { items: true, events: { orderBy: { createdAt: 'asc' } } },
  });

  const peerId = req.user!.id === ord.farmerId ? ord.buyerId : ord.farmerId;
  emitToUser(peerId, 'order_updated', updated);
  return res.json({ order: updated });
});

// Prototype-only Demo Payment Endpoint (never collects real card/UPI credentials)
ordersRouter.post('/:id/demo-payment', requireAuth, requireRole('buyer'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    paymentMethod: z.string().min(2).max(80),
    paymentStatus: z.enum([
      'Demo Payment Pending',
      'Demo Payment Successful',
      'Demo Payment Failed',
      'Cash Payment Pending',
      'Cash Payment Collected',
    ]),
  });
  const body = schema.parse(req.body);
  const ord = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!ord || ord.buyerId !== req.user!.id) return res.status(404).json({ error: 'Order not found' });

  const demoTxnRef = `DEMO-PROTO-${Date.now().toString(36).toUpperCase()}`;
  const updated = await prisma.order.update({
    where: { id: ord.id },
    data: {
      paymentMethod: body.paymentMethod,
      paymentStatus: body.paymentStatus,
      demoTxnRef,
    },
  });
  emitToUser(ord.farmerId, 'order_updated', updated);
  return res.json({
    order: updated,
    notice: 'DEMO TRANSACTION – NO REAL MONEY TRANSFERRED',
  });
});

// Order-verified Review Submission
ordersRouter.post('/:id/review', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(400).optional() }).parse(req.body);
  const ord = await prisma.order.findUnique({ where: { id: String(req.params.id) } });
  if (!ord || (ord.buyerId !== req.user!.id && ord.farmerId !== req.user!.id)) {
    return res.status(404).json({ error: 'Order not found' });
  }
  const targetId = req.user!.id === ord.buyerId ? ord.farmerId : ord.buyerId;
  const review = await prisma.$transaction(async (tx) => {
    const rev = await tx.review.create({
      data: { orderId: ord.id, reviewerId: req.user!.id, targetId, rating: body.rating, comment: body.comment || null },
    });
    const agg = await tx.review.aggregate({ where: { targetId }, _avg: { rating: true }, _count: true });
    await tx.user.update({
      where: { id: targetId },
      data: {
        trustScore: agg._avg.rating ? Number(agg._avg.rating.toFixed(2)) : body.rating,
        completedOrders: agg._count,
      },
    });
    return rev;
  });
  return res.status(201).json({ review });
});
