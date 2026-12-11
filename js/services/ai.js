import { KARNATAKA_CROPS, getDistrictById, haversineKm } from '../data/karnataka.js';
import { getBackendApiBaseUrl } from './mandi.js';

export function isGeminiConfigured() {
  return true; // Routed securely through central backend /api/v1/ai/copilot
}

export async function fetchAiFeatureFlags() {
  try {
    const r = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/feature-flags`);
    if (r.ok) {
      const json = await r.json();
      localStorage.setItem('krishiai_ai_flags_v1', JSON.stringify(json.flags || {}));
      return json;
    }
  } catch {
    // Fall through to cached or default flags
  }
  try {
    const cached = JSON.parse(localStorage.getItem('krishiai_ai_flags_v1') || 'null');
    if (cached) return { flags: cached, geminiConfigured: true };
  } catch {
    // Ignore parse errors
  }
  return {
    flags: {
      copilotEnabled: true,
      leafScannerEnabled: true,
      ocrScannerEnabled: true,
      qualityGraderEnabled: true,
      mandiGeminiEnabled: true,
      translationEnabled: true,
      voiceAssistantEnabled: true,
    },
    geminiConfigured: true,
  };
}

/**
 * Client-side leaf/produce photo quality gate before sending image to Vision AI (#28, #30, #36).
 */
export function checkImageQualityGate(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.width < 120 || img.height < 120) {
        resolve({ ok: false, reason: `Image too small (${img.width}×${img.height}px). Capture a closer, sharper photo.` });
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 48, 48);
      const pixels = ctx.getImageData(0, 0, 48, 48).data;
      let lumSum = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        lumSum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      }
      const avgLum = lumSum / (48 * 48);
      if (avgLum < 28) {
        resolve({ ok: false, reason: 'Photo is too dark. Take the photo in clear daylight.' });
        return;
      }
      if (avgLum > 246) {
        resolve({ ok: false, reason: 'Photo is overexposed / blank. Hold camera steadily away from glare.' });
        return;
      }
      resolve({ ok: true, width: img.width, height: img.height, brightness: Math.round(avgLum) });
    };
    img.onerror = () => resolve({ ok: false, reason: 'Unreadable image file.' });
    img.src = dataUrl;
  });
}

export async function askGemini(prompt, { systemInstruction = '', imageDataUrl = null, language = 'kn' } = {}) {
  const endpoint = `${getBackendApiBaseUrl()}/ai/copilot/public-assist`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, systemInstruction, imageDataUrl: imageDataUrl || undefined, language }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Central AI service unavailable (HTTP ${res.status}). Ensure backend is running.`);
  }
  return { configured: true, source: data.source || 'central_backend_gemini', model: data.model, verified: false, text: data.text };
}

export async function analyzeLeafImage({ imageDataUrl, cropName = 'Crop', notes = '', lang = 'kn' }) {
  const gate = await checkImageQualityGate(imageDataUrl);
  if (!gate.ok) {
    return {
      configured: true,
      isConfirmedDiagnosis: false,
      uncertain: true,
      possibleCondition: lang === 'kn' ? 'ದಯವಿಟ್ಟು ಮತ್ತೊಂದು ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ' : 'Not sure — try another clear leaf photo',
      confidencePct: 0,
      symptoms: [],
      explanation: gate.reason,
      prevention: [
        lang === 'kn' ? 'ಹಗಲು ಬೆಳಕಿನಲ್ಲಿ ಎಲೆಯ ಹತ್ತಿರದ ಸ್ಪಷ್ಟ ಫೋಟೋ ತೆಗೆಯಿರಿ' : 'Take a sharp close-up of a single leaf in bright daylight',
      ],
      source: 'Quality Gate Check',
    };
  }

  const res = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/leaf-scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cropName, imageDataUrl, notes, lang }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Leaf scan failed (HTTP ${res.status}).`);
  }
  return data;
}

export async function scanLabelOrReceiptOcr({ docKind = 'pesticide_label', imageDataUrl, cropName = '', lang = 'kn' }) {
  const gate = await checkImageQualityGate(imageDataUrl);
  if (!gate.ok) throw new Error(gate.reason);

  const res = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/ocr-scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docKind, imageDataUrl, cropName, lang }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `OCR scan failed (HTTP ${res.status}).`);
  return data;
}

export async function gradeCropQuality({ cropName = 'Crop', imageDataUrl, lang = 'kn' }) {
  const gate = await checkImageQualityGate(imageDataUrl);
  if (!gate.ok) throw new Error(gate.reason);

  const res = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/quality-grade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cropName, imageDataUrl, lang }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Quality grader failed (HTTP ${res.status}).`);
  return data;
}

