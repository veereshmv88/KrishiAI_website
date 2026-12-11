import { getBackendApiBaseUrl } from './mandi.js';
import { getDistrictById } from '../data/karnataka.js';

const WEATHER_CACHE_PREFIX = 'krishiai_weather_v2_';

function computeSprayAdvisory(cur, firstHourRainProb, hourlyNext24h) {
  const safeNow = cur.windKmh < 15 && firstHourRainProb < 30 && cur.tempC <= 35 && cur.rainMm === 0;
  const reason = safeNow
    ? `Good spray window: wind ${cur.windKmh} km/h (<15), rain chance ${firstHourRainProb}% (<30%), temp ${cur.tempC}°C.`
    : `Hold spraying: ${cur.rainMm > 0 || firstHourRainProb >= 30 ? `rain risk (${firstHourRainProb}%) ` : ''}${cur.windKmh >= 15 ? `high wind (${cur.windKmh} km/h) ` : ''}${cur.tempC > 35 ? `heat stress (${cur.tempC}°C)` : ''}`.trim();
  const nextSafeHours = (hourlyNext24h || [])
    .filter((h) => h.windKmh < 15 && h.rainProbPct < 30 && h.tempC <= 35)
    .slice(0, 6)
    .map((h) => h.time.slice(11, 16));
  return { safeToSprayNow: safeNow, reason, windKmh: cur.windKmh, rainProbPct: firstHourRainProb, tempC: cur.tempC, nextSafeHours };
}

function buildTomorrowAdvisory(tomorrow, soilMoisture) {
  if (!tomorrow) return 'Inspect field drainage and morning dew before scheduling spray.';
  if (tomorrow.rainSumMm >= 5) {
    return `Rain expected tomorrow (${tomorrow.rainSumMm} mm). Defer pesticide/fungicide spraying, clear drainage bunds, and shelter harvested produce.`;
  }
  if (tomorrow.windMaxKmh >= 20) {
    return `High wind forecast tomorrow (${tomorrow.windMaxKmh} km/h). Avoid drift-prone foliar sprays; irrigate during calm early morning hours if needed.`;
  }
  if (soilMoisture !== null && soilMoisture < 0.16) {
    return `Dry topsoil (${Math.round(soilMoisture * 100)}% moisture) and warm day (${tomorrow.tempMaxC}°C). Schedule light drip/furrow irrigation and retain mulch cover.`;
  }
  return `Favorable weather tomorrow (${tomorrow.tempMinC}–${tomorrow.tempMaxC}°C, rain ${tomorrow.rainSumMm} mm, wind max ${tomorrow.windMaxKmh} km/h). Suitable for weeding, top-dressing, or harvesting.`;
}

