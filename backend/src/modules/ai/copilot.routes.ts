import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AuthedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';

export const copilotRouter = Router();

export const DEFAULT_AI_KILL_SWITCHES = {
  copilotEnabled: true,
  leafScannerEnabled: true,
  ocrScannerEnabled: true,
  qualityGraderEnabled: true,
  mandiGeminiEnabled: true,
  translationEnabled: true,
  voiceAssistantEnabled: true,
};

export type AiKillSwitches = typeof DEFAULT_AI_KILL_SWITCHES;

let inMemoryFlags: AiKillSwitches = { ...DEFAULT_AI_KILL_SWITCHES };
let lastFlagsSyncMs = 0;

export async function getAiKillSwitches(): Promise<AiKillSwitches> {
  if (Date.now() - lastFlagsSyncMs < 60_000) {
    return inMemoryFlags;
  }
  try {
    const row = await Promise.race([
      prisma.platformSetting.findUnique({ where: { key: 'ai_kill_switches' } }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 300)),
    ]);
    if (row && typeof row.valueJson === 'object' && row.valueJson !== null) {
      inMemoryFlags = { ...DEFAULT_AI_KILL_SWITCHES, ...(row.valueJson as Partial<AiKillSwitches>) };
    }
  } catch {
    // Keep last in-memory flags when DB is offline in local-dev/test
  }
  lastFlagsSyncMs = Date.now();
  return inMemoryFlags;
}

export function setInMemoryAiFlags(next: Partial<AiKillSwitches>): AiKillSwitches {
  inMemoryFlags = { ...inMemoryFlags, ...next };
  lastFlagsSyncMs = Date.now();
  return inMemoryFlags;
}

const publicAiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
});

async function callBackendGemini(args: {
  prompt: string;
  systemInstruction?: string;
  imageDataUrl?: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ text: string; modelUsed: string }> {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured on central backend.');
  }
  const parts: Record<string, unknown>[] = [{ text: args.prompt }];
  if (args.imageDataUrl && args.imageDataUrl.startsWith('data:image/')) {
    const [hdr, b64] = args.imageDataUrl.split(',');
    const mimeType = hdr.match(/data:(.*?);/)?.[1] || 'image/jpeg';
    parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }

  const candidateModels = Array.from(
    new Set([env.geminiModel || 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-flash-lite-latest'])
  );

  let lastStatus = 502;
  let lastMsg = 'Gemini request failed';

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': env.geminiApiKey,
      },
      body: JSON.stringify({
        ...(args.systemInstruction ? { systemInstruction: { parts: [{ text: args.systemInstruction }] } } : {}),
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: args.temperature ?? 0.25,
          maxOutputTokens: args.maxOutputTokens ?? 1000,
        },
      }),
    });
    if (!res.ok) {
      lastStatus = res.status;
      lastMsg = await res.text().catch(() => res.statusText);
      if (res.status === 503 || res.status === 429 || res.status === 404) continue;
      throw new Error(`Gemini upstream error (${res.status}): ${lastMsg.slice(0, 180)}`);
    }
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
    if (text) return { text, modelUsed: model };
  }

  throw new Error(`Gemini service temporarily unavailable (${lastStatus}): ${lastMsg.slice(0, 180)}`);
}

function parseJsonFromGemini<T>(text: string): T {
  const clean = text.trim();
  const fenced = clean.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : clean;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const s = candidate.indexOf('{');
    const e = candidate.lastIndexOf('}');
    if (s >= 0 && e > s) return JSON.parse(candidate.slice(s, e + 1)) as T;
    throw new Error('Model response did not contain valid JSON');
  }
}

copilotRouter.get('/feature-flags', async (_req, res) => {
  const flags = await getAiKillSwitches();
  return res.json({ flags, geminiConfigured: Boolean(env.geminiApiKey) });
});

const copilotSchema = z.object({
  prompt: z.string().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  appSource: z.enum(['farmer-app', 'buyer-app', 'admin-app']).default('farmer-app'),
  contextModule: z.string().max(80).default('dashboard'),
  language: z.enum(['kn', 'en']).default('kn'),
  imageDataUrl: z.string().optional(),
});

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
  const flags = await getAiKillSwitches();
  if (!flags.copilotEnabled) {
    return res.status(503).json({ error: 'KrishiAI Copilot is temporarily paused by administrator.' });
  }
  const { prompt, conversationId, appSource, contextModule, language, imageDataUrl } = req.body;
  if (!env.geminiApiKey) {
    return res.status(503).json({ error: 'Gemini API key is not configured on central backend.' });
  }

  let conv = conversationId
    ? await prisma.aiConversation.findFirst({ where: { id: conversationId, userId: req.user!.id } })
    : null;
  if (!conv) {
    conv = await prisma.aiConversation.create({
      data: { userId: req.user!.id, roleCtx: req.user!.role, appSource, title: prompt.slice(0, 80) },
    });
  }

  await prisma.aiMessage.create({
    data: { conversationId: conv.id, sender: 'user', content: prompt, contextModule },
  });

  const authCtx = await buildAuthorizedContext(req.user!.id, req.user!.role);
  const systemInstruction = `You are KRISHIAI COPILOT for Karnataka farmers and buyers.
Authenticated user: ${req.user!.fullName} (Role: ${req.user!.role}, District: ${req.user!.district}, App: ${appSource}, Active Module: ${contextModule}).
Respond clearly in ${language === 'kn' ? 'Kannada' : 'English'}.
Use ONLY the authorized records below when referencing farms/crops/expenses/orders. Never invent prices or guaranteed yields.
Authorized Context: ${JSON.stringify(authCtx.snapshot)}`;

  try {
    const gem = await callBackendGemini({ prompt, systemInstruction, imageDataUrl, temperature: 0.35, maxOutputTokens: 900 });
    const savedReply = await prisma.aiMessage.create({
      data: {
        conversationId: conv.id,
        sender: 'assistant',
        content: gem.text,
        contextModule,
        sourcesJson: authCtx.sources,
        modelUsed: gem.modelUsed,
      },
    });
    await prisma.aiConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
    return res.json({ conversationId: conv.id, message: savedReply, sources: authCtx.sources, model: gem.modelUsed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI error';
    return res.status(502).json({ error: msg });
  }
});