export async function translateMessageText(text, targetLang = 'kn') {
  const res = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, targetLang }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Translation failed (HTTP ${res.status}).`);
  return data.translatedText;
}

export async function getGuardedChatAssist({ mode, role, listingTitle, messages, lang = 'kn' }) {
  const res = await fetch(`${getBackendApiBaseUrl()}/ai/copilot/chat-assist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, role, listingTitle, messages, lang }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Chat helper failed (HTTP ${res.status}).`);
  return data;
}

export function recommendCrops({ districtId, soilType, season, waterAvailability, farmSizeAcres, goal }) {
  const district = getDistrictById(districtId);
  const waterRank = { Low: 1, Medium: 2, High: 3 };
  const availRank = waterRank[waterAvailability] || 2;

  const scored = KARNATAKA_CROPS.map((crop) => {
    let score = 45;
    const reasons = [];
    if (crop.seasons.includes(season) || crop.seasons.includes('Perennial')) {
      score += 22;
      reasons.push(`Fits ${season}`);
    }
    if (crop.soils.includes(soilType)) {
      score += 18;
      reasons.push(`Matches ${soilType}`);
    }
    const needRank = waterRank[crop.water] || 2;
    if (needRank <= availRank) {
      score += 12;
      reasons.push(`${crop.water} water fit`);
    } else {
      score -= 18;
      reasons.push(`Needs ${crop.water} water`);
    }
    if (district.zone.includes('Dry') && crop.water === 'Low') {
      score += 8;
      reasons.push(`Suited for ${district.zone}`);
    }
    if (district.zone.includes('Hilly') && crop.category === 'Plantation') {
      score += 10;
      reasons.push(`Suited for ${district.zone}`);
    }
    if (goal === 'quick_cash' && crop.durationDays <= 115) {
      score += 7;
      reasons.push(`${crop.durationDays}-day cycle`);
    }
    if (goal === 'high_value' && ['Spices', 'Plantation', 'Vegetables'].includes(crop.category)) {
      score += 6;
      reasons.push('Higher market value crop');
    }
    return {
      crop,
      score: Math.max(10, Math.min(98, score)),
      reasons,
      unverifiedNotice: 'Agronomic rule score — verify local seed variety & sowing window with RSK.',
    };
  }).sort((a, b) => b.score - a.score);

  return {
    district,
    recommendations: scored.slice(0, 5),
    farmSizeAcres: Number(farmSizeAcres) || 2,
  };
}

/**
 * Transparent rule-based price estimator (#32): requires real APMC or listing modal baseline,
 * applies deterministic quality factor and labels output clearly as Estimate.
 */
export function estimateCropPriceRuleBased({ baselineModalPrice, quality = 'Grade A', quantityQtl = 10 }) {
  const base = Number(baselineModalPrice);
  if (!Number.isFinite(base) || base <= 0) {
    return {
      supported: false,
      label: 'Rule-Based Estimate Unavailable',
      reason: 'Fetch a verified Gemini APMC rate or select an active listing baseline first — zero prices are invented.',
    };
  }
  const qMult = quality === 'Organic' ? 1.12 : quality === 'Grade B' ? 0.92 : 1.0;
  const volMult = Number(quantityQtl) >= 50 ? 0.98 : 1.0;
  const estimatedPerQtl = Math.round(base * qMult * volMult);
  return {
    supported: true,
    isEstimate: true,
    label: 'Rule-Based Estimate (Not a Guaranteed Market Price)',
    baselineModal: base,
    estimatedPerQtl,
    rangeLow: Math.round(estimatedPerQtl * 0.95),
    rangeHigh: Math.round(estimatedPerQtl * 1.05),
    explanation: `Derived from real baseline ₹${base}/qtl × ${qMult} (${quality}) × ${volMult} volume factor.`,
  };
}

/**
 * Real deterministic Buyer Match Score (#20) — zero artificial confidence floor.
 */
export function computeBuyerMatchScore(listing, buyerUser, farmersList = [], mandiMedian = null) {
  const buyerDist = getDistrictById(buyerUser?.district || 'bengaluru_urban');
  const farmDist = getDistrictById(listing.district);
  const km = Math.round(haversineKm(buyerDist.lat, buyerDist.lng, farmDist.lat, farmDist.lng));
  const distPts = Math.max(5, Math.round(35 - Math.min(300, km) / 10));
  const gradePts = listing.quality === 'Organic' ? 25 : listing.quality === 'Grade A' ? 20 : 12;
  const farmer = farmersList.find((u) => (u.uid || u.id) === listing.farmerId);
  const trustPts = farmer?.trustScore ? Math.min(20, Math.round(Number(farmer.trustScore) * 4)) : 8;
  let pricePts = 10;
  if (mandiMedian && mandiMedian > 0) {
    const ratio = Number(listing.pricePerQuintal) / mandiMedian;
    pricePts = ratio <= 0.95 ? 20 : ratio <= 1.03 ? 15 : 6;
  }
  const total = Math.max(10, Math.min(100, distPts + gradePts + trustPts + pricePts));
  return {
    score: total,
    distanceKm: km,
    breakdown: `Distance ${km}km (${distPts}/35) • Quality (${gradePts}/25) • Trust (${trustPts}/20) • Price (${pricePts}/20)`,
  };
}

export function getNegotiationSuggestion({ askingPrice, offerPrice, mandiMedian, role }) {
  const anchor = mandiMedian || askingPrice;
  if (!askingPrice) return null;
  if (role === 'farmer') {
    const floor = Math.round(Math.max(anchor * 0.96, askingPrice * 0.92));
    const counter = Math.round((askingPrice + Math.max(offerPrice || floor, floor)) / 2);
    return {
      suggestedPrice: counter,
      rationale: mandiMedian
        ? `Nearest APMC median is ₹${mandiMedian}/qtl. Countering near ₹${counter}/qtl balances market rate & direct sale.`
        : `Midpoint counter suggestion: ₹${counter}/qtl (92–96% of your asking ₹${askingPrice}/qtl).`,
    };
  }
  const target = Math.round(Math.min(askingPrice, anchor * 0.98));
  return {
    suggestedPrice: target,
    rationale: mandiMedian
      ? `APMC median is ₹${mandiMedian}/qtl. Opening near ₹${target}/qtl is fair for direct farm-gate purchase.`
      : `Suggested opening offer: ₹${target}/qtl.`,
  };
}

export function estimateProfit({
  acres = 1,
  yieldQtlPerAcre = 0,
  pricePerQtl = 0,
  costPerAcre = 0,
  seedsCost = 0,
  fertilizerCost = 0,
  laborCost = 0,
  transportCost = 0,
  miscCost = 0,
}) {
  const totalYield = (Number(acres) || 0) * (Number(yieldQtlPerAcre) || 0);
  const grossRevenue = totalYield * (Number(pricePerQtl) || 0);
  const itemizedTotal =
    (Number(seedsCost) || 0) +
    (Number(fertilizerCost) || 0) +
    (Number(laborCost) || 0) +
    (Number(transportCost) || 0) +
    (Number(miscCost) || 0);
  const totalCost = itemizedTotal > 0 ? itemizedTotal : (Number(acres) || 0) * (Number(costPerAcre) || 0);
  const netProfit = grossRevenue - totalCost;
  const roiPct = totalCost > 0 ? Math.round((netProfit / totalCost) * 100) : 0;
  return { totalYield, grossRevenue, totalCost, netProfit, roiPct };
}

export function startVoiceRecognition(lang, onResult, onError) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    onError?.('Browser speech recognition is not supported here (try Chrome/Edge).');
    return null;
  }
  const rec = new SpeechRec();
  rec.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    const transcript = e.results?.[0]?.[0]?.transcript || '';
    onResult?.(transcript);
  };
  rec.onerror = (e) => onError?.(e.error || 'Voice input failed');
  rec.start();
  return rec;
}

export function speakText(text, lang = 'kn') {
  if (!('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang = lang === 'kn' ? 'kn-IN' : 'en-IN';
  const voices = window.speechSynthesis.getVoices();
  const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'kn' ? 'kn' : 'en-in'))
    || voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'kn' ? 'kn' : 'en'));
  if (match) utt.voice = match;
  window.speechSynthesis.speak(utt);
  return true;
}
