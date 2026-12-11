import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { AuthedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { emitToConversation, emitToUser } from '../../sockets';

export const conversationsRouter = Router();
export const notificationsRouter = Router();

conversationsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const convs = await prisma.conversation.findMany({
    where: { OR: [{ farmerId: req.user!.id }, { buyerId: req.user!.id }] },
    include: {
      product: { select: { id: true, title: true, pricePerUnit: true, unit: true, district: true } },
      farmer: { select: { id: true, fullName: true } },
      buyer: { select: { id: true, fullName: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return res.json({ conversations: convs });
});

conversationsRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({
    productId: z.string().uuid(),
    farmerId: z.string().uuid().optional(),
    buyerId: z.string().uuid().optional(),
  }).parse(req.body);

  const product = await prisma.product.findUnique({ where: { id: body.productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const farmerId = product.farmerId;
  const buyerId = req.user!.role === 'buyer' ? req.user!.id : body.buyerId;
  if (!buyerId) return res.status(400).json({ error: 'buyerId required' });

  const conv = await prisma.conversation.upsert({
    where: { productId_farmerId_buyerId: { productId: product.id, farmerId, buyerId } },
    update: {},
    create: { productId: product.id, farmerId, buyerId },
  });
  return res.status(201).json({ conversation: conv });
});

conversationsRouter.get('/:id/messages', requireAuth, async (req: AuthedRequest, res) => {
  const conv = await prisma.conversation.findUnique({ where: { id: String(req.params.id) } });
  if (!conv || (conv.farmerId !== req.user!.id && conv.buyerId !== req.user!.id && req.user!.role !== 'admin')) {
    return res.status(404).json({ error: 'Conversation not found' });
  }
  const messages = await prisma.message.findMany({
    where: { conversationId: conv.id },
    include: { sender: { select: { id: true, fullName: true, role: true } } },
    orderBy: { createdAt: 'asc' },
  });

  // Phone privacy check: reveal peer phone ONLY if an Order exists between them
  const peerId = req.user!.id === conv.farmerId ? conv.buyerId : conv.farmerId;
  const hasOrder = await prisma.order.findFirst({
    where: {
      OR: [
        { farmerId: conv.farmerId, buyerId: conv.buyerId },
      ],
      status: { not: 'cancelled' },
    },
  });
  const peer = await prisma.user.findUnique({ where: { id: peerId }, select: { id: true, fullName: true, phone: true } });

  return res.json({
    conversation: conv,
    messages,
    peerContact: {
      id: peer?.id,
      fullName: peer?.fullName,
      phone: hasOrder ? peer?.phone : null,
      phoneMasked: !hasOrder,
    },
  });
});

const sendMsgSchema = z.object({
  body: z.string().min(1).max(2000),
  messageType: z.enum(['text', 'offer', 'image', 'location']).default('text'),
  offerPrice: z.number().positive().optional(),
  offerQuantity: z.number().positive().optional(),
  attachmentUrl: z.string().optional(),
});

conversationsRouter.post('/:id/messages', requireAuth, validateBody(sendMsgSchema), async (req: AuthedRequest, res) => {
  const conv = await prisma.conversation.findUnique({ where: { id: String(req.params.id) } });
  if (!conv || (conv.farmerId !== req.user!.id && conv.buyerId !== req.user!.id)) {
    return res.status(404).json({ error: 'Conversation not found' });
  }
  const msg = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: { ...req.body, conversationId: conv.id, senderId: req.user!.id },
      include: { sender: { select: { id: true, fullName: true, role: true } } },
    });
    await tx.conversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
    return created;
  });

  const peerId = req.user!.id === conv.farmerId ? conv.buyerId : conv.farmerId;
  emitToConversation(conv.id, 'new_message', msg);
  emitToUser(peerId, 'new_message', msg);
  return res.status(201).json({ message: msg });
});

notificationsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return res.json({ notifications });
});

notificationsRouter.patch('/:id/read', requireAuth, async (req: AuthedRequest, res) => {
  await prisma.notification.updateMany({
    where: { id: String(req.params.id), userId: req.user!.id },
    data: { read: true },
  });
  return res.json({ ok: true });
});