// Backend-backed Agricultural Q&A for unified web client (no exposed key in browser)
copilotRouter.post('/public-assist', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.copilotEnabled && !flags.voiceAssistantEnabled) {
    return res.status(503).json({ error: 'AI Assistant is temporarily disabled by Admin Remote Config.' });
  }
  const parsed = z.object({
    prompt: z.string().min(1).max(3000),
    systemInstruction: z.string().max(1500).optional(),
    language: z.string().default('kn'),
    imageDataUrl: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid AI request' });

  try {
    const gem = await callBackendGemini({
      prompt: parsed.data.prompt,
      systemInstruction:
        parsed.data.systemInstruction ||
        `You are KrishiAI agricultural assistant for Karnataka. Reply concisely in ${parsed.data.language === 'kn' ? 'Kannada' : 'English'}. Clearly mark estimates and advise consulting a local RSK officer for pesticide sprays.`,
      imageDataUrl: parsed.data.imageDataUrl,
    });
    return res.json({ configured: true, source: 'central_backend_gemini', model: gem.modelUsed, text: gem.text });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Gemini upstream failure' });
  }
});

// Leaf Disease Screening (#28)
copilotRouter.post('/leaf-scan', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.leafScannerEnabled) {
    return res.status(503).json({ error: 'AI Crop Doctor is currently paused by Administrator kill switch.' });
  }
  const parsed = z.object({
    cropName: z.string().min(1).max(80),
    imageDataUrl: z.string().min(20),
    notes: z.string().max(400).optional(),
    lang: z.string().default('kn'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Leaf image data is required' });

  const sys = `You are a careful Karnataka plant pathology screening assistant.
NEVER present uncertain guesses as confirmed diagnoses. If the photo is blurry, dark, or not a plant leaf, set "uncertain": true, "confidencePct": 25, and "possibleCondition": "Not sure — try another clear daylight leaf photo".
Respond ONLY with JSON matching:
{
  "possibleCondition": string,
  "confidencePct": number,
  "uncertain": boolean,
  "symptoms": string[],
  "explanation": string,
  "prevention": string[],
  "disclaimer": string
}
Language: ${parsed.data.lang === 'kn' ? 'Kannada (keep scientific/crop names readable)' : 'English'}.`;

  try {
    const gem = await callBackendGemini({
      prompt: `Screen this leaf image for crop "${parsed.data.cropName}". Farmer notes: "${parsed.data.notes || 'None'}".`,
      systemInstruction: sys,
      imageDataUrl: parsed.data.imageDataUrl,
      temperature: 0.15,
    });
    const out = parseJsonFromGemini<{
      possibleCondition: string;
      confidencePct: number;
      uncertain: boolean;
      symptoms: string[];
      explanation: string;
      prevention: string[];
      disclaimer?: string;
    }>(gem.text);
    return res.json({
      ...out,
      configured: true,
      isConfirmedDiagnosis: false,
      modelUsed: gem.modelUsed,
      source: 'Central Backend Gemini Vision (Preliminary — Not Confirmed Diagnosis)',
    });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Leaf scan failed' });
  }
});

// Label & Receipt OCR Scanner (#30)
copilotRouter.post('/ocr-scan', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.ocrScannerEnabled) {
    return res.status(503).json({ error: 'OCR Label & Receipt Scanner is paused by Administrator.' });
  }
  const parsed = z.object({
    docKind: z.enum(['pesticide_label', 'fertilizer_bag', 'input_receipt']).default('pesticide_label'),
    imageDataUrl: z.string().min(20),
    cropName: z.string().optional(),
    lang: z.string().default('kn'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Image data is required for OCR' });

  const sys = `You read agricultural chemical labels, seed packets, and input purchase receipts for farmers.
CRITICAL SAFETY:
- Extract ONLY text visibly legible in the image.
- For pesticide/fertilizer labels, if dosage is NOT clearly printed, set "dosageText": "Dosage not found — read the printed label carefully or ask RSK" (NEVER invent dosage).
- For receipts, extract totalAmount only if clearly visible, else null.
Respond ONLY with JSON:
{
  "docKind": "${parsed.data.docKind}",
  "productOrSupplier": string,
  "activeIngredient": string | null,
  "dosageText": string,
  "totalAmount": number | null,
  "detectedText": string,
  "safetyWarnings": string[],
  "summary": string
}
Summary language: ${parsed.data.lang === 'kn' ? 'Kannada' : 'English'}.`;

  try {
    const gem = await callBackendGemini({
      prompt: `Extract legible OCR fields from this ${parsed.data.docKind} photo${parsed.data.cropName ? ` for ${parsed.data.cropName}` : ''}.`,
      systemInstruction: sys,
      imageDataUrl: parsed.data.imageDataUrl,
      temperature: 0.1,
    });
    const out = parseJsonFromGemini<Record<string, unknown>>(gem.text);
    return res.json({ ...out, modelUsed: gem.modelUsed });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'OCR extraction failed' });
  }
});

