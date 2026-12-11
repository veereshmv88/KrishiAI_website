import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { KARNATAKA_DISTRICTS_META, resolveDistrictMeta } from '../market-prices/market.routes';

export const weatherRouter = Router();

export interface SprayAdvisoryWindow {
  safeToSprayNow: boolean;
  reason: string;
  windKmh: number;
  rainProbPct: number;
  tempC: number;
  nextSafeHours: string[];
}

export interface FullDistrictWeatherPayload {
  district: string;
  districtEn: string;
  lat: number;
  lng: number;
  source: string;
  fetchedAt: string;
  live: boolean;
  current: {
    tempC: number;
    humidityPct: number;
    rainMm: number;
    windKmh: number;
    summary: string;
    soilMoisture0to7cm: number | null;
    soilTemp6cmC: number | null;
    et0Mm: number | null;
  };
  sprayAdvisory: SprayAdvisoryWindow;
  past7Days: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainSumMm: number;
    windMaxKmh: number;
  }>;
  hourlyNext24h: Array<{
    time: string;
    tempC: number;
    humidityPct: number;
    rainProbPct: number;
    windKmh: number;
    soilMoisture0to7cm: number | null;
  }>;
  forecast7Days: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainSumMm: number;
    windMaxKmh: number;
    et0Mm: number | null;
    shortwaveRadiationMj: number | null;
  }>;
  tomorrowCropAdvisory: string;
}

function buildTomorrowAdvisory(
  tomorrow: FullDistrictWeatherPayload['forecast7Days'][number] | undefined,
  soilMoisture: number | null
): string {
  if (!tomorrow) return 'Check field drainage and morning dew before any foliar spray.';
  if (tomorrow.rainSumMm >= 5) {
    return `Rain expected tomorrow (${tomorrow.rainSumMm} mm). Postpone pesticide/fungicide spraying and open field drainage channels; avoid harvesting grain in open threshing yards.`;
  }
  if (tomorrow.windMaxKmh >= 20) {
    return `Strong winds tomorrow (${tomorrow.windMaxKmh} km/h). Avoid aerial/boom spraying due to drift; schedule early morning irrigation if topsoil moisture is low.`;
  }
  if (soilMoisture !== null && soilMoisture < 0.16) {
    return `Dry topsoil moisture (${(soilMoisture * 100).toFixed(0)}%) with clear weather tomorrow (${tomorrow.tempMaxC}°C max). Prioritize critical-stage irrigation and mulching.`;
  }
  return `Favorable weather tomorrow (${tomorrow.tempMinC}–${tomorrow.tempMaxC}°C, rain ${tomorrow.rainSumMm} mm, max wind ${tomorrow.windMaxKmh} km/h). Ideal window for weeding, fertilizer top-dressing, or morning harvesting.`;
}

