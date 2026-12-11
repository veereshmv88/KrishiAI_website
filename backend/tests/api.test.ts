import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken } from '../src/middleware/auth';
import { env } from '../src/config/env';
import {
  resolveNearestMandi,
  clearGeminiMandiCache,
} from '../src/modules/market-prices/market.routes';
import { setInMemoryAiFlags } from '../src/modules/ai/copilot.routes';

const app = createApp();

describe('KrishiAI Central Backend — Core Security, Auth & API Contracts', () => {
  it('GET /api/v1/health reports service healthy without exposing secrets', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('krishiai-central-backend');
    expect(JSON.stringify(res.body)).not.toContain(env.geminiApiKey || 'SECRET_GUARD');
  });

  it('GET /api/openapi.json serves Swagger/OpenAPI v3 specification with Gemini Mandi route', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/ai/copilot']).toBeDefined();
    expect(res.body.paths['/market-prices/gemini-search']).toBeDefined();
  });

  it('Argon2id hashes and verifies passwords securely', async () => {
    const hash = await hashPassword('Farmer@12345');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'Farmer@12345')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword')).toBe(false);
  });

  it('JWT access tokens preserve identity and role without tampering', () => {
    const token = signAccessToken({
      id: '00000000-0000-0000-0000-000000000001',
      email: 'farmer@example.com',
      role: 'farmer',
      fullName: 'Basavaraj',
      district: 'mandya',
      taluk: 'Maddur',
    });
    const decoded = verifyAccessToken(token);
    expect(decoded.role).toBe('farmer');
    expect(decoded.district).toBe('mandya');
  });

  it('POST /api/v1/auth/register blocks public admin role self-assignment via Zod', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'attacker@example.com',
      password: 'Password123',
      fullName: 'Attacker',
      phone: '+919999999999',
      role: 'admin',
      district: 'mandya',
      taluk: 'Mandya',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation error');
  });

  it('Protected routes reject unauthenticated access (401)', async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      request(app).get('/api/v1/farms'),
      request(app).post('/api/v1/ai/copilot').send({ prompt: 'hello' }),
      request(app).get('/api/v1/admin/users'),
      request(app).post('/api/v1/purchase-requests').send({}),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('Frontend apps and root JS do not expose GEMINI_API_KEY or call data.gov.in directly', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const dirs = ['js', 'farmer-app', 'buyer-app', 'admin-app'];
    for (const dir of dirs) {
      const base = path.resolve(__dirname, '../../', dir);
      const files = fs.readdirSync(base, { recursive: true }) as string[];
      for (const f of files) {
        if (typeof f !== 'string' || (!f.endsWith('.js') && !f.endsWith('.html'))) continue;
        const content = fs.readFileSync(path.join(base, f), 'utf-8');
        if (env.geminiApiKey) {
          expect(content).not.toContain(env.geminiApiKey);
        }
        expect(content).not.toContain('api.data.gov.in');
        expect(content).not.toContain('importAgmarknetJson');
        expect(content).not.toContain('dataGovApiKey');
      }
    }
  });
});

