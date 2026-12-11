import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AuthedRequest, requireAuth } from '../../middleware/auth';

const logger = {
  info: (meta: Record<string, unknown>, msg: string) =>
    console.info(JSON.stringify({ level: 'info', msg, ...meta })),
  warn: (meta: Record<string, unknown>, msg: string) =>
    console.warn(JSON.stringify({ level: 'warn', msg, ...meta })),
};

export const marketPricesRouter = Router();

interface DistrictApmcInfo {
  id: string;
  en: string;
  kn: string;
  apmc: string;
  lat: number;
  lng: number;
  taluks: string[];
}

export const KARNATAKA_DISTRICTS_META: DistrictApmcInfo[] = [
  { id: 'bagalkote', en: 'Bagalkote', kn: 'ಬಾಗಲಕೋಟೆ', apmc: 'Bagalkote APMC', lat: 16.1691, lng: 75.6615, taluks: ['Bagalkote', 'Badami', 'Bilagi', 'Hungund', 'Jamkhandi', 'Mudhol'] },
  { id: 'ballari', en: 'Ballari', kn: 'ಬಳ್ಳಾರಿ', apmc: 'Ballari APMC', lat: 15.1394, lng: 76.9214, taluks: ['Ballari', 'Kurugodu', 'Sandur', 'Siruguppa'] },
  { id: 'belagavi', en: 'Belagavi', kn: 'ಬೆಳಗಾವಿ', apmc: 'Belagavi APMC', lat: 15.8497, lng: 74.4977, taluks: ['Belagavi', 'Athani', 'Bailhongal', 'Chikkodi', 'Gokak', 'Hukkeri', 'Khanapur', 'Ramdurg', 'Raybag', 'Savadatti'] },
  { id: 'bengaluru_rural', en: 'Bengaluru Rural', kn: 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', apmc: 'Doddaballapura APMC', lat: 13.2927, lng: 77.5389, taluks: ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'] },
  { id: 'bengaluru_urban', en: 'Bengaluru Urban', kn: 'ಬೆಂಗಳೂರು ನಗರ', apmc: 'Yeshwanthpur APMC', lat: 13.025, lng: 77.534, taluks: ['Bengaluru North', 'Bengaluru South', 'Bengaluru East', 'Yelahanka', 'Anekal'] },
  { id: 'bidar', en: 'Bidar', kn: 'ಬೀದರ್', apmc: 'Bidar APMC', lat: 17.9104, lng: 77.5199, taluks: ['Bidar', 'Aurad', 'Basavakalyan', 'Bhalki', 'Humnabad'] },
  { id: 'chamarajanagara', en: 'Chamarajanagara', kn: 'ಚಾಮರಾಜನಗರ', apmc: 'Chamarajanagara APMC', lat: 11.9261, lng: 76.9437, taluks: ['Chamarajanagara', 'Gundlupete', 'Kollegala', 'Yelandur'] },
  { id: 'chikkaballapura', en: 'Chikkaballapura', kn: 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ', apmc: 'Chikkaballapura APMC', lat: 13.4355, lng: 77.7315, taluks: ['Chikkaballapura', 'Bagepalli', 'Chintamani', 'Gauribidanur', 'Gudibanda', 'Sidlaghatta'] },
  { id: 'chikkamagaluru', en: 'Chikkamagaluru', kn: 'ಚಿಕ್ಕಮಗಳೂರು', apmc: 'Chikkamagaluru APMC', lat: 13.3161, lng: 75.772, taluks: ['Chikkamagaluru', 'Kadur', 'Koppa', 'Mudigere', 'NR Pura', 'Sringeri', 'Tarikere'] },
  { id: 'chitradurga', en: 'Chitradurga', kn: 'ಚಿತ್ರದುರ್ಗ', apmc: 'Chitradurga APMC', lat: 14.2251, lng: 76.398, taluks: ['Chitradurga', 'Challakere', 'Hiriyur', 'Holalkere', 'Hosadurga', 'Molakalmuru'] },
  { id: 'dakshina_kannada', en: 'Dakshina Kannada', kn: 'ದಕ್ಷಿಣ ಕನ್ನಡ', apmc: 'Mangaluru APMC', lat: 12.9141, lng: 74.856, taluks: ['Mangaluru', 'Bantwal', 'Belthangady', 'Puttur', 'Sullia'] },
  { id: 'davanagere', en: 'Davanagere', kn: 'ದಾವಣಗೆರೆ', apmc: 'Davanagere APMC', lat: 14.4644, lng: 75.9218, taluks: ['Davanagere', 'Channagiri', 'Harihara', 'Honnali', 'Jagaluru'] },
  { id: 'dharwad', en: 'Dharwad', kn: 'ಧಾರವಾಡ', apmc: 'Hubballi APMC', lat: 15.3647, lng: 75.124, taluks: ['Dharwad', 'Hubballi', 'Kalghatgi', 'Kundgol', 'Navalgund'] },
  { id: 'gadag', en: 'Gadag', kn: 'ಗದಗ', apmc: 'Gadag APMC', lat: 15.4315, lng: 75.6355, taluks: ['Gadag', 'Gajendragad', 'Laxmeshwar', 'Mundargi', 'Nargund', 'Ron', 'Shirhatti'] },
  { id: 'hassan', en: 'Hassan', kn: 'ಹಾಸನ', apmc: 'Hassan APMC', lat: 13.0072, lng: 76.0962, taluks: ['Hassan', 'Alur', 'Arkalgud', 'Arsikere', 'Belur', 'Channarayapatna', 'Holenarasipura', 'Sakleshpura'] },
  { id: 'haveri', en: 'Haveri', kn: 'ಹಾವೇರಿ', apmc: 'Byadgi APMC', lat: 14.7951, lng: 75.3991, taluks: ['Haveri', 'Byadgi', 'Hangal', 'Hirekerur', 'Ranebennur', 'Savanur', 'Shiggaon'] },
  { id: 'kalaburagi', en: 'Kalaburagi', kn: 'ಕಲಬುರಗಿ', apmc: 'Kalaburagi APMC', lat: 17.3297, lng: 76.8343, taluks: ['Kalaburagi', 'Afzalpur', 'Aland', 'Chincholi', 'Chittapur', 'Jevargi', 'Sedam'] },
  { id: 'kodagu', en: 'Kodagu', kn: 'ಕೊಡಗು', apmc: 'Madikeri APMC', lat: 12.4244, lng: 75.7382, taluks: ['Madikeri', 'Somwarpet', 'Virajpet'] },
  { id: 'kolar', en: 'Kolar', kn: 'ಕೋಲಾರ', apmc: 'Kolar APMC', lat: 13.1362, lng: 78.1291, taluks: ['Kolar', 'Bangarapet', 'KGF', 'Malur', 'Mulbagal', 'Srinivaspur'] },
  { id: 'koppal', en: 'Koppal', kn: 'ಕೊಪ್ಪಳ', apmc: 'Gangavati APMC', lat: 15.35, lng: 76.1548, taluks: ['Koppal', 'Gangavati', 'Kushtagi', 'Yelburga'] },
  { id: 'mandya', en: 'Mandya', kn: 'ಮಂಡ್ಯ', apmc: 'Mandya APMC', lat: 12.5218, lng: 76.8951, taluks: ['Mandya', 'KR Pet', 'Maddur', 'Malavalli', 'Nagamangala', 'Pandavapura', 'Srirangapatna'] },
  { id: 'mysuru', en: 'Mysuru', kn: 'ಮೈಸೂರು', apmc: 'Mysuru APMC', lat: 12.2958, lng: 76.6394, taluks: ['Mysuru', 'HD Kote', 'Hunsur', 'KR Nagar', 'Nanjangud', 'Periyapatna', 'T Narasipura'] },
  { id: 'raichur', en: 'Raichur', kn: 'ರಾಯಚೂರು', apmc: 'Raichur APMC', lat: 16.2076, lng: 77.3463, taluks: ['Raichur', 'Devadurga', 'Lingsugur', 'Manvi', 'Sindhanur'] },
  { id: 'ramanagara', en: 'Ramanagara', kn: 'ರಾಮನಗರ', apmc: 'Ramanagara APMC', lat: 12.7159, lng: 77.2814, taluks: ['Ramanagara', 'Channapatna', 'Kanakapura', 'Magadi'] },
  { id: 'shivamogga', en: 'Shivamogga', kn: 'ಶಿವಮೊಗ್ಗ', apmc: 'Shivamogga APMC', lat: 13.9299, lng: 75.5681, taluks: ['Shivamogga', 'Bhadravati', 'Hosanagara', 'Sagara', 'Shikaripura', 'Soraba', 'Thirthahalli'] },
  { id: 'tumakuru', en: 'Tumakuru', kn: 'ತುಮಕೂರು', apmc: 'Tiptur APMC', lat: 13.3379, lng: 77.1173, taluks: ['Tumakuru', 'Chikkanayakanahalli', 'Gubbi', 'Koratagere', 'Kunigal', 'Madhugiri', 'Pavagada', 'Sira', 'Tiptur', 'Turuvekere'] },
  { id: 'udupi', en: 'Udupi', kn: 'ಉಡುಪಿ', apmc: 'Udupi APMC', lat: 13.3409, lng: 74.7421, taluks: ['Udupi', 'Brahmavara', 'Byndoor', 'Karkala', 'Kundapura'] },
  { id: 'uttara_kannada', en: 'Uttara Kannada', kn: 'ಉತ್ತರ ಕನ್ನಡ', apmc: 'Sirsi APMC', lat: 14.6195, lng: 74.8354, taluks: ['Karwar', 'Ankola', 'Bhatkal', 'Haliyal', 'Honnavar', 'Kumta', 'Mundgod', 'Siddapur', 'Sirsi', 'Yellapur'] },
  { id: 'vijayanagara', en: 'Vijayanagara', kn: 'ವಿಜಯನಗರ', apmc: 'Hosapete APMC', lat: 15.2689, lng: 76.3909, taluks: ['Hosapete', 'Harapanahalli', 'Huvina Hadagali', 'Kudligi', 'Kotturu'] },
  { id: 'vijayapura', en: 'Vijayapura', kn: 'ವಿಜಯಪುರ', apmc: 'Vijayapura APMC', lat: 16.8302, lng: 75.71, taluks: ['Vijayapura', 'Basavana Bagewadi', 'Indi', 'Muddebihal', 'Sindagi'] },
  { id: 'yadgir', en: 'Yadgir', kn: 'ಯಾದಗಿರಿ', apmc: 'Yadgir APMC', lat: 16.7701, lng: 77.1376, taluks: ['Yadgir', 'Shahapur', 'Shorapur'] },
];

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  mr: 'Marathi (मराठी)',
};

