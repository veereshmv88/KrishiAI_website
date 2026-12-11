import { loadConfig, resolveDefaultBackendUrl, CLOUD_EDGE_API_URL } from '../config.js';
import { KARNATAKA_DISTRICTS, KARNATAKA_CROPS, haversineKm } from '../data/karnataka.js';

const MANDI_CACHE_KEY = 'krishiai_gemini_mandi_cache_v1';
const LEGACY_STORAGE_KEYS = ['krishiai_agmarknet_cache_v1'];

// Clean up any legacy Agmarknet localStorage key once on load.
try {
  LEGACY_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
} catch {
  // Ignore storage restrictions
}

export function getBackendApiBaseUrl() {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname || '';
    if (h && h !== 'localhost' && h !== '127.0.0.1') {
      return CLOUD_EDGE_API_URL;
    }
  }
  const cfg = loadConfig();
  const stored = localStorage.getItem('krishiai_api_url');
  const configured = (cfg.backendApiUrl || (stored && !stored.includes('localhost') ? stored : '') || resolveDefaultBackendUrl()).trim();
  return configured.replace(/\/+$/, '');
}

/**
 * Resolves the nearest / target APMC mandi strictly from the selected district
 * (or GPS coordinates when no district is pinned).
 * Never labels another district's mandi (e.g. Davanagere) as nearest to Belagavi.
 */
export function resolveTargetMandiForDistrict(districtIdOrName = '', manualMandi = '', userCoords = null) {
  const rawDist = String(districtIdOrName || '').trim();
  const matchedDist =
    KARNATAKA_DISTRICTS.find(
      (d) =>
        d.id === rawDist ||
        d.en.toLowerCase() === rawDist.toLowerCase() ||
        d.kn === rawDist ||
        d.apmc.toLowerCase() === rawDist.toLowerCase()
    ) || null;

  if (manualMandi && manualMandi.trim()) {
    return {
      market: manualMandi.trim(),
      district: matchedDist ? matchedDist.en : rawDist || 'Karnataka',
      districtId: matchedDist?.id || '',
      resolutionMethod: 'manual_mandi',
      distanceKm: matchedDist && userCoords ? Math.round(haversineKm(userCoords.lat, userCoords.lng, matchedDist.lat, matchedDist.lng)) : null,
    };
  }

  if (matchedDist) {
    return {
      market: matchedDist.apmc,
      district: matchedDist.en,
      districtId: matchedDist.id,
      resolutionMethod: 'selected_district_apmc',
      distanceKm: userCoords ? Math.round(haversineKm(userCoords.lat, userCoords.lng, matchedDist.lat, matchedDist.lng)) : null,
    };
  }

  if (userCoords && typeof userCoords.lat === 'number' && typeof userCoords.lng === 'number') {
    let best = KARNATAKA_DISTRICTS[0];
    let minKm = Infinity;
    for (const d of KARNATAKA_DISTRICTS) {
      const km = haversineKm(userCoords.lat, userCoords.lng, d.lat, d.lng);
      if (km < minKm) {
        minKm = km;
        best = d;
      }
    }
    return {
      market: best.apmc,
      district: best.en,
      districtId: best.id,
      resolutionMethod: 'gps_nearest_apmc',
      distanceKm: Math.round(minKm),
    };
  }

  return {
    market: 'Bengaluru (Yeshwanthpur APMC)',
    district: 'Bengaluru Urban',
    districtId: 'bengaluru_urban',
    resolutionMethod: 'default_state_hub',
    distanceKm: null,
  };
}

export function resolveCommodityLabel(cropIdOrName = '') {
  const raw = String(cropIdOrName || '').trim();
  if (!raw) return 'Ragi';
  const crop = KARNATAKA_CROPS.find((c) => c.id === raw || c.en.toLowerCase() === raw.toLowerCase());
  return crop ? crop.en : raw;
}