describe('Gemini-Powered Live Mandi Price Intelligence', () => {
  const originalFetch = globalThis.fetch;
  const originalKey = env.geminiApiKey;

  beforeEach(() => {
    clearGeminiMandiCache();
    env.geminiApiKey = originalKey || 'test-backend-gemini-key';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    env.geminiApiKey = originalKey;
    vi.restoreAllMocks();
  });

  it('Resolves nearest mandi strictly from selected district (Belagavi -> Belagavi APMC, never Davanagere)', () => {
    const belagavi = resolveNearestMandi({ district: 'Belagavi' });
    expect(belagavi.name).toBe('Belagavi APMC');
    expect(belagavi.district).toBe('Belagavi');
    expect(belagavi.resolutionMethod).toBe('selected_district_apmc');

    const dharwad = resolveNearestMandi({ district: 'dharwad' });
    expect(dharwad.name).toBe('Hubballi APMC');

    const manual = resolveNearestMandi({ district: 'Belagavi', mandi: 'Bailhongal APMC' });
    expect(manual.name).toBe('Bailhongal APMC');
    expect(manual.resolutionMethod).toBe('manual_mandi');
  });

  it('Rejects invalid Gemini mandi search payloads via Zod (400)', async () => {
    const res = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: '',
      district: 'Belagavi',
    });
    expect(res.status).toBe(400);
    expect(res.body.verificationStatus).toBe('search_failed');
  });

  it('Calls Gemini with Google Search grounding, preserves chunk URLs, caches hits, and validates prices', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verificationStatus: 'verified',
                    summaryText: 'Belagavi APMC cotton modal price is ₹7150 per quintal.',
                    discrepancyNote: null,
                    reportedDate: '2026-12-01',
                    priceRecords: [
                      {
                        mandi: 'Belagavi APMC',
                        district: 'Belagavi',
                        variety: 'Bunny Hybrid',
                        minPrice: 6800,
                        maxPrice: 7450,
                        modalPrice: 7150,
                        unit: 'quintal',
                        reportedDate: '2026-12-01',
                      },
                    ],
                    sources: [
                      { title: 'Krishi Marata Vahini Karnataka', url: 'https://krishimaratavahini.kar.nic.in/', publishedDate: '2026-12-01' },
                    ],
                  }),
                },
              ],
            },
            groundingMetadata: {
              webSearchQueries: ['Cotton Belagavi APMC mandi price today'],
              groundingChunks: [
                { web: { uri: 'https://agmarknet.gov.in/', title: 'Agmarknet Official Portal' } },
              ],
            },
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: 'Cotton',
      district: 'Belagavi',
      state: 'Karnataka',
      mandi: 'Belagavi APMC',
      language: 'en',
    });

    expect(first.status).toBe(200);
    expect(first.body.verificationStatus).toBe('verified');
    expect(first.body.cacheHit).toBe(false);
    expect(first.body.nearestMandi.name).toBe('Belagavi APMC');
    expect(first.body.summary).toEqual({
      minPrice: 6800,
      maxPrice: 7450,
      modalPrice: 7150,
      averageModalPrice: 7150,
      recordCount: 1,
    });
    expect(first.body.sources.length).toBe(2);
    expect(first.body.sources[0].url).toBe('https://agmarknet.gov.in/');

    // Verify fetch used google_search tool and backend key header
    const [, init] = fetchMock.mock.calls[0];
    const reqBody = JSON.parse(String(init.body));
    expect(reqBody.tools).toEqual([{ google_search: {} }]);
    expect(init.headers['X-goog-api-key']).toBe(env.geminiApiKey);

    // Second identical search serves from cache without calling Gemini again
    const second = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: 'Cotton',
      district: 'Belagavi',
      state: 'Karnataka',
      mandi: 'Belagavi APMC',
      language: 'en',
    });
    expect(second.status).toBe(200);
    expect(second.body.cacheHit).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('Flags cross-source modal spread >= 15% as partially_verified with discrepancyNote', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verificationStatus: 'verified',
                    summaryText: 'Differing quotes reported across varieties.',
                    reportedDate: '2026-12-01',
                    priceRecords: [
                      { mandi: 'Belagavi APMC', district: 'Belagavi', variety: 'Jayadhar', minPrice: 5500, maxPrice: 6100, modalPrice: 5800, reportedDate: '2026-12-01' },
                      { mandi: 'Belagavi APMC', district: 'Belagavi', variety: 'DCH-32', minPrice: 7100, maxPrice: 7900, modalPrice: 7600, reportedDate: '2026-12-01' },
                    ],
                  }),
                },
              ],
            },
            groundingMetadata: {
              groundingChunks: [{ web: { uri: 'https://agmarknet.gov.in/', title: 'Agmarknet' } }],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: 'Cotton',
      district: 'Belagavi',
      state: 'Karnataka',
    });
    expect(res.status).toBe(200);
    expect(res.body.verificationStatus).toBe('partially_verified');
    expect(res.body.discrepancyNote).toContain('vary by');
  });

  it('Returns unavailable without fabricating prices when no verified records exist', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verificationStatus: 'unavailable',
                    summaryText: 'No official quote published today for Belagavi APMC.',
                    priceRecords: [],
                    sources: [],
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: 'Saffron',
      district: 'Belagavi',
      state: 'Karnataka',
    });
    expect(res.status).toBe(200);
    expect(res.body.verificationStatus).toBe('unavailable');
    expect(res.body.priceRecords).toEqual([]);
    expect(res.body.summary.modalPrice).toBeNull();
  });

  it('Handles upstream Gemini 503 cleanly with search_failed (502) and zero fabricated prices', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      text: async () => 'Model overloaded',
    }) as unknown as typeof fetch;

    const res = await request(app).post('/api/v1/market-prices/gemini-search').send({
      commodity: 'Cotton',
      district: 'Belagavi',
      state: 'Karnataka',
    });
    expect(res.status).toBe(502);
    expect(res.body.verificationStatus).toBe('search_failed');
    expect(res.body.priceRecords).toEqual([]);
  });
});