weatherRouter.get('/', async (req, res) => {
  const rawDist = typeof req.query.district === 'string' ? req.query.district : 'mandya';
  const meta = resolveDistrictMeta(rawDist) || KARNATAKA_DISTRICTS_META.find((d) => d.id === 'mandya')!;
  const lat = Number(req.query.lat) || meta.lat;
  const lng = Number(req.query.lng) || meta.lng;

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

    const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
    const r = await fetch(url);
    if (r.ok) {
      const data = (await r.json()) as {
        current?: {
          time?: string;
          temperature_2m?: number;
          relative_humidity_2m?: number;
          rain?: number;
          wind_speed_10m?: number;
        };
        hourly?: {
          time?: string[];
          temperature_2m?: number[];
          relative_humidity_2m?: number[];
          precipitation_probability?: number[];
          wind_speed_10m?: number[];
          soil_moisture_0_to_7cm?: Array<number | null>;
          soil_temperature_6cm?: Array<number | null>;
        };
        daily?: {
          time?: string[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_sum?: number[];
          wind_speed_10m_max?: number[];
          et0_fao_evapotranspiration?: Array<number | null>;
          shortwave_radiation_sum?: Array<number | null>;
        };
      };

      const times = data.hourly?.time || [];
      const todayIso = new Date().toISOString().slice(0, 10);
      const startHourIdx = Math.max(0, times.findIndex((t) => t.slice(0, 10) >= todayIso));
      const hourlySlice = times.slice(startHourIdx, startHourIdx + 24);

      const hourlyNext24h = hourlySlice.map((timeStr, offset) => {
        const i = startHourIdx + offset;
        return {
          time: timeStr,
          tempC: Number((data.hourly?.temperature_2m?.[i] ?? 26).toFixed(1)),
          humidityPct: Math.round(data.hourly?.relative_humidity_2m?.[i] ?? 60),
          rainProbPct: Math.round(data.hourly?.precipitation_probability?.[i] ?? 0),
          windKmh: Number((data.hourly?.wind_speed_10m?.[i] ?? 8).toFixed(1)),
          soilMoisture0to7cm:
            data.hourly?.soil_moisture_0_to_7cm?.[i] !== null && data.hourly?.soil_moisture_0_to_7cm?.[i] !== undefined
              ? Number(Number(data.hourly.soil_moisture_0_to_7cm[i]).toFixed(3))
              : null,
        };
      });

      const currentSoilMoisture = data.hourly?.soil_moisture_0_to_7cm?.[startHourIdx] ?? null;
      const currentSoilTemp = data.hourly?.soil_temperature_6cm?.[startHourIdx] ?? null;

      const dTimes = data.daily?.time || [];
      const past7Days: FullDistrictWeatherPayload['past7Days'] = [];
      const forecast7Days: FullDistrictWeatherPayload['forecast7Days'] = [];

      dTimes.forEach((dt, i) => {
        const entry = {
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
        if (dt < todayIso) past7Days.push(entry);
        else forecast7Days.push(entry);
      });

      const curTemp = Number((data.current?.temperature_2m ?? 26).toFixed(1));
      const curHum = Math.round(data.current?.relative_humidity_2m ?? 60);
      const curRain = Number((data.current?.rain ?? 0).toFixed(1));
      const curWind = Number((data.current?.wind_speed_10m ?? 10).toFixed(1));
      const firstRainProb = hourlyNext24h[0]?.rainProbPct ?? (curRain > 0 ? 75 : 10);

      const safeNow = curWind < 15 && firstRainProb < 30 && curTemp <= 35 && curRain === 0;
      const reason = safeNow
        ? `Good spray window: wind ${curWind} km/h (<15), rain chance ${firstRainProb}% (<30%), temp ${curTemp}°C.`
        : `Hold spraying: ${curRain > 0 || firstRainProb >= 30 ? `rain risk (${firstRainProb}%)` : ''}${curWind >= 15 ? ` high wind (${curWind} km/h)` : ''}${curTemp > 35 ? ` heat stress (${curTemp}°C)` : ''}.`;

      const nextSafeHours = hourlyNext24h
        .filter((h) => h.windKmh < 15 && h.rainProbPct < 30 && h.tempC <= 35)
        .slice(0, 6)
        .map((h) => h.time.slice(11, 16));

      const payload: FullDistrictWeatherPayload = {
        district: meta.id,
        districtEn: meta.en,
        lat,
        lng,
        source: 'open-meteo.com (Live Satellite & IMD Grid)',
        fetchedAt: new Date().toISOString(),
        live: true,
        current: {
          tempC: curTemp,
          humidityPct: curHum,
          rainMm: curRain,
          windKmh: curWind,
          summary: curRain > 1 ? 'Rain / Showers' : curWind > 20 ? 'Windy / Partly Cloudy' : 'Clear / Fair Sky',
          soilMoisture0to7cm: currentSoilMoisture !== null ? Number(Number(currentSoilMoisture).toFixed(3)) : null,
          soilTemp6cmC: currentSoilTemp !== null ? Number(Number(currentSoilTemp).toFixed(1)) : null,
          et0Mm: forecast7Days[0]?.et0Mm ?? null,
        },
        sprayAdvisory: {
          safeToSprayNow: safeNow,
          reason,
          windKmh: curWind,
          rainProbPct: firstRainProb,
          tempC: curTemp,
          nextSafeHours,
        },
        past7Days: past7Days.slice(-7),
        hourlyNext24h,
        forecast7Days: forecast7Days.slice(0, 7),
        tomorrowCropAdvisory: buildTomorrowAdvisory(forecast7Days[1] || forecast7Days[0], currentSoilMoisture),
      };

      // Best-effort snapshot persistence; never fail endpoint if offline Postgres
      prisma.weatherRecord
        .create({
          data: {
            district: meta.id,
            tempC: curTemp,
            humidityPct: curHum,
            rainMm: curRain,
            windKmh: curWind,
            summary: payload.current.summary,
            source: 'open-meteo.com',
          },
        })
        .catch(() => undefined);

      return res.json({ weather: payload, live: true });
    }
  } catch {
    // Fall through to cached DB lookup if Postgres is available
  }

  try {
    const latest = await prisma.weatherRecord.findFirst({ where: { district: meta.id }, orderBy: { fetchedAt: 'desc' } });
    return res.json({
      weather: latest || null,
      live: false,
      message: latest ? 'Showing latest cached DB snapshot.' : 'Live Open-Meteo weather temporarily unreachable.',
    });
  } catch {
    return res.status(502).json({
      weather: null,
      live: false,
      message: 'Live Open-Meteo weather unreachable.',
    });
  }
});