const geminiSearchSchema = z.object({
  commodity: z.string().trim().min(1, 'Commodity is required').max(100),
  district: z.string().trim().min(1, 'District is required').max(100),
  state: z.string().trim().min(1).max(100).default('Karnataka'),
  mandi: z.string().trim().max(120).optional(),
  variety: z.string().trim().max(100).optional(),
  date: z.string().trim().max(40).optional(),
  language: z.string().trim().min(2).max(16).default('en'),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  bypassCache: z.boolean().optional(),
});

const rawGeminiPriceRowSchema = z.object({
  mandi: z.string().trim().min(1),
  district: z.string().trim().min(1).optional(),
  variety: z.string().trim().optional().default('Standard'),
  minPrice: z.coerce.number().finite().positive().max(500000),
  maxPrice: z.coerce.number().finite().positive().max(500000),
  modalPrice: z.coerce.number().finite().positive().max(500000),
  unit: z.string().trim().optional().default('quintal'),
  reportedDate: z.string().trim().optional(),
  arrivalNote: z.string().trim().optional(),
});

const rawGeminiSourceSchema = z.object({
  title: z.string().trim().min(1).max(200),
  url: z.string().trim().url(),
  publishedDate: z.string().trim().optional(),
});

const rawGeminiPayloadSchema = z.object({
  verificationStatus: z
    .enum(['verified', 'partially_verified', 'unavailable'])
    .optional(),
  summaryText: z.string().trim().optional().default(''),
  discrepancyNote: z.string().trim().nullable().optional(),
  reportedDate: z.string().trim().nullable().optional(),
  priceRecords: z.array(rawGeminiPriceRowSchema).optional().default([]),
  sources: z.array(rawGeminiSourceSchema).optional().default([]),
});