describe('Full KrishiAI SaaS Features — Weather, OCR, Quality Grader, Kill Switches & Swagger', () => {
  const originalFetch = globalThis.fetch;
  const originalKey = env.geminiApiKey;

  beforeEach(() => {
    env.geminiApiKey = originalKey || 'test-backend-gemini-key';
    setInMemoryAiFlags({
      copilotEnabled: true,
      leafScannerEnabled: true,
      ocrScannerEnabled: true,
      qualityGraderEnabled: true,
      mandiGeminiEnabled: true,
      translationEnabled: true,
      voiceAssistantEnabled: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    env.geminiApiKey = originalKey;
    vi.restoreAllMocks();
  });

  it('GET /api/openapi.json documents reverse marketplace, logistics, KYC, auth & AI scanner routes', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    for (const p of [
      '/auth/forgot-password',
      '/auth/agent-callback',
      '/auth/device-login',
      '/demands',
      '/cart',
      '/community',
      '/logistics/transport',
      '/logistics/osm-nearby',
      '/traceability/{id}',
      '/kyc',
      '/ai/copilot/ocr-scan',
      '/ai/copilot/quality-grade',
      '/admin/feature-flags',
    ]) {
      expect(res.body.paths[p]).toBeDefined();
    }
  });

  it('GET /api/v1/ai/copilot/feature-flags returns kill switch configuration & blocks paused modules', async () => {
    const res1 = await request(app).get('/api/v1/ai/copilot/feature-flags');
    expect(res1.status).toBe(200);
    expect(res1.body.flags.ocrScannerEnabled).toBe(true);

    setInMemoryAiFlags({ ocrScannerEnabled: false });
    const blocked = await request(app).post('/api/v1/ai/copilot/ocr-scan').send({
      docKind: 'pesticide_label',
      imageDataUrl: 'data:image/jpeg;base64,AAAA12345678901234567890',
    });
    expect(blocked.status).toBe(503);
    expect(blocked.body.error).toContain('Administrator');
  });

  it('POST /api/v1/ai/copilot/ocr-scan & quality-grade return structured Zod-safe JSON from Gemini', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                docKind: 'pesticide_label',
                productOrSupplier: 'Neem Oil Extract',
                activeIngredient: 'Azadirachtin 1500 ppm',
                dosageText: 'Dosage not found — read the printed label carefully or ask RSK',
                totalAmount: null,
                detectedText: 'NEEM OIL 1500 PPM',
                safetyWarnings: ['Keep out of reach of children'],
                summary: 'Neem biopesticide bottle detected.',
              }),
            }],
          },
        }],
      }),
    }) as unknown as typeof fetch;

    const ocr = await request(app).post('/api/v1/ai/copilot/ocr-scan').send({
      docKind: 'pesticide_label',
      imageDataUrl: 'data:image/jpeg;base64,AAAA12345678901234567890',
      lang: 'en',
    });
    expect(ocr.status).toBe(200);
    expect(ocr.body.productOrSupplier).toBe('Neem Oil Extract');
    expect(ocr.body.dosageText).toContain('Dosage not found');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                gradeEstimate: 'Grade A',
                visualScore: 88,
                defectsObserved: [],
                sortingAdvice: 'Clean uniform bolls visible.',
                summary: 'Visual appearance aligns with Grade A lot.',
              }),
            }],
          },
        }],
      }),
    }) as unknown as typeof fetch;

    const qg = await request(app).post('/api/v1/ai/copilot/quality-grade').send({
      cropName: 'Cotton',
      imageDataUrl: 'data:image/jpeg;base64,AAAA12345678901234567890',
    });
    expect(qg.status).toBe(200);
    expect(qg.body.gradeEstimate).toBe('Grade A');
    expect(qg.body.preliminary).toBe(true);
  });

  it('GET /api/v1/weather returns past 7d, 24h hourly, 7-day forecast, spray advisory & soil moisture', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        const today = new Date();
        const fmt = (offset: number) => {
          const d = new Date(today);
          d.setDate(d.getDate() + offset);
          return d.toISOString().slice(0, 10);
        };
        const dailyDates = [-3, -2, -1, 0, 1, 2, 3].map(fmt);
        return {
          current: { temperature_2m: 28.4, relative_humidity_2m: 58, rain: 0, wind_speed_10m: 9.2 },
          hourly: {
            time: [`${fmt(0)}T06:00`, `${fmt(0)}T09:00`, `${fmt(0)}T12:00`],
            temperature_2m: [22, 26, 29],
            relative_humidity_2m: [72, 60, 52],
            precipitation_probability: [10, 15, 20],
            wind_speed_10m: [6, 8, 10],
            soil_moisture_0_to_7cm: [0.24, 0.23, 0.22],
            soil_temperature_6cm: [21.5, 23.0, 25.4],
          },
          daily: {
            time: dailyDates,
            temperature_2m_max: dailyDates.map(() => 31),
            temperature_2m_min: dailyDates.map(() => 19),
            precipitation_sum: dailyDates.map(() => 0.4),
            wind_speed_10m_max: dailyDates.map(() => 12),
            et0_fao_evapotranspiration: dailyDates.map(() => 4.2),
            shortwave_radiation_sum: dailyDates.map(() => 18.5),
          },
        };
      },
    }) as unknown as typeof fetch;

    const wx = await request(app).get('/api/v1/weather?district=belagavi');
    expect(wx.status).toBe(200);
    expect(wx.body.live).toBe(true);
    expect(wx.body.weather.district).toBe('belagavi');
    expect(wx.body.weather.sprayAdvisory.safeToSprayNow).toBe(true);
    expect(wx.body.weather.past7Days.length).toBeGreaterThan(0);
    expect(wx.body.weather.forecast7Days.length).toBeGreaterThan(0);
    expect(wx.body.weather.current.soilMoisture0to7cm).toBe(0.24);
  });
});
