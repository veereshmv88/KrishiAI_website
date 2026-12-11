import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AuthedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const copilotRouter = Router();

const copilotSchema = z.object({
  prompt: z.string().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  appSource: z.enum(['farmer-app', 'buyer-app', 'admin-app']).default('farmer-app'),
  contextModule: z.string().max(80).default('dashboard'),
  language: z.enum(['kn', 'en']).default('kn'),
  imageDataUrl: z.string().optional(),
});

/**
 * Fetches ONLY the authenticated user's authorized database context.
 * Prevents cross-user data leakage through AI context.
 */
async function buildAuthorizedContext(userId: string, role: 'farmer' | 'buyer' | 'admin') {
  if (role === 'farmer') {
    const [farms, crops, products, expenses, incomes, orders] = await Promise.all([
      prisma.farm.findMany({ where: { farmerId: userId }, select: { name: true, areaAcres: true, district: true, soilType: true }, take: 5 }),
      prisma.farmCrop.findMany({ where: { farm: { farmerId: userId } }, select: { cropName: true, season: true, status: true }, take: 8 }),
      prisma.product.findMany({ where: { farmerId: userId }, select: { title: true, quantity: true, unit: true, pricePerUnit: true, status: true }, take: 8 }),
      prisma.farmExpense.findMany({ where: { farmerId: userId }, select: { category: true, amount: true, incurredAt: true }, orderBy: { incurredAt: 'desc' }, take: 10 }),
      prisma.farmIncome.findMany({ where: { farmerId: userId }, select: { source: true, amount: true, isEstimated: true }, take: 10 }),
      prisma.order.findMany({ where: { farmerId: userId }, select: { status: true, totalAmount: true, stageIndex: true }, take: 8 }),
    ]);
    return {
      sources: ['farms', 'farm_crops', 'products', 'farm_expenses', 'farm_incomes', 'orders'],
      snapshot: { farms, crops, products, recentExpenses: expenses, incomes, orders },
    };
  }

  if (role === 'buyer') {
    const [requests, orders, saved, marketListings] = await Promise.all([
      prisma.purchaseRequest.findMany({ where: { buyerId: userId }, select: { status: true, quantity: true, offeredPrice: true }, take: 8 }),
      prisma.order.findMany({ where: { buyerId: userId }, select: { status: true, totalAmount: true, stageIndex: true }, take: 8 }),
      prisma.savedItem.findMany({ where: { userId }, include: { product: { select: { title: true, pricePerUnit: true, district: true } } }, take: 6 }),
      prisma.product.findMany({ where: { status: 'active' }, select: { title: true, pricePerUnit: true, quantity: true, unit: true, district: true, quality: true }, take: 10 }),
    ]);
    return {
      sources: ['purchase_requests', 'orders', 'saved_items', 'marketplace_products'],
      snapshot: { myRequests: requests, myOrders: orders, savedItems: saved, activeMarketplaceSample: marketListings },
    };
  }

  const [usersCount, productsCount, ordersCount, ticketsCount] = await Promise.all([
    prisma.user.count(),
    prisma.product.count({ where: { status: 'active' } }),
    prisma.order.count(),
    prisma.supportTicket.count({ where: { status: 'open' } }),
  ]);
  return {
    sources: ['platform_aggregates'],
    snapshot: { usersCount, activeListings: productsCount, totalOrders: ordersCount, openSupportTickets: ticketsCount },
  };
}

copilotRouter.get('/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const conversations = await prisma.aiConversation.findMany({
    where: { userId: req.user!.id },
    include: { messages: { orderBy: { createdAt: 'asc' }, take: 40 } },
    orderBy: { updatedAt: 'desc' },
    take: 10,
  });
  return res.json({ conversations });
});

copilotRouter.post('/', requireAuth, validateBody(copilotSchema), async (req: AuthedRequest, res) => {
  const { prompt, conversationId, appSource, contextModule, language, imageDataUrl } = req.body;

  if (!env.geminiApiKey) {
    return res.status(503).json({ error: 'Gemini API key is not configured on central backend.' });
  }

  let conv = conversationId
    ? await prisma.aiConversation.findFirst({ where: { id: conversationId, userId: req.user!.id } })
    : null;
  if (!conv) {
    conv = await prisma.aiConversation.create({
      data: {
        userId: req.user!.id,
        roleCtx: req.user!.role,
        appSource,
        title: prompt.slice(0, 80),
      },
    });
  }

  await prisma.aiMessage.create({
    data: { conversationId: conv.id, sender: 'user', content: prompt, contextModule },
  });

  const authCtx = await buildAuthorizedContext(req.user!.id, req.user!.role);

  const systemInstruction = `You are KRISHIAI COPILOT, the single central smart agricultural business assistant for Karnataka farmers and buyers.
Authenticated user: ${req.user!.fullName} (Role: ${req.user!.role}, District: ${req.user!.district}, App: ${appSource}, Active Module: ${contextModule}).
Respond clearly and respectfully in ${language === 'kn' ? 'Kannada (with clear crop/numeric terms)' : 'English'}.
Safety rules:
- Use ONLY the verified authorized records provided below when referencing the user's farms, crops, expenses, listings, or orders.
- Never invent market prices, database records, or guaranteed crop yields/profits.
- Clearly label estimates as estimates and plant disease visual assessments as preliminary (never confirmed diagnosis; advise consulting local RSK/KVK).
- Avoid prescribing unverified chemical pesticide dosages.
- Never perform or claim to execute orders or financial transfers automatically.
Authorized User Context JSON: ${JSON.stringify(authCtx.snapshot)}`;

  const parts: Record<string, unknown>[] = [{ text: prompt }];
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const [hdr, b64] = imageDataUrl.split(',');
    const mimeType = hdr.match(/data:(.*?);/)?.[1] || 'image/jpeg';
    parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`;
  const gemRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-goog-api-key': env.geminiApiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.35, maxOutputTokens: 900 },
    }),
  });

  if (!gemRes.ok) {
    const errBody = await gemRes.text();
    return res.status(502).json({ error: `Gemini upstream error (${gemRes.status})`, details: errBody.slice(0, 200) });
  }

  const data = (await gemRes.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const replyText = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim()
    || 'No response generated.';

  const savedReply = await prisma.aiMessage.create({
    data: {
      conversationId: conv.id,
      sender: 'assistant',
      content: replyText,
      contextModule,
      sourcesJson: authCtx.sources,
      modelUsed: env.geminiModel,
    },
  });

  await prisma.aiConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });

  return res.json({
    conversationId: conv.id,
    message: savedReply,
    sources: authCtx.sources,
    model: env.geminiModel,
  });
});

copilotRouter.post('/feedback', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ aiMessageId: z.string().uuid(), rating: z.number().int().min(1).max(5), comment: z.string().optional() }).parse(req.body);
  const fb = await prisma.aiFeedback.create({ data: { ...body, userId: req.user!.id } });
  return res.status(201).json({ feedback: fb });
});