export interface ValidatedPriceRecord {
  mandi: string;
  district: string;
  variety: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: 'quintal';
  reportedDate: string;
  arrivalNote?: string;
}

export interface GroundedSource {
  title: string;
  url: string;
  publishedDate?: string;
}

export interface GeminiMandiSearchResponse {
  query: {
    commodity: string;
    district: string;
    state: string;
    mandi: string;
    variety?: string;
    date?: string;
    language: string;
  };
  nearestMandi: {
    name: string;
    district: string;
    districtId?: string;
    resolutionMethod: 'manual_mandi' | 'selected_district_apmc' | 'gps_nearest_apmc' | 'fallback_district_name';
    distanceKm?: number;
  };
  verificationStatus: 'verified' | 'partially_verified' | 'unavailable' | 'search_failed';
  summaryText: string;
  discrepancyNote: string | null;
  currency: 'INR';
  unit: 'quintal';
  reportedDate: string | null;
  searchedAt: string;
  cacheHit: boolean;
  modelUsed: string;
  summary: {
    minPrice: number | null;
    maxPrice: number | null;
    modalPrice: number | null;
    averageModalPrice: number | null;
    recordCount: number;
  };
  priceRecords: ValidatedPriceRecord[];
  sources: GroundedSource[];
  searchQueries: string[];
}

