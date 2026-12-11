import { Router } from 'express';
import { prisma } from '../../config/prisma';

export const weatherRouter = Router();

const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  mandya: { lat: 12.521, lng: 76.895 },
  bengaluru_urban: { lat: 12.971, lng: 77.594 },
  mysuru: { lat: 12.295, lng: 76.639 },
  hassan: { lat: 13.007, lng: 76.096 },
  kalaburagi: { lat: 17.329, lng: 76.834 },
  belagavi: { lat: 15.849, lng: 74.497 },
  davanagere: { lat: 14.464, lng: 75.921 },
  kolar: { lat: 13.136, lng: 78.129 },
  raichur: { lat: 16.212, lng: 77.343 },
  shivamogga: { lat: 13.929, lng: 75.568 },
  tumakuru: { lat: 13.337, lng: 77.117 },
  dharwad: { lat: 15.458, lng: 75.007 },
};

weatherRouter.get('/', async (req, res) => {
  const district = (typeof req.query.district === 'string' ? req.query.district : 'mandya').toLowerCase();
  const coords = DISTRICT_COORDS[district] || DISTRICT_COORDS.mandya;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,relative_humidity_2m,rain,wind_speed_10m`;
    const r = await fetch(url);
    if (r.ok) {
      const data = (await r.json()) as {
        current?: { temperature_2m?: number; relative_humidity_2m?: number; rain?: number; wind_speed_10m?: number };
      };
      if (data.current) {
        const rec = await prisma.weatherRecord.create({
          data: {
            district,
            tempC: data.current.temperature_2m ?? 26,
            humidityPct: Math.round(data.current.relative_humidity_2m ?? 60),
            rainMm: data.current.rain ?? 0,
            windKmh: data.current.wind_speed_10m ?? 10,
            summary: (data.current.rain ?? 0) > 1 ? 'Rain / Showers' : 'Clear / Partly Cloudy',
            source: 'open-meteo.com',
          },
        });
        return res.json({ weather: rec, live: true });
      }
    }
  } catch {
    // Fallback to latest persisted record in DB
  }

  const latest = await prisma.weatherRecord.findFirst({ where: { district }, orderBy: { fetchedAt: 'desc' } });
  return res.json({
    weather: latest || null,
    live: false,
    message: latest ? 'Showing cached weather record.' : 'Live weather service unreachable.',
  });
});