export function getCachedGeminiMandi() {
  try {
    const raw = localStorage.getItem(MANDI_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCachedGeminiMandi(payload) {
  try {
    localStorage.setItem(MANDI_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
  return payload;
}

/**
 * Queries ONLY the central KrishiAI backend endpoint:
 * POST /api/v1/market-prices/gemini-search
 * Never calls Gemini or data.gov.in directly from browser JavaScript.
 */
export async function fetchGeminiMandiPrices({
  commodity = '',
  district = '',
  state = 'Karnataka',
  mandi = '',
  variety = '',
  date = '',
  language = 'en',
  coords = null,
  bypassCache = false,
} = {}) {
  const commodityName = resolveCommodityLabel(commodity);
  const targetMandi = resolveTargetMandiForDistrict(district, mandi, coords);
  const endpoint = `${getBackendApiBaseUrl()}/market-prices/gemini-search`;

  const body = {
    commodity: commodityName,
    district: targetMandi.district,
    state,
    mandi: targetMandi.market,
    ...(variety ? { variety: variety.trim() } : {}),
    ...(date ? { date: date.trim() } : {}),
    language: language || 'en',
    ...(coords && typeof coords.lat === 'number' && typeof coords.lng === 'number'
      ? { lat: coords.lat, lng: coords.lng }
      : {}),
    ...(bypassCache ? { bypassCache: true } : {}),
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      return {
        verificationStatus: 'search_failed',
        nearestMandi: {
          name: targetMandi.market,
          district: targetMandi.district,
          districtId: targetMandi.districtId,
          resolutionMethod: targetMandi.resolutionMethod,
        },
        query: body,
        summary: { minPrice: null, maxPrice: null, modalPrice: null, averageModalPrice: null, recordCount: 0 },
        priceRecords: [],
        sources: [],
        searchedAt: new Date().toISOString(),
        summaryText: data?.error || data?.summaryText || `Central backend returned HTTP ${res.status}. Please ensure the KrishiAI backend server is running and retry.`,
        error: data?.error || `Search request failed (HTTP ${res.status}).`,
      };
    }

    if (Array.isArray(data.priceRecords) && data.priceRecords.length > 0) {
      saveCachedGeminiMandi(data);
    }
    return data;
  } catch (err) {
    return {
      verificationStatus: 'search_failed',
      nearestMandi: {
        name: targetMandi.market,
        district: targetMandi.district,
        districtId: targetMandi.districtId,
        resolutionMethod: targetMandi.resolutionMethod,
      },
      query: body,
      summary: { minPrice: null, maxPrice: null, modalPrice: null, averageModalPrice: null, recordCount: 0 },
      priceRecords: [],
      sources: [],
      searchedAt: new Date().toISOString(),
      summaryText: 'Could not reach the KrishiAI Central Backend Server. Start the backend service and try again.',
      error: `Backend connection failed: ${err.message}`,
    };
  }
}

export function compareListingWithGeminiMandi(listing, priceRecords = []) {
  if (!Array.isArray(priceRecords) || !priceRecords.length) {
    return { comparable: false, reason: 'Fetch live Gemini mandi prices to compare against market rates' };
  }
  const crop = KARNATAKA_CROPS.find((c) => c.id === listing.cropId);
  const cropBase = (crop?.en || listing.cropName || '').split('(')[0].trim().toLowerCase();
  const modals = priceRecords
    .map((r) => Number(r.modalPrice))
    .filter((v) => Number.isFinite(v) && v > 0);
  if (!modals.length) {
    return { comparable: false, reason: 'No matching modal price available' };
  }
  const sorted = [...modals].sort((a, b) => a - b);
  const mandiMedian = sorted[Math.floor(sorted.length / 2)];
  const diff = Number(listing.pricePerQuintal) - mandiMedian;
  const pct = Math.round((diff / mandiMedian) * 100);
  return {
    comparable: true,
    cropBase,
    mandiMedian,
    diff,
    pct,
    verdict: pct <= -5 ? 'below_mandi' : pct <= 5 ? 'fair_market' : 'above_mandi',
  };
}