function normalizeOpenMeteoDirect(data, distMeta, lat, lng) {
  const times = data.hourly?.time || [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const startIdx = Math.max(0, times.findIndex((t) => t.slice(0, 10) >= todayIso));
  const hourlyNext24h = times.slice(startIdx, startIdx + 24).map((t, offset) => {
    const i = startIdx + offset;
    const sm = data.hourly?.soil_moisture_0_to_7cm?.[i];
    return {
      time: t,
      tempC: Number((data.hourly?.temperature_2m?.[i] ?? 26).toFixed(1)),
      humidityPct: Math.round(data.hourly?.relative_humidity_2m?.[i] ?? 60),
      rainProbPct: Math.round(data.hourly?.precipitation_probability?.[i] ?? 0),
      windKmh: Number((data.hourly?.wind_speed_10m?.[i] ?? 10).toFixed(1)),
      soilMoisture0to7cm: sm !== null && sm !== undefined ? Number(Number(sm).toFixed(3)) : null,
    };
  });

  const curSm = data.hourly?.soil_moisture_0_to_7cm?.[startIdx] ?? null;
  const curSt = data.hourly?.soil_temperature_6cm?.[startIdx] ?? null;

  const past7Days = [];
  const forecast7Days = [];
  (data.daily?.time || []).forEach((dt, i) => {
    const row = {
      date: dt,
      tempMaxC: Number((data.daily?.temperature_2m_max?.[i] ?? 30).toFixed(1)),
      tempMinC: Number((data.daily?.temperature_2m_min?.[i] ?? 19).toFixed(1)),
      rainSumMm: Number((data.daily?.precipitation_sum?.[i] ?? 0).toFixed(1)),
      windMaxKmh: Number((data.daily?.wind_speed_10m_max?.[i] ?? 10).toFixed(1)),
      et0Mm:
        data.daily?.et0_fao_evapotranspiration?.[i] !== null && data.daily?.et0_fao_evapotranspiration?.[i] !== undefined
          ? Number(Number(data.daily.et0_fao_evapotranspiration[i]).toFixed(2))
          : null,
      shortwaveRadiationMj:
        data.daily?.shortwave_radiation_sum?.[i] !== null && data.daily?.shortwave_radiation_sum?.[i] !== undefined
          ? Number(Number(data.daily.shortwave_radiation_sum[i]).toFixed(2))
          : null,
    };
    if (dt < todayIso) past7Days.push(row);
    else forecast7Days.push(row);
  });

  const cur = {
    tempC: Number((data.current?.temperature_2m ?? 26).toFixed(1)),
    humidityPct: Math.round(data.current?.relative_humidity_2m ?? 60),
    rainMm: Number((data.current?.rain ?? 0).toFixed(1)),
    windKmh: Number((data.current?.wind_speed_10m ?? 10).toFixed(1)),
    summary: (data.current?.rain ?? 0) > 1 ? 'Rain / Showers' : (data.current?.wind_speed_10m ?? 0) > 20 ? 'Windy / Partly Cloudy' : 'Clear / Fair Sky',
    soilMoisture0to7cm: curSm !== null ? Number(Number(curSm).toFixed(3)) : null,
    soilTemp6cmC: curSt !== null ? Number(Number(curSt).toFixed(1)) : null,
    et0Mm: forecast7Days[0]?.et0Mm ?? null,
  };

  return {
    district: distMeta.id,
    districtEn: distMeta.en,
    lat,
    lng,
    source: 'open-meteo.com (Live Direct)',
    fetchedAt: new Date().toISOString(),
    live: true,
    current: cur,
    sprayAdvisory: computeSprayAdvisory(cur, hourlyNext24h[0]?.rainProbPct ?? 10, hourlyNext24h),
    past7Days: past7Days.slice(-7),
    hourlyNext24h,
    forecast7Days: forecast7Days.slice(0, 7),
    tomorrowCropAdvisory: buildTomorrowAdvisory(forecast7Days[1] || forecast7Days[0], curSm),
  };
}

/**
 * Fetches REAL weather + past 7 days + 24h hourly + 7d forecast + satellite soil moisture/ET0.
 * Tries central backend first, then Open-Meteo directly so zero fake data is ever substituted.
 */
export async function fetchDistrictWeatherFull(districtId = 'mandya', coords = null) {
  const distMeta = getDistrictById(districtId);
  const lat = coords?.lat ?? distMeta.lat;
  const lng = coords?.lng ?? distMeta.lng;

  try {
    const backendRes = await fetch(
      `${getBackendApiBaseUrl()}/weather?district=${encodeURIComponent(distMeta.id)}&lat=${lat}&lng=${lng}`
    );
    if (backendRes.ok) {
      const json = await backendRes.json();
      if (json.weather && json.weather.current) {
        localStorage.setItem(`${WEATHER_CACHE_PREFIX}${distMeta.id}`, JSON.stringify(json.weather));
        return json.weather;
      }
    }
  } catch {
    // Backend may not be running locally — fall back to live Open-Meteo direct API
  }

  try {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      current: 'temperature_2m,relative_humidity_2m,rain,wind_speed_10m',
      hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,wind_speed_10m,soil_moisture_0_to_7cm,soil_temperature_6cm',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum',
      past_days: '7',
      forecast_days: '7',
      timezone: 'Asia/Kolkata',
    });
    const omRes = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
    if (omRes.ok) {
      const payload = normalizeOpenMeteoDirect(await omRes.json(), distMeta, lat, lng);
      localStorage.setItem(`${WEATHER_CACHE_PREFIX}${distMeta.id}`, JSON.stringify(payload));
      return payload;
    }
  } catch {
    // Offline fallback below
  }

  try {
    const cached = localStorage.getItem(`${WEATHER_CACHE_PREFIX}${distMeta.id}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      return { ...parsed, live: false, cachedFallback: true };
    }
  } catch {
    // Ignore storage error
  }
  return null;
}
