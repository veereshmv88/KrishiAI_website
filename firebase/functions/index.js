const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const express = require('express');
const cors = require('cors');
const { z } = require('zod');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

const KARNATAKA_DISTRICTS = [
  { id: 'bagalkote', en: 'Bagalkote', kn: 'ಬಾಗಲಕೋಟೆ', apmc: 'Bagalkote APMC', lat: 16.1691, lng: 75.6615 },
  { id: 'ballari', en: 'Ballari', kn: 'ಬಳ್ಳಾರಿ', apmc: 'Ballari APMC', lat: 15.1394, lng: 76.9214 },
  { id: 'belagavi', en: 'Belagavi', kn: 'ಬೆಳಗಾವಿ', apmc: 'Belagavi APMC', lat: 15.8497, lng: 74.4977 },
  { id: 'bengaluru_rural', en: 'Bengaluru Rural', kn: 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', apmc: 'Doddaballapura APMC', lat: 13.2927, lng: 77.5389 },
  { id: 'bengaluru_urban', en: 'Bengaluru Urban', kn: 'ಬೆಂಗಳೂರು ನಗರ', apmc: 'Yeshwanthpur APMC', lat: 13.025, lng: 77.534 },
  { id: 'bidar', en: 'Bidar', kn: 'ಬೀದರ್', apmc: 'Bidar APMC', lat: 17.9104, lng: 77.5199 },
  { id: 'chamarajanagara', en: 'Chamarajanagara', kn: 'ಚಾಮರಾಜನಗರ', apmc: 'Chamarajanagara APMC', lat: 11.9261, lng: 76.9437 },
  { id: 'chikkaballapura', en: 'Chikkaballapura', kn: 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ', apmc: 'Chikkaballapura APMC', lat: 13.4355, lng: 77.7315 },
  { id: 'chikkamagaluru', en: 'Chikkamagaluru', kn: 'ಚಿಕ್ಕಮಗಳೂರು', apmc: 'Chikkamagaluru APMC', lat: 13.3161, lng: 75.772 },
  { id: 'chitradurga', en: 'Chitradurga', kn: 'ಚಿತ್ರದುರ್ಗ', apmc: 'Chitradurga APMC', lat: 14.2251, lng: 76.398 },
  { id: 'dakshina_kannada', en: 'Dakshina Kannada', kn: 'ದಕ್ಷಿಣ ಕನ್ನಡ', apmc: 'Mangaluru APMC', lat: 12.9141, lng: 74.856 },
  { id: 'davanagere', en: 'Davanagere', kn: 'ದಾವಣಗೆರೆ', apmc: 'Davanagere APMC', lat: 14.4644, lng: 75.9218 },
  { id: 'dharwad', en: 'Dharwad', kn: 'ಧಾರವಾಡ', apmc: 'Hubballi APMC', lat: 15.3647, lng: 75.124 },
  { id: 'gadag', en: 'Gadag', kn: 'ಗದಗ', apmc: 'Gadag APMC', lat: 15.4315, lng: 75.6355 },
  { id: 'hassan', en: 'Hassan', kn: 'ಹಾಸನ', apmc: 'Hassan APMC', lat: 13.0072, lng: 76.0962 },
  { id: 'haveri', en: 'Haveri', kn: 'ಹಾವೇರಿ', apmc: 'Byadgi APMC', lat: 14.7951, lng: 75.3991 },
  { id: 'kalaburagi', en: 'Kalaburagi', kn: 'ಕಲಬುರಗಿ', apmc: 'Kalaburagi APMC', lat: 17.3297, lng: 76.8343 },
  { id: 'kodagu', en: 'Kodagu', kn: 'ಕೊಡಗು', apmc: 'Madikeri APMC', lat: 12.4244, lng: 75.7382 },
  { id: 'kolar', en: 'Kolar', kn: 'ಕೋಲಾರ', apmc: 'Kolar APMC', lat: 13.1362, lng: 78.1291 },
  { id: 'koppal', en: 'Koppal', kn: 'ಕೊಪ್ಪಳ', apmc: 'Gangavati APMC', lat: 15.35, lng: 76.1548 },
  { id: 'mandya', en: 'Mandya', kn: 'ಮಂಡ್ಯ', apmc: 'Mandya APMC', lat: 12.5218, lng: 76.8951 },
  { id: 'mysuru', en: 'Mysuru', kn: 'ಮೈಸೂರು', apmc: 'Mysuru APMC', lat: 12.2958, lng: 76.6394 },
  { id: 'raichur', en: 'Raichur', kn: 'ರಾಯಚೂರು', apmc: 'Raichur APMC', lat: 16.2076, lng: 77.3463 },
  { id: 'ramanagara', en: 'Ramanagara', kn: 'ರಾಮನಗರ', apmc: 'Ramanagara APMC', lat: 12.7159, lng: 77.2814 },
  { id: 'shivamogga', en: 'Shivamogga', kn: 'ಶಿವಮೊಗ್ಗ', apmc: 'Shivamogga APMC', lat: 13.9299, lng: 75.5681 },
  { id: 'tumakuru', en: 'Tumakuru', kn: 'ತುಮಕೂರು', apmc: 'Tiptur APMC', lat: 13.3379, lng: 77.1173 },
  { id: 'udupi', en: 'Udupi', kn: 'ಉಡುಪಿ', apmc: 'Udupi APMC', lat: 13.3409, lng: 74.7421 },
  { id: 'uttara_kannada', en: 'Uttara Kannada', kn: 'ಉತ್ತರ ಕನ್ನಡ', apmc: 'Sirsi APMC', lat: 14.6195, lng: 74.8354 },
  { id: 'vijayanagara', en: 'Vijayanagara', kn: 'ವಿಜಯನಗರ', apmc: 'Hosapete APMC', lat: 15.2689, lng: 76.3909 },
  { id: 'vijayapura', en: 'Vijayapura', kn: 'ವಿಜಯಪುರ', apmc: 'Vijayapura APMC', lat: 16.8302, lng: 75.71 },
  { id: 'yadgir', en: 'Yadgir', kn: 'ಯಾದಗಿರಿ', apmc: 'Yadgir APMC', lat: 16.7701, lng: 77.1376 },
];

const DEFAULT_FLAGS = {
  copilotEnabled: true,
  leafScannerEnabled: true,
  ocrScannerEnabled: true,
  qualityGraderEnabled: true,
  mandiGeminiEnabled: true,
  translationEnabled: true,
  voiceAssistantEnabled: true,
};

const searchCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getGeminiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getGeminiModel() {
  return (process.env.GEMINI_MODEL || 'gemini-flash-latest').trim();
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function resolveDistrictMeta(raw = '') {
  const norm = String(raw).trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!norm) return null;
  return (
    KARNATAKA_DISTRICTS.find(
      (d) =>
        d.id.replace(/_/g, ' ') === norm ||
        d.en.toLowerCase() === norm ||
        d.apmc.toLowerCase() === norm ||
        d.kn === raw.trim()
    ) ||
    KARNATAKA_DISTRICTS.find((d) => norm.includes(d.en.toLowerCase()) || d.en.toLowerCase().includes(norm)) ||
    null
  );
}

function resolveNearestMandi({ district, mandi, lat, lng }) {
  const matched = resolveDistrictMeta(district);
  if (mandi && mandi.trim()) {
    return {
      name: mandi.trim(),
      district: matched?.en || district.trim(),
      districtId: matched?.id,
      resolutionMethod: 'manual_mandi',
    };
  }
  if (matched) {
    return {
      name: matched.apmc,
      district: matched.en,
      districtId: matched.id,
      resolutionMethod: 'selected_district_apmc',
      distanceKm: typeof lat === 'number' && typeof lng === 'number'
        ? Number(haversineKm(lat, lng, matched.lat, matched.lng).toFixed(1))
        : undefined,
    };
  }
  if (typeof lat === 'number' && typeof lng === 'number') {
    let best = KARNATAKA_DISTRICTS[0];
    let minKm = Infinity;
    for (const d of KARNATAKA_DISTRICTS) {
      const distKm = haversineKm(lat, lng, d.lat, d.lng);
      if (distKm < minKm) {
        minKm = distKm;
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
  return { name: `${district.trim()} APMC`, district: district.trim(), resolutionMethod: 'fallback_district_name' };
}

function extractJsonObject(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    throw new Error('Model response did not contain valid JSON');
  }
}

function sanitizeHttpUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

async function callGemini({ prompt, systemInstruction, imageDataUrl, tools, temperature = 0.2, maxOutputTokens = 1200 }) {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on Firebase Functions server.');
  }
  const parts = [{ text: prompt }];
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const [hdr, b64] = imageDataUrl.split(',');
    const mimeType = hdr.match(/data:(.*?);/)?.[1] || 'image/jpeg';
    parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }
  const models = Array.from(new Set([getGeminiModel(), 'gemini-3.8-flash', 'gemini-flash-lite-latest']));
  let lastStatus = 502;
  let lastErr = 'Gemini upstream failed';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      contents: [{ role: 'user', parts }],
      ...(tools ? { tools } : {}),
      generationConfig: { temperature, maxOutputTokens },
    };
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      lastStatus = r.status;
      lastErr = await r.text().catch(() => r.statusText);
      if (r.status === 503 || r.status === 429 || r.status === 404) continue;
      throw new Error(`Gemini error (${r.status}): ${lastErr.slice(0, 180)}`);
    }
    const data = await r.json();
    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
    if (!text) continue;
    const groundingSources = (candidate?.groundingMetadata?.groundingChunks || [])
      .map((c) => {
        const safeUrl = c.web?.uri ? sanitizeHttpUrl(c.web.uri) : null;
        return safeUrl ? { title: (c.web?.title || 'Verified Source').slice(0, 180), url: safeUrl } : null;
      })
      .filter(Boolean);
    const searchQueries = (candidate?.groundingMetadata?.webSearchQueries || []).slice(0, 6);
    return { text, modelUsed: model, groundingSources, searchQueries };
  }
  throw new Error(`Gemini temporarily unavailable (${lastStatus}): ${lastErr.slice(0, 180)}`);
}