// AI Crop Quality Grader (#36)
copilotRouter.post('/quality-grade', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.qualityGraderEnabled) {
    return res.status(503).json({ error: 'AI Quality Grader is paused by Administrator.' });
  }
  const parsed = z.object({
    cropName: z.string().min(1),
    imageDataUrl: z.string().min(20),
    lang: z.string().default('kn'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Crop lot image required' });

  const sys = `Inspect crop produce photo for visual grading. Be conservative — visual inspection cannot measure moisture content or internal defects.
Respond ONLY with JSON:
{
  "gradeEstimate": "Grade A" | "Grade B" | "Uncertain",
  "visualScore": number,
  "defectsObserved": string[],
  "sortingAdvice": string,
  "summary": string
}
Language: ${parsed.data.lang === 'kn' ? 'Kannada' : 'English'}.`;

  try {
    const gem = await callBackendGemini({
      prompt: `Grade visual appearance of this "${parsed.data.cropName}" lot photo honestly.`,
      systemInstruction: sys,
      imageDataUrl: parsed.data.imageDataUrl,
      temperature: 0.15,
    });
    const out = parseJsonFromGemini<Record<string, unknown>>(gem.text);
    return res.json({ ...out, modelUsed: gem.modelUsed, preliminary: true });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Quality grading failed' });
  }
});

// Trade Message Translation (#41)
copilotRouter.post('/translate', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.translationEnabled) {
    return res.status(503).json({ error: 'Translation is paused by Administrator.' });
  }
  const parsed = z.object({
    text: z.string().min(1).max(2000),
    targetLang: z.string().default('kn'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Text required' });

  try {
    const langName = parsed.data.targetLang === 'kn' ? 'Kannada' : parsed.data.targetLang === 'hi' ? 'Hindi' : 'English';
    const gem = await callBackendGemini({
      prompt: `Translate this farmer-buyer agricultural trade message accurately into ${langName}. Return only the translated sentence without quotes:\n${parsed.data.text}`,
      temperature: 0.1,
      maxOutputTokens: 400,
    });
    return res.json({ translatedText: gem.text.trim(), modelUsed: gem.modelUsed });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Translation failed' });
  }
});

// Guarded Chat Assist: reply suggestions & chat summary (#41)
copilotRouter.post('/chat-assist', publicAiLimiter, async (req, res) => {
  const flags = await getAiKillSwitches();
  if (!flags.copilotEnabled) {
    return res.status(503).json({ error: 'AI Chat Helper is paused by Administrator.' });
  }
  const parsed = z.object({
    mode: z.enum(['suggest_replies', 'summarize']),
    role: z.enum(['farmer', 'buyer', 'admin']).default('farmer'),
    listingTitle: z.string().default('Crop Lot'),
    messages: z.array(z.string()).max(25),
    lang: z.string().default('kn'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid chat context' });

  try {
    const langName = parsed.data.lang === 'kn' ? 'Kannada' : 'English';
    const prompt =
      parsed.data.mode === 'suggest_replies'
        ? `Suggest 3 short, polite, non-pushy trade replies in ${langName} for a ${parsed.data.role} discussing "${parsed.data.listingTitle}". Never reveal phone numbers or UPI IDs. Recent messages:\n${parsed.data.messages.join('\n')}\nRespond as JSON: { "replies": string[] }`
        : `Summarize the agreed price, quantity, and pending pickup questions in this trade thread in ${langName} without inventing anything:\n${parsed.data.messages.join('\n')}\nRespond as JSON: { "summary": string }`;
    const gem = await callBackendGemini({ prompt, temperature: 0.2, maxOutputTokens: 500 });
    return res.json(parseJsonFromGemini<Record<string, unknown>>(gem.text));
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Chat assist failed' });
  }
});

copilotRouter.post('/feedback', requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ aiMessageId: z.string().uuid(), rating: z.number().int().min(1).max(5), comment: z.string().optional() }).parse(req.body);
  const fb = await prisma.aiFeedback.create({ data: { ...body, userId: req.user!.id } });
  return res.status(201).json({ feedback: fb });
});