// Short-lived cache (10 minutes) to minimize redundant Gemini grounding calls.
const CACHE_TTL_MS = 10 * 60 * 1000;
const searchCache = new Map<string, { expiresAt: number; payload: GeminiMandiSearchResponse }>();

// Per-IP sliding window rate limiter: 20 searches per 60 seconds.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const rateLimitBuckets = new Map<string, number[]>();

export function clearGeminiMandiCache(): void {
  searchCache.clear();
  rateLimitBuckets.clear();
}

function checkRateLimit(clientIp: string): boolean {
  const now = Date.now();
  const existing = rateLimitBuckets.get(clientIp) || [];
  const recent = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateLimitBuckets.set(clientIp, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(clientIp, recent);
  return true;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function resolveDistrictMeta(districtInput: string): DistrictApmcInfo | null {
  const norm = districtInput.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!norm) return null;
  for (const d of KARNATAKA_DISTRICTS_META) {
    const idNorm = d.id.replace(/_/g, ' ');
    const enNorm = d.en.toLowerCase();
    const apmcNorm = d.apmc.toLowerCase();
    if (norm === idNorm || norm === enNorm || norm === apmcNorm || norm === d.kn) {
      return d;
    }
    if (d.taluks.some((t) => t.toLowerCase() === norm)) {
      return d;
    }
  }
  return (
    KARNATAKA_DISTRICTS_META.find(
      (d) =>
        norm.includes(d.en.toLowerCase()) ||
        d.en.toLowerCase().includes(norm) ||
        d.taluks.some((t) => norm.includes(t.toLowerCase()))
    ) || null
  );
}

/**
 * Resolves the nearest / target mandi strictly from the user's selected district (or GPS if explicit),
 * never mislabeling an unrelated district's mandi (e.g. Davanagere) for a selected district (e.g. Belagavi).
 */
export function resolveNearestMandi(params: {
  district: string;
  mandi?: string;
  lat?: number;
  lng?: number;
}): GeminiMandiSearchResponse['nearestMandi'] {
  const matchedDistrict = resolveDistrictMeta(params.district);
  const trimmedMandi = params.mandi?.trim();

  if (trimmedMandi) {
    return {
      name: trimmedMandi,
      district: matchedDistrict?.en || params.district.trim(),
      districtId: matchedDistrict?.id,
      resolutionMethod: 'manual_mandi',
    };
  }

  if (matchedDistrict) {
    const distanceKm =
      typeof params.lat === 'number' && typeof params.lng === 'number'
        ? Number(haversineKm(params.lat, params.lng, matchedDistrict.lat, matchedDistrict.lng).toFixed(1))
        : undefined;
    return {
      name: matchedDistrict.apmc,
      district: matchedDistrict.en,
      districtId: matchedDistrict.id,
      resolutionMethod: 'selected_district_apmc',
      distanceKm,
    };
  }

  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    let best = KARNATAKA_DISTRICTS_META[0];
    let minKm = Infinity;
    for (const d of KARNATAKA_DISTRICTS_META) {
      const dist = haversineKm(params.lat, params.lng, d.lat, d.lng);
      if (dist < minKm) {
        minKm = dist;
        best = d;
      }
    }
    return {
      name: best.apmc,
      district: best.en,
      districtId: best.id,
      resolutionMethod: 'gps_nearest_apmc',
      distanceKm: Number(minKm.toFixed(1)),
    };
  }

  return {
    name: `${params.district.trim()} APMC`,
    district: params.district.trim(),
    resolutionMethod: 'fallback_district_name',
  };
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Gemini output did not contain a valid JSON object');
  }
}

function sanitizeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function computeSummaryStats(records: ValidatedPriceRecord[]) {
  if (records.length === 0) {
    return {
      minPrice: null,
      maxPrice: null,
      modalPrice: null,
      averageModalPrice: null,
      recordCount: 0,
    };
  }
  const minPrice = Math.min(...records.map((r) => r.minPrice));
  const maxPrice = Math.max(...records.map((r) => r.maxPrice));
  const sortedModals = [...records.map((r) => r.modalPrice)].sort((a, b) => a - b);
  const modalPrice = sortedModals[Math.floor(sortedModals.length / 2)];
  const averageModalPrice = Math.round(
    records.reduce((acc, r) => acc + r.modalPrice, 0) / records.length
  );
  return {
    minPrice,
    maxPrice,
    modalPrice,
    averageModalPrice,
    recordCount: records.length,
  };
}

function buildGroundingPrompt(args: {
  commodity: string;
  district: string;
  state: string;
  mandi: string;
  variety?: string;
  date?: string;
  language: string;
}): string {
  const langLabel = LANGUAGE_LABELS[args.language] || LANGUAGE_LABELS.en;
  const todayIso = new Date().toISOString().slice(0, 10);
  const targetDate = args.date || todayIso;

  return [
    `You are an agricultural mandi price verification assistant for India.`,
    `Use Google Search grounding right now to find CURRENT publicly reported wholesale APMC / Agmarknet / eNAM / Krishi Marata Vahini mandi prices for:`,
    `- Commodity: ${args.commodity}`,
    `- District: ${args.district}`,
    `- State: ${args.state}`,
    `- Target Mandi / APMC: ${args.mandi}`,
    args.variety ? `- Variety preference: ${args.variety}` : `- Variety: Any active traded variety`,
    `- Target date: ${targetDate} (or the most recent verified market report date within the last 7 days — always state the exact reported date).`,
    ``,
    `CRITICAL ACCURACY RULES:`,
    `1. ONLY include prices that directly appear in the grounded Google Search results.`,
    `2. NEVER invent, guess, extrapolate, or fabricate numeric prices.`,
    `3. NEVER present a price from an unrelated district (e.g. Davanagere) as the price for ${args.mandi} (${args.district}). If ${args.mandi} has no recent verified quote, you may ONLY report rows clearly labeled with their actual district/mandi if in ${args.district} or state "unavailable" if none exist.`,
    `4. Standardize prices to INR per quintal (100 kg). If a verified source reports INR/kg, convert explicitly by *100; if INR/tonne, divide by 10.`,
    `5. If two verified sources disagree on modal price for the same mandi and date, include both rows or explain the difference in "discrepancyNote".`,
    `6. If NO current verified price is available in search results, set "verificationStatus": "unavailable" and "priceRecords": [].`,
    `7. Write "summaryText" and "discrepancyNote" in ${langLabel}. Keep mandi names, crop variety, reportedDate (YYYY-MM-DD if known), numeric prices, and URLs exact.`,
    ``,
    `Respond ONLY with valid JSON matching this schema (no markdown commentary outside JSON):`,
    `{`,
    `  "verificationStatus": "verified" | "partially_verified" | "unavailable",`,
    `  "summaryText": "Short clear farmer-friendly summary in ${langLabel}",`,
    `  "discrepancyNote": null | "Note if sources show differing prices or older date",`,
    `  "reportedDate": "YYYY-MM-DD or null",`,
    `  "priceRecords": [`,
    `    {`,
    `      "mandi": "${args.mandi}",`,
    `      "district": "${args.district}",`,
    `      "variety": "e.g. Bunny / Hybrid / FAQ",`,
    `      "minPrice": 6800,`,
    `      "maxPrice": 7450,`,
    `      "modalPrice": 7150,`,
    `      "unit": "quintal",`,
    `      "reportedDate": "YYYY-MM-DD",`,
    `      "arrivalNote": "optional arrival volume or grade note"`,
    `    }`,
    `  ],`,
    `  "sources": [`,
    `    { "title": "Source name", "url": "https://...", "publishedDate": "YYYY-MM-DD" }`,
    `  ]`,
    `}`,
  ].join('\n');
}