const geminiSearchSchema = z.object({
  commodity: z.string().trim().min(1).max(100),
  district: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100).default('Karnataka'),
  mandi: z.string().trim().max(120).optional(),
  variety: z.string().trim().max(100).optional(),
  date: z.string().trim().max(40).optional(),
  language: z.string().trim().min(2).max(16).default('en'),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  bypassCache: z.boolean().optional(),
});

const rawMandiSchema = z.object({
  verificationStatus: z.enum(['verified', 'partially_verified', 'unavailable']).optional(),
  summaryText: z.string().trim().optional().default(''),
  discrepancyNote: z.string().trim().nullable().optional(),
  reportedDate: z.string().trim().nullable().optional(),
  priceRecords: z.array(z.object({
    mandi: z.string().trim().min(1),
    district: z.string().trim().optional(),
    variety: z.string().trim().optional().default('Standard'),
    minPrice: z.coerce.number().finite().positive().max(500000),
    maxPrice: z.coerce.number().finite().positive().max(500000),
    modalPrice: z.coerce.number().finite().positive().max(500000),
    reportedDate: z.string().trim().optional(),
    arrivalNote: z.string().trim().optional(),
  })).optional().default([]),
  sources: z.array(z.object({
    title: z.string().trim().min(1),
    url: z.string().trim().url(),
    publishedDate: z.string().trim().optional(),
  })).optional().default([]),
});

