import { KARNATAKA_CROPS } from '../data/karnataka.js';
import {
  fetchGeminiMandiPrices,
  getCachedGeminiMandi,
  compareListingWithGeminiMandi,
  resolveTargetMandiForDistrict,
} from './mandi.js';

export function computeMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function summarizeMandiPrices(records = []) {
  if (!records.length) {
    return { count: 0, min: null, max: null, median: null, modalMedian: null };
  }
  const mins = records.map((r) => Number(r.minPrice)).filter((n) => Number.isFinite(n) && n > 0);
  const maxs = records.map((r) => Number(r.maxPrice)).filter((n) => Number.isFinite(n) && n > 0);
  const modals = records.map((r) => Number(r.modalPrice)).filter((n) => Number.isFinite(n) && n > 0);
  return {
    count: records.length,
    min: mins.length ? Math.min(...mins) : null,
    max: maxs.length ? Math.max(...maxs) : null,
    median: computeMedian(modals),
    modalMedian: computeMedian(modals),
  };
}

export function findNearestReportingMandi(_records, userDistrictId, customCoords = null) {
  return resolveTargetMandiForDistrict(userDistrictId, '', customCoords);
}

/**
 * Computes a 7-day price forecast ONLY when >= 5 distinct historical arrival dates exist.
 * Never fabricates predictions on insufficient data.
 */
export function computeSevenDayForecast(records = []) {
  const byDate = new Map();
  for (const r of records) {
    const rawDate = r.reportedDate || r.arrivalDateRaw || '';
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) continue;
    const dayKey = dt.toISOString().slice(0, 10);
    if (!byDate.has(dayKey)) byDate.set(dayKey, []);
    byDate.get(dayKey).push(Number(r.modalPrice));
  }

  const series = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, prices], idx) => ({
      idx,
      date,
      medianPrice: computeMedian(prices),
      samples: prices.length,
    }));

  if (series.length < 5) {
    return {
      supported: false,
      availableDays: series.length,
      requiredDays: 5,
      history: series,
      forecast: [],
      reason: `Insufficient multi-day price history (${series.length}/5 distinct dates available). Fetch Gemini live mandi prices across multiple days to unlock a statistically validated 7-day trend.`,
    };
  }

  const n = series.length;
  const sumX = series.reduce((s, p) => s + p.idx, 0);
  const sumY = series.reduce((s, p) => s + p.medianPrice, 0);
  const sumXY = series.reduce((s, p) => s + p.idx * p.medianPrice, 0);
  const sumXX = series.reduce((s, p) => s + p.idx * p.idx, 0);
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const residuals = series.map((p) => p.medianPrice - (intercept + slope * p.idx));
  const variance = residuals.reduce((s, r) => s + r * r, 0) / Math.max(1, n - 2);
  const stdErr = Math.round(Math.sqrt(variance));

  const lastDate = new Date(series[series.length - 1].date);
  const forecast = [];
  for (let d = 1; d <= 7; d++) {
    const dt = new Date(lastDate);
    dt.setDate(dt.getDate() + d);
    const predicted = Math.max(100, Math.round(intercept + slope * (n - 1 + d)));
    const band = Math.round(stdErr * (1 + d * 0.12));
    forecast.push({
      date: dt.toISOString().slice(0, 10),
      predicted,
      low: Math.max(50, predicted - band),
      high: predicted + band,
    });
  }

  return {
    supported: true,
    availableDays: series.length,
    slopePerDay: Math.round(slope),
    trend: slope > 15 ? 'rising' : slope < -15 ? 'falling' : 'stable',
    history: series,
    forecast,
  };
}

export async function fetchMandiPricesViaBackend(opts = {}) {
  return fetchGeminiMandiPrices(opts);
}

export function getCachedMandiSnapshot() {
  return getCachedGeminiMandi();
}

export function compareListingWithMandi(listing, mandiRecords) {
  return compareListingWithGeminiMandi(listing, mandiRecords);
}

export { KARNATAKA_CROPS };
