import { loadConfig } from '../config.js';
import { KARNATAKA_CROPS, getDistrictById } from '../data/karnataka.js';

export function isGeminiConfigured() {
  return Boolean((loadConfig().geminiApiKey || '').trim());
}

export async function askGemini(prompt, { systemInstruction = '', imageDataUrl = null } = {}) {
  const cfg = loadConfig();
  const apiKey = (cfg.geminiApiKey || '').trim();
  const model = cfg.geminiModel || 'gemini-2.5-flash';

  if (!apiKey) {
    return {
      configured: false,
      source: 'unconfigured',
      verified: false,
      text: 'Gemini API ಕೀ ಅಳವಡಿಸಲಾಗಿಲ್ಲ. ನೈಜ AI ಸಹಾಯಕ್ಕಾಗಿ ದಯವಿಟ್ಟು "API ಮತ್ತು Firebase ಸೆಟಪ್" ನಲ್ಲಿ ನಿಮ್ಮ Gemini API ಕೀ ಸೇರಿಸಿ. / Gemini API key is not configured. Please add your Gemini API key in Setup to enable real AI responses.',
    };
  }

  const parts = [{ text: prompt }];
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const [header, b64] = imageDataUrl.split(',');
    const mimeType = header.match(/data:(.*?);/)?.[1] || 'image/jpeg';
    parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }

  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.35, maxOutputTokens: 900 },
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 160)}`);
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || 'No response generated.';
  return { configured: true, source: 'gemini', verified: false, text };
}

/**
 * Uses real Gemini Vision AI when configured.
 * Never fabricates fake disease diagnoses or fake confidence scores offline.
 */
export async function analyzeLeafImage({ imageDataUrl, cropName = 'Crop', notes = '', lang = 'kn' }) {
  const cfg = loadConfig();
  if (!cfg.geminiApiKey?.trim()) {
    return {
      configured: false,
      isConfirmedDiagnosis: false,
      uncertain: true,
      possibleCondition: lang === 'kn'
        ? 'Gemini AI ಕೀ ಅಗತ್ಯವಿದೆ — ನೈಜ ಚಿತ್ರ ವಿಶ್ಲೇಷಣೆಗೆ API ಕೀ ಸೇರಿಸಿ'
        : 'Gemini API Key Required for Real Leaf Image Analysis',
      confidencePct: null,
      symptoms: notes ? [notes] : [],
      explanation: lang === 'kn'
        ? 'ನಕಲಿ ರೋಗ ಫಲಿತಾಂಶಗಳನ್ನು ತೋರಿಸಲಾಗುವುದಿಲ್ಲ. ನೈಜ AI ಎಲೆ ತಪಾಸಣೆಗಾಗಿ ದಯವಿಟ್ಟು ಸೆಟಪ್‌ನಲ್ಲಿ Gemini API ಕೀ ಸೇರಿಸಿ, ಅಥವಾ ಈ ಫೋಟೋ ಮತ್ತು ಟಿಪ್ಪಣಿಯೊಂದಿಗೆ ಹತ್ತಿರದ RSK / KVK ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.'
        : 'KrishiAI does not fabricate fake offline disease diagnoses. Add your Gemini API key in Setup for real multimodal screening, or download your symptom observation sheet for your local RSK/KVK officer.',
      prevention: [
        lang === 'kn' ? 'ಸಮೀಪದ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK) ಅಥವಾ KVK ಕೃಷಿ ವಿಜ್ಞಾನಿಗಳಿಂದ ನೇರ ಪರಿಶೀಲನೆ ಮಾಡಿಸಿ' : 'Consult your nearest Raitha Samparka Kendra (RSK) or KVK specialist',
      ],
      source: 'Unconfigured (Real AI Key Required)',
      disclaimer: lang === 'kn'
        ? 'ಎಚ್ಚರಿಕೆ: ಯಾವುದೇ AI ತಪಾಸಣೆ ಅಂತಿಮ ರೋಗ ನಿರ್ಣಯವಲ್ಲ.'
        : 'Notice: Preliminary screening is never a confirmed diagnosis.',
    };
  }

  const sys = `You are a responsible agricultural plant pathology assistant for Karnataka farmers.
Never present uncertain visual guesses as confirmed medical/agricultural diagnoses.
Respond ONLY in valid JSON with keys:
possibleCondition (string), confidencePct (number 0-100), uncertain (boolean),
symptoms (array of strings), explanation (string), prevention (array of strings), disclaimer (string).
Language: ${lang === 'kn' ? 'Kannada (with English crop/scientific terms where helpful)' : 'English'}.`;

  const prompt = `Inspect this leaf image for crop "${cropName}". Farmer notes: "${notes || 'None'}". If unclear or not a leaf, set uncertain=true and confidencePct<=40.`;
  const res = await askGemini(prompt, { systemInstruction: sys, imageDataUrl });
  const jsonMatch = res.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Gemini returned non-JSON analysis output.');
  }
  const parsed = JSON.parse(jsonMatch[0]);
  return {
    ...parsed,
    configured: true,
    source: 'Gemini Vision AI (Preliminary — Not Confirmed Diagnosis)',
    isConfirmedDiagnosis: false,
  };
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

export function estimateProfit({ acres, yieldQtlPerAcre, pricePerQtl, costPerAcre }) {
  const totalYield = (Number(acres) || 0) * (Number(yieldQtlPerAcre) || 0);
  const grossRevenue = totalYield * (Number(pricePerQtl) || 0);
  const totalCost = (Number(acres) || 0) * (Number(costPerAcre) || 0);
  const netProfit = grossRevenue - totalCost;
  const roiPct = totalCost > 0 ? Math.round((netProfit / totalCost) * 100) : 0;
  return { totalYield, grossRevenue, totalCost, netProfit, roiPct };
}

export async function translateMessageText(text, targetLang = 'kn') {
  const cfg = loadConfig();
  if (!cfg.geminiApiKey?.trim()) {
    throw new Error('Gemini API key is required for real message translation. Add it in API & Firebase Setup.');
  }
  const prompt = `Translate this agricultural trade message naturally into ${targetLang === 'kn' ? 'Kannada' : 'English'}. Return only the translated text:\n"${text}"`;
  const res = await askGemini(prompt);
  return res.text.trim();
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