function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'krishiai-firebase-server',
      projectId: process.env.GCLOUD_PROJECT || 'krishiai-web-2026',
      geminiConfigured: Boolean(getGeminiKey()),
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/weather', async (req, res) => {
    const meta = resolveDistrictMeta(String(req.query.district || 'mandya')) || KARNATAKA_DISTRICTS[20];
    const lat = Number(req.query.lat) || meta.lat;
    const lng = Number(req.query.lng) || meta.lng;
    try {
      const qs = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lng),
        current: 'temperature_2m,relative_humidity_2m,rain,wind_speed_10m',
        hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,wind_speed_10m,soil_moisture_0_to_7cm,soil_temperature_6cm',
        daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum',
        past_days: '7',
        forecast_days: '7',
        timezone: 'Asia/Kolkata',
      });
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?${qs.toString()}`);
      if (!r.ok) throw new Error('Open-Meteo HTTP ' + r.status);
      const data = await r.json();
      const todayIso = new Date().toISOString().slice(0, 10);
      const hTimes = data.hourly?.time || [];
      const hIdx = Math.max(0, hTimes.findIndex((t) => t.slice(0, 10) >= todayIso));
      const hourlyNext24h = hTimes.slice(hIdx, hIdx + 24).map((timeStr, off) => {
        const i = hIdx + off;
        return {
          time: timeStr,
          tempC: Number((data.hourly?.temperature_2m?.[i] ?? 26).toFixed(1)),
          humidityPct: Math.round(data.hourly?.relative_humidity_2m?.[i] ?? 60),
          rainProbPct: Math.round(data.hourly?.precipitation_probability?.[i] ?? 0),
          windKmh: Number((data.hourly?.wind_speed_10m?.[i] ?? 8).toFixed(1)),
          soilMoisture0to7cm: data.hourly?.soil_moisture_0_to_7cm?.[i] ?? null,
        };
      });
      const past7Days = [];
      const forecast7Days = [];
      (data.daily?.time || []).forEach((dt, i) => {
        const entry = {
          date: dt,
          tempMaxC: Number((data.daily?.temperature_2m_max?.[i] ?? 30).toFixed(1)),
          tempMinC: Number((data.daily?.temperature_2m_min?.[i] ?? 19).toFixed(1)),
          rainSumMm: Number((data.daily?.precipitation_sum?.[i] ?? 0).toFixed(1)),
          windMaxKmh: Number((data.daily?.wind_speed_10m_max?.[i] ?? 10).toFixed(1)),
          et0Mm: data.daily?.et0_fao_evapotranspiration?.[i] ?? null,
          shortwaveRadiationMj: data.daily?.shortwave_radiation_sum?.[i] ?? null,
        };
        if (dt < todayIso) past7Days.push(entry);
        else forecast7Days.push(entry);
      });
      const curTemp = Number((data.current?.temperature_2m ?? 26).toFixed(1));
      const curHum = Math.round(data.current?.relative_humidity_2m ?? 60);
      const curRain = Number((data.current?.rain ?? 0).toFixed(1));
      const curWind = Number((data.current?.wind_speed_10m ?? 10).toFixed(1));
      const firstRainProb = hourlyNext24h[0]?.rainProbPct ?? (curRain > 0 ? 75 : 10);
      const safeNow = curWind < 15 && firstRainProb < 30 && curTemp <= 35 && curRain === 0;
      const weather = {
        district: meta.id,
        districtEn: meta.en,
        lat,
        lng,
        source: 'open-meteo.com (Live Satellite & IMD Grid via Firebase Server)',
        fetchedAt: new Date().toISOString(),
        live: true,
        current: {
          tempC: curTemp,
          humidityPct: curHum,
          rainMm: curRain,
          windKmh: curWind,
          summary: curRain > 1 ? 'Rain / Showers' : curWind > 20 ? 'Windy / Partly Cloudy' : 'Clear / Fair Sky',
          soilMoisture0to7cm: data.hourly?.soil_moisture_0_to_7cm?.[hIdx] ?? null,
          soilTemp6cmC: data.hourly?.soil_temperature_6cm?.[hIdx] ?? null,
          et0Mm: forecast7Days[0]?.et0Mm ?? null,
        },
        sprayAdvisory: {
          safeToSprayNow: safeNow,
          reason: safeNow
            ? `Good spray window: wind ${curWind} km/h, rain risk ${firstRainProb}%, temp ${curTemp}°C.`
            : `Hold spray: wind ${curWind} km/h, rain risk ${firstRainProb}%, temp ${curTemp}°C.`,
          windKmh: curWind,
          rainProbPct: firstRainProb,
          tempC: curTemp,
          nextSafeHours: hourlyNext24h.filter((h) => h.windKmh < 15 && h.rainProbPct < 30 && h.tempC <= 35).slice(0, 6).map((h) => h.time.slice(11, 16)),
        },
        past7Days: past7Days.slice(-7),
        hourlyNext24h,
        forecast7Days: forecast7Days.slice(0, 7),
        tomorrowCropAdvisory: (forecast7Days[1] || forecast7Days[0])?.rainSumMm >= 5
          ? 'Rain expected tomorrow — hold spraying and check field drainage.'
          : 'Favorable dry window tomorrow for morning farm operations.',
      };
      db.collection('weatherRecords').add({ district: meta.id, tempC: curTemp, fetchedAt: new Date().toISOString() }).catch(() => {});
      return res.json({ weather, live: true });
    } catch {
      return res.status(502).json({ weather: null, live: false, message: 'Live weather temporarily unreachable.' });
    }
  });

  router.post('/market-prices/gemini-search', async (req, res) => {
    const parsed = geminiSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid search parameters', verificationStatus: 'search_failed' });
    }
    const input = parsed.data;
    const nearestMandi = resolveNearestMandi(input);
    const cacheKey = `${input.commodity}|${nearestMandi.district}|${nearestMandi.name}|${input.language}`.toLowerCase();
    if (!input.bypassCache && searchCache.has(cacheKey)) {
      const hit = searchCache.get(cacheKey);
      if (hit.expiresAt > Date.now()) return res.json({ ...hit.payload, cacheHit: true });
    }
    try {
      const prompt = [
        `Search current publicly reported wholesale APMC / Agmarknet / eNAM mandi prices for ${input.commodity} in ${nearestMandi.name} (${nearestMandi.district}, ${input.state}).`,
        `Never invent numeric prices. Standardize to INR/quintal. Language for summaryText: ${input.language === 'kn' ? 'Kannada' : 'English'}.`,
        `Respond ONLY with JSON: { "verificationStatus": "verified"|"partially_verified"|"unavailable", "summaryText": string, "discrepancyNote": string|null, "reportedDate": string|null, "priceRecords": [{ "mandi": string, "district": string, "variety": string, "minPrice": number, "maxPrice": number, "modalPrice": number, "reportedDate": string }], "sources": [{ "title": string, "url": string }] }`,
      ].join('\n');
      const gem = await callGemini({ prompt, tools: [{ google_search: {} }], temperature: 0.1, maxOutputTokens: 1600 });
      const validated = rawMandiSchema.parse(extractJsonObject(gem.text));
      const records = validated.priceRecords
        .filter((r) => r.minPrice > 0 && r.maxPrice > 0 && r.modalPrice > 0)
        .map((r) => ({
          mandi: r.mandi,
          district: r.district || nearestMandi.district,
          variety: r.variety || input.variety || 'Standard',
          minPrice: Math.round(Math.min(r.minPrice, r.maxPrice)),
          maxPrice: Math.round(Math.max(r.minPrice, r.maxPrice)),
          modalPrice: Math.round(r.modalPrice),
          unit: 'quintal',
          reportedDate: r.reportedDate || validated.reportedDate || input.date || 'Recent report',
          arrivalNote: r.arrivalNote,
        }));
      const seen = new Set();
      const sources = [];
      for (const s of [...gem.groundingSources, ...validated.sources]) {
        const u = sanitizeHttpUrl(s.url);
        if (u && !seen.has(u)) {
          seen.add(u);
          sources.push({ title: s.title, url: u, publishedDate: s.publishedDate });
        }
      }
      const modals = records.map((r) => r.modalPrice);
      let discrepancyNote = validated.discrepancyNote || null;
      if (modals.length > 1) {
        const spread = ((Math.max(...modals) - Math.min(...modals)) / Math.min(...modals)) * 100;
        if (spread >= 15 && !discrepancyNote) discrepancyNote = `Reported modal prices vary by ${Math.round(spread)}% across varieties/markets.`;
      }
      const verificationStatus = records.length === 0 ? 'unavailable' : (validated.verificationStatus === 'partially_verified' || sources.length === 0 || discrepancyNote ? 'partially_verified' : 'verified');
      const sorted = [...modals].sort((a, b) => a - b);
      const summary = records.length
        ? {
            minPrice: Math.min(...records.map((r) => r.minPrice)),
            maxPrice: Math.max(...records.map((r) => r.maxPrice)),
            modalPrice: sorted[Math.floor(sorted.length / 2)],
            averageModalPrice: Math.round(modals.reduce((a, b) => a + b, 0) / modals.length),
            recordCount: records.length,
          }
        : { minPrice: null, maxPrice: null, modalPrice: null, averageModalPrice: null, recordCount: 0 };

      const payload = {
        query: { commodity: input.commodity, district: nearestMandi.district, state: input.state, mandi: nearestMandi.name, language: input.language },
        nearestMandi,
        verificationStatus,
        summaryText: validated.summaryText || `Checked ${nearestMandi.name} (${nearestMandi.district}) for ${input.commodity}.`,
        discrepancyNote,
        currency: 'INR',
        unit: 'quintal',
        reportedDate: records[0]?.reportedDate || validated.reportedDate || null,
        searchedAt: new Date().toISOString(),
        cacheHit: false,
        modelUsed: gem.modelUsed,
        summary,
        priceRecords: records,
        sources,
        searchQueries: gem.searchQueries,
      };
      searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
      return res.json(payload);
    } catch (err) {
      return res.status(502).json({
        verificationStatus: 'search_failed',
        nearestMandi,
        error: err instanceof Error ? err.message : 'Gemini search failed',
        priceRecords: [],
        sources: [],
        summary: { minPrice: null, maxPrice: null, modalPrice: null, averageModalPrice: null, recordCount: 0 },
      });
    }
  });

  router.get('/ai/copilot/feature-flags', (_req, res) => {
    res.json({ flags: DEFAULT_FLAGS, geminiConfigured: Boolean(getGeminiKey()) });
  });

  router.post('/ai/copilot/public-assist', async (req, res) => {
    const parsed = z.object({ prompt: z.string().min(1).max(3000), systemInstruction: z.string().max(1500).optional(), language: z.string().default('kn'), imageDataUrl: z.string().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid AI request' });
    try {
      const gem = await callGemini({
        prompt: parsed.data.prompt,
        systemInstruction: parsed.data.systemInstruction || `You are KrishiAI agricultural assistant for Karnataka. Reply concisely in ${parsed.data.language === 'kn' ? 'Kannada' : 'English'}.`,
        imageDataUrl: parsed.data.imageDataUrl,
      });
      return res.json({ configured: true, source: 'firebase_functions_gemini', model: gem.modelUsed, text: gem.text });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'AI failure' });
    }
  });

  router.post('/ai/copilot/leaf-scan', async (req, res) => {
    const parsed = z.object({ cropName: z.string().min(1), imageDataUrl: z.string().min(20), notes: z.string().optional(), lang: z.string().default('kn') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Leaf image required' });
    try {
      const gem = await callGemini({
        prompt: `Screen this leaf image for crop "${parsed.data.cropName}". Notes: "${parsed.data.notes || 'None'}". Reply ONLY JSON { "possibleCondition": string, "confidencePct": number, "uncertain": boolean, "symptoms": string[], "explanation": string, "prevention": string[], "disclaimer": string } in ${parsed.data.lang === 'kn' ? 'Kannada' : 'English'}.`,
        imageDataUrl: parsed.data.imageDataUrl,
        temperature: 0.15,
      });
      return res.json({ ...extractJsonObject(gem.text), configured: true, isConfirmedDiagnosis: false, modelUsed: gem.modelUsed });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Leaf scan failed' });
    }
  });

  router.post('/ai/copilot/ocr-scan', async (req, res) => {
    const parsed = z.object({ docKind: z.string().default('pesticide_label'), imageDataUrl: z.string().min(20), cropName: z.string().optional(), lang: z.string().default('kn') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Image required' });
    try {
      const gem = await callGemini({
        prompt: `Extract ONLY clearly printed OCR text from this ${parsed.data.docKind}. If dosage unclear write "Dosage not found — read printed label". JSON: { "docKind": "${parsed.data.docKind}", "productOrSupplier": string, "activeIngredient": string|null, "dosageText": string, "totalAmount": number|null, "detectedText": string, "safetyWarnings": string[], "summary": string }`,
        imageDataUrl: parsed.data.imageDataUrl,
        temperature: 0.1,
      });
      return res.json({ ...extractJsonObject(gem.text), modelUsed: gem.modelUsed });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'OCR failed' });
    }
  });

  router.post('/ai/copilot/quality-grade', async (req, res) => {
    const parsed = z.object({ cropName: z.string().min(1), imageDataUrl: z.string().min(20), lang: z.string().default('kn') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Crop image required' });
    try {
      const gem = await callGemini({
        prompt: `Visually inspect this "${parsed.data.cropName}" lot honestly. JSON: { "gradeEstimate": "Grade A"|"Grade B"|"Uncertain", "visualScore": number, "defectsObserved": string[], "sortingAdvice": string, "summary": string } in ${parsed.data.lang === 'kn' ? 'Kannada' : 'English'}.`,
        imageDataUrl: parsed.data.imageDataUrl,
        temperature: 0.15,
      });
      return res.json({ ...extractJsonObject(gem.text), modelUsed: gem.modelUsed, preliminary: true });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Quality grading failed' });
    }
  });

  router.post('/ai/copilot/translate', async (req, res) => {
    const parsed = z.object({ text: z.string().min(1).max(2000), targetLang: z.string().default('kn') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Text required' });
    try {
      const langName = parsed.data.targetLang === 'kn' ? 'Kannada' : parsed.data.targetLang === 'hi' ? 'Hindi' : 'English';
      const gem = await callGemini({ prompt: `Translate accurately to ${langName}, returning only the translated sentence:\n${parsed.data.text}`, temperature: 0.1, maxOutputTokens: 400 });
      return res.json({ translatedText: gem.text.trim(), modelUsed: gem.modelUsed });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Translation failed' });
    }
  });

  router.post('/ai/copilot/chat-assist', async (req, res) => {
    const parsed = z.object({ mode: z.enum(['suggest_replies', 'summarize']), role: z.string().default('farmer'), listingTitle: z.string().default('Crop Lot'), messages: z.array(z.string()).max(25), lang: z.string().default('kn') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid request' });
    try {
      const langName = parsed.data.lang === 'kn' ? 'Kannada' : 'English';
      const prompt = parsed.data.mode === 'suggest_replies'
        ? `Suggest 3 polite trade replies in ${langName} for ${parsed.data.role} on "${parsed.data.listingTitle}". Never reveal phones/UPI. Messages:\n${parsed.data.messages.join('\n')}\nJSON: { "replies": string[] }`
        : `Summarize agreed price/qty/pending items in ${langName}:\n${parsed.data.messages.join('\n')}\nJSON: { "summary": string }`;
      const gem = await callGemini({ prompt, temperature: 0.2, maxOutputTokens: 500 });
      return res.json(extractJsonObject(gem.text));
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Chat assist failed' });
    }
  });

  router.post('/auth/agent-callback', async (req, res) => {
    const parsed = z.object({ fullName: z.string().min(2), phone: z.string().min(8), role: z.enum(['farmer', 'buyer']), district: z.string(), preferredLanguage: z.string().default('kn'), preferredSlot: z.string().default('Morning') }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid callback payload' });
    try {
      const ref = await db.collection('agentCallbacks').add({ ...parsed.data, status: 'pending', createdAt: new Date().toISOString() });
      return res.status(201).json({ callback: { id: ref.id, ...parsed.data, status: 'pending' } });
    } catch (err) {
      return res.status(201).json({ callback: { id: 'cb_' + Date.now(), ...parsed.data, status: 'queued' } });
    }
  });

  return router;
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '8mb' }));

const apiRouter = createApiRouter();
app.use('/api/v1', apiRouter);
app.use('/', apiRouter);

exports.api = onRequest(
  {
    region: 'asia-south1',
    timeoutSeconds: 60,
    memory: '512MiB',
  },
  app
);