async function callGeminiWithSearchGrounding(prompt: string): Promise<{
  rawText: string;
  groundingSources: GroundedSource[];
  searchQueries: string[];
  modelUsed: string;
}> {
  if (!env.geminiApiKey) {
    throw new Error('Gemini API key is not configured on the central backend.');
  }

  const candidateModels = Array.from(
    new Set([
      env.geminiModel || 'gemini-flash-latest',
      'gemini-3.8-flash',
      'gemini-flash-lite-latest',
      'gemini-3-flash-preview',
    ])
  );

  let lastStatus = 500;
  let lastErrorText = 'Gemini request failed';

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': env.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1600,
        },
      }),
    });

    if (!response.ok) {
      lastStatus = response.status;
      lastErrorText = await response.text().catch(() => response.statusText);
      // Try next supported fallback model on transient load, quota exhaustion, or deprecated model alias.
      if (response.status === 503 || response.status === 429 || response.status === 404) {
        continue;
      }
      throw new Error(`Gemini upstream error (${response.status}): ${lastErrorText.slice(0, 240)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          webSearchQueries?: string[];
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };

    const candidate = data.candidates?.[0];
    const rawText = (candidate?.content?.parts || [])
      .map((p) => p.text || '')
      .join('\n')
      .trim();

    if (!rawText) {
      lastErrorText = 'Empty response text from Gemini';
      continue;
    }

    const groundingSources: GroundedSource[] = [];
    for (const chunk of candidate?.groundingMetadata?.groundingChunks || []) {
      const safeUrl = chunk.web?.uri ? sanitizeHttpUrl(chunk.web.uri) : null;
      if (safeUrl) {
        groundingSources.push({
          title: (chunk.web?.title || 'Verified Market Source').slice(0, 180),
          url: safeUrl,
        });
      }
    }

    const searchQueries = (candidate?.groundingMetadata?.webSearchQueries || []).slice(0, 6);

    return {
      rawText,
      groundingSources,
      searchQueries,
      modelUsed: model,
    };
  }

  throw new Error(`Gemini search temporarily unavailable (${lastStatus}): ${lastErrorText.slice(0, 200)}`);
}

function normalizeAndValidateGeminiResult(args: {
  rawText: string;
  groundingSources: GroundedSource[];
  searchQueries: string[];
  modelUsed: string;
  request: z.infer<typeof geminiSearchSchema>;
  nearestMandi: GeminiMandiSearchResponse['nearestMandi'];
}): GeminiMandiSearchResponse {
  const parsedJson = extractJsonObject(args.rawText);
  const validated = rawGeminiPayloadSchema.parse(parsedJson);

  const normalizedRecords: ValidatedPriceRecord[] = [];
  for (const row of validated.priceRecords) {
    const minP = Math.round(Math.min(row.minPrice, row.maxPrice));
    const maxP = Math.round(Math.max(row.minPrice, row.maxPrice));
    const modalP = Math.round(row.modalPrice);
    if (minP <= 0 || maxP <= 0 || modalP <= 0) continue;

    normalizedRecords.push({
      mandi: row.mandi,
      district: row.district || args.nearestMandi.district,
      variety: row.variety || args.request.variety || 'Standard',
      minPrice: minP,
      maxPrice: maxP,
      modalPrice: modalP,
      unit: 'quintal',
      reportedDate: row.reportedDate || validated.reportedDate || args.request.date || 'Recent report',
      arrivalNote: row.arrivalNote,
    });
  }

  // Merge grounding sources (preferred) with model-provided verified URLs, deduplicated by URL.
  const seenUrls = new Set<string>();
  const mergedSources: GroundedSource[] = [];

  for (const src of args.groundingSources) {
    if (!seenUrls.has(src.url)) {
      seenUrls.add(src.url);
      mergedSources.push(src);
    }
  }
  for (const src of validated.sources) {
    const safeUrl = sanitizeHttpUrl(src.url);
    if (safeUrl && !seenUrls.has(safeUrl)) {
      seenUrls.add(safeUrl);
      mergedSources.push({
        title: src.title,
        url: safeUrl,
        publishedDate: src.publishedDate,
      });
    }
  }

  // Detect modal price spread across multiple reported rows for the same search.
  let discrepancyNote = validated.discrepancyNote || null;
  if (normalizedRecords.length > 1) {
    const modals = normalizedRecords.map((r) => r.modalPrice);
    const spreadPct = ((Math.max(...modals) - Math.min(...modals)) / Math.min(...modals)) * 100;
    if (spreadPct >= 15 && !discrepancyNote) {
      discrepancyNote = `Reported modal prices vary by ${Math.round(spreadPct)}% across varieties/markets in search results.`;
    }
  }

  let verificationStatus: GeminiMandiSearchResponse['verificationStatus'] = 'unavailable';
  if (normalizedRecords.length > 0) {
    if (
      validated.verificationStatus === 'partially_verified' ||
      mergedSources.length === 0 ||
      Boolean(discrepancyNote)
    ) {
      verificationStatus = 'partially_verified';
    } else {
      verificationStatus = 'verified';
    }
  }

  const summaryStats = computeSummaryStats(normalizedRecords);

  return {
    query: {
      commodity: args.request.commodity,
      district: args.nearestMandi.district,
      state: args.request.state,
      mandi: args.nearestMandi.name,
      variety: args.request.variety,
      date: args.request.date,
      language: args.request.language,
    },
    nearestMandi: args.nearestMandi,
    verificationStatus,
    summaryText:
      validated.summaryText ||
      (verificationStatus === 'unavailable'
        ? `No verified current mandi price found for ${args.request.commodity} in ${args.nearestMandi.name} (${args.nearestMandi.district}).`
        : `Found ${normalizedRecords.length} verified price record(s) for ${args.request.commodity} in ${args.nearestMandi.district}.`),
    discrepancyNote,
    currency: 'INR',
    unit: 'quintal',
    reportedDate: normalizedRecords[0]?.reportedDate || validated.reportedDate || null,
    searchedAt: new Date().toISOString(),
    cacheHit: false,
    modelUsed: args.modelUsed,
    summary: summaryStats,
    priceRecords: normalizedRecords,
    sources: mergedSources,
    searchQueries: args.searchQueries,
  };
}

/**
 * POST /api/v1/market-prices/gemini-search
 * Uses backend-only Gemini API with Google Search grounding to fetch & verify live mandi prices.
 */
marketPricesRouter.post('/gemini-search', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'Too many live mandi price searches. Please wait a minute and retry.',
      verificationStatus: 'search_failed',
    });
  }

  const parsed = geminiSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid market price search parameters',
      details: parsed.error.flatten(),
      verificationStatus: 'search_failed',
    });
  }

  const input = parsed.data;
  const nearestMandi = resolveNearestMandi({
    district: input.district,
    mandi: input.mandi,
    lat: input.lat,
    lng: input.lng,
  });

  const cacheKey = [
    input.commodity.toLowerCase(),
    nearestMandi.district.toLowerCase(),
    input.state.toLowerCase(),
    nearestMandi.name.toLowerCase(),
    (input.variety || '').toLowerCase(),
    (input.date || 'latest').toLowerCase(),
    input.language.toLowerCase(),
  ].join('|');

  if (!input.bypassCache) {
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({
        ...cached.payload,
        cacheHit: true,
      });
    }
  }

  const startedAt = Date.now();

  try {
    const prompt = buildGroundingPrompt({
      commodity: input.commodity,
      district: nearestMandi.district,
      state: input.state,
      mandi: nearestMandi.name,
      variety: input.variety,
      date: input.date,
      language: input.language,
    });

    const grounded = await callGeminiWithSearchGrounding(prompt);
    const result = normalizeAndValidateGeminiResult({
      rawText: grounded.rawText,
      groundingSources: grounded.groundingSources,
      searchQueries: grounded.searchQueries,
      modelUsed: grounded.modelUsed,
      request: input,
      nearestMandi,
    });

    searchCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload: result,
    });

    const elapsedMs = Date.now() - startedAt;
    logger.info(
      {
        event: 'gemini_mandi_search',
        commodity: input.commodity,
        district: nearestMandi.district,
        mandi: nearestMandi.name,
        status: result.verificationStatus,
        records: result.priceRecords.length,
        sources: result.sources.length,
        model: grounded.modelUsed,
        elapsedMs,
      },
      'Gemini grounded mandi search completed'
    );

    // Best-effort DB storage when PostgreSQL is active; never block response if DB is offline.
    if (result.priceRecords.length > 0) {
      const todayDate = new Date();
      prisma.marketPrice
        .createMany({
          data: result.priceRecords.slice(0, 5).map((r) => ({
            commodity: input.commodity,
            variety: r.variety,
            state: input.state,
            district: r.district,
            market: r.mandi,
            minPrice: r.minPrice,
            maxPrice: r.maxPrice,
            modalPrice: r.modalPrice,
            arrivalDate: todayDate,
            source: 'gemini_google_search',
          })),
        })
        .catch(() => undefined);
    }

    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini search service';
    logger.warn(
      {
        event: 'gemini_mandi_search_failed',
        commodity: input.commodity,
        district: nearestMandi.district,
        mandi: nearestMandi.name,
        error: message,
      },
      'Gemini grounded mandi search failed'
    );

    return res.status(502).json({
      query: {
        commodity: input.commodity,
        district: nearestMandi.district,
        state: input.state,
        mandi: nearestMandi.name,
        variety: input.variety,
        date: input.date,
        language: input.language,
      },
      nearestMandi,
      verificationStatus: 'search_failed',
      error: message,
      summaryText:
        'Live price verification could not be completed right now. No estimated prices are shown. Please retry.',
      discrepancyNote: null,
      currency: 'INR',
      unit: 'quintal',
      reportedDate: null,
      searchedAt: new Date().toISOString(),
      cacheHit: false,
      modelUsed: env.geminiModel || 'gemini-flash-latest',
      summary: computeSummaryStats([]),
      priceRecords: [],
      sources: [],
      searchQueries: [],
    });
  }
});

/**
 * GET /api/v1/market-prices
 * Reads previously cached/stored market prices from PostgreSQL (no data.gov.in dependency).
 */
marketPricesRouter.get('/', async (req, res) => {
  const commodity = String(req.query.commodity || '').trim();
  const state = String(req.query.state || 'Karnataka').trim();
  const district = String(req.query.district || '').trim();

  try {
    const records = await prisma.marketPrice.findMany({
      where: {
        ...(commodity ? { commodity: { contains: commodity, mode: 'insensitive' } } : {}),
        ...(state ? { state: { contains: state, mode: 'insensitive' } } : {}),
        ...(district ? { district: { contains: district, mode: 'insensitive' } } : {}),
      },
      orderBy: { arrivalDate: 'desc' },
      take: 30,
    });

    res.json({
      source: 'krishiai_postgres_cache',
      records,
    });
  } catch {
    res.json({
      source: 'krishiai_cache',
      records: [],
    });
  }
});

marketPricesRouter.get('/alerts', requireAuth, async (req: AuthedRequest, res) => {
  const alerts = await prisma.priceAlert.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ alerts });
});

marketPricesRouter.post('/alerts', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    commodity: z.string().min(2).max(80),
    district: z.string().min(2).max(80),
    targetPrice: z.coerce.number().positive(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid price alert', details: parsed.error.flatten() });
  }
  const alert = await prisma.priceAlert.create({
    data: {
      userId: req.user!.id,
      commodity: parsed.data.commodity,
      district: parsed.data.district,
      targetPrice: parsed.data.targetPrice,
    },
  });
  res.status(201).json({ alert });
});
