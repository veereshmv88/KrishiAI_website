import { KARNATAKA_DISTRICTS, KARNATAKA_CROPS, getDistrictById } from '../data/karnataka.js';
import { AGRI_IMAGES, icon } from '../data/media.js';
import { t, b, getLang } from '../i18n.js';
import { createDoc, updateDocItem, deleteDocItem, compressAndUploadImage, pushNotification } from '../services/db.js';
import {
  scanLabelOrReceiptOcr,
  gradeCropQuality,
  estimateCropPriceRuleBased,
  estimateProfit,
  getNegotiationSuggestion,
} from '../services/ai.js';
import { getCachedGeminiMandi } from '../services/mandi.js';
import { fetchDistrictWeatherFull } from '../services/weather.js';
import { fetchNearbyOsmFacilities, renderTraceabilityMatrixSvg } from '../services/logistics.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const extrasUi = {
  weatherDistrict: '',
  weatherData: null,
  weatherLoading: false,
  ocrDocKind: 'pesticide_label',
  ocrCrop: 'Tomato',
  ocrImageUrl: '',
  ocrLoading: false,
  ocrResult: null,
  gradeCrop: 'Cotton',
  gradeImageUrl: '',
  gradeLoading: false,
  gradeResult: null,
  logisticsDistrict: '',
  coldStorages: [],
  coldStorageSource: '',
  coldLoading: false,
  traceItemId: '',
  communityFilter: 'all',
  calcBaseline: '',
};

export async function ensureWeatherLoaded(districtId, coords = null) {
  const target = districtId || 'mandya';
  if (extrasUi.weatherData && extrasUi.weatherDistrict === target) return extrasUi.weatherData;
  extrasUi.weatherDistrict = target;
  extrasUi.weatherData = await fetchDistrictWeatherFull(target, coords);
  return extrasUi.weatherData;
}

export function renderExtrasView(view, ctx) {
  const { user, state } = ctx;
  switch (view) {
    case 'weather_advisory': return renderWeatherView(user);
    case 'ocr_scanner': return renderOcrScannerView(user, state);
    case 'quality_tools': return renderQualityAndIntelligenceView(user, state);
    case 'buyer_demands': return renderBuyerDemandsView(user, state);
    case 'community_hub': return renderCommunityHubView(user, state);
    case 'logistics_hub': return renderLogisticsAndTraceabilityView(user, state);
    case 'demo_wallet': return renderDemoWalletView(user, state);
    default: return '';
  }
}

function renderWeatherView(user) {
  const distId = extrasUi.weatherDistrict || user.district || 'mandya';
  const dist = getDistrictById(distId);
  const w = extrasUi.weatherData;

  return `
    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <div>
          <h3 class="card-title">${b('Weather, Spray Advisory & Satellite Soil Moisture', 'ಹವಾಮಾನ, ಸಿಂಪರಣೆ ಸಲಹೆ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ')}</h3>
          <p class="muted">${b('Live Open-Meteo IMD-grid & satellite-assimilated hydrology data (Past 7 Days, 24h Hourly, 7-Day Forecast).', 'Open-Meteo ನೇರ ಹವಾಮಾನ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ ಮಾಹಿತಿ (ಹಿಂದಿನ 7 ದಿನ, 24 ಗಂಟೆ, ಮುಂದಿನ 7 ದಿನ).')}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select id="wx-district-select" style="width:auto;min-width:190px">
            ${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === distId ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="btn-wx-refresh">${icon('refresh-cw')} ${b('Refresh Live Weather', 'ಲೈವ್ ಹವಾಮಾನ ಪಡೆಯಿರಿ')}</button>
        </div>
      </div>

      ${extrasUi.weatherLoading ? `<div class="alert alert-info"><span>${b('Fetching live satellite & hourly weather...', 'ಹವಾಮಾನ ಮಾಹಿತಿ ತರಲಾಗುತ್ತಿದೆ...')}</span></div>` : ''}

      ${w && w.current ? `
        <div class="stats-grid" style="margin-bottom:16px">
          <div class="stat-card">
            <div class="stat-label">${b('Current Temp & Sky', 'ಪ್ರಸ್ತುತ ತಾಪಮಾನ')}</div>
            <div class="stat-value">${w.current.tempC}°C</div>
            <div class="muted">${esc(w.current.summary)} • Humidity ${w.current.humidityPct}%</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${b('Spray Window Now', 'ಸಿಂಪರಣೆ ಸುರಕ್ಷತೆ')}</div>
            <div class="stat-value" style="color:${w.sprayAdvisory?.safeToSprayNow ? 'var(--green-800)' : '#b45309'}">${w.sprayAdvisory?.safeToSprayNow ? b('SAFE', 'ಸುರಕ್ಷಿತ') : b('CAUTION', 'ಎಚ್ಚರಿಕೆ')}</div>
            <div class="muted" style="font-size:0.82rem">${esc(w.sprayAdvisory?.reason || '')}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${b('Topsoil Moisture (0–7cm)', 'ಮಣ್ಣಿನ ತೇವಾಂಶ (ಉಪಗ್ರಹ)')}</div>
            <div class="stat-value">${w.current.soilMoisture0to7cm !== null && w.current.soilMoisture0to7cm !== undefined ? `${Math.round(w.current.soilMoisture0to7cm * 100)}%` : '—'}</div>
            <div class="muted">Soil Temp: ${w.current.soilTemp6cmC !== null ? `${w.current.soilTemp6cmC}°C` : '—'} • ET₀: ${w.current.et0Mm !== null ? `${w.current.et0Mm} mm` : '—'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">${b('Safe Spray Hours (24h)', 'ಸುರಕ್ಷಿತ ಸಮಯ (24 ಗಂಟೆ)')}</div>
            <div class="stat-value" style="font-size:1.05rem">${(w.sprayAdvisory?.nextSafeHours || []).join(', ') || b('Limited today', 'ಇಂದು ಸೀಮಿತ')}</div>
            <div class="muted">${esc(w.source || 'Open-Meteo')}</div>
          </div>
        </div>

        <div class="alert alert-info" style="margin-bottom:16px">
          <div>
            <strong>${b('Tomorrow Field & Crop Action Advisory:', 'ನಾಳೆಯ ಕೃಷಿ ಮತ್ತು ಬೆಳೆ ಸಲಹೆ:')}</strong>
            <span> ${esc(w.tomorrowCropAdvisory || '')}</span>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:16px">
          <div class="card" style="background:var(--bg-canvas)">
            <h4 style="margin-bottom:8px">${b('Next 7-Day Forecast & Evapotranspiration (ET₀)', 'ಮುಂದಿನ 7 ದಿನಗಳ ಮುನ್ಸೂಚನೆ')}</h4>
            <div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Min / Max</th><th>Rain</th><th>Max Wind</th><th>ET₀</th></tr></thead>
              <tbody>
                ${(w.forecast7Days || []).map((d) => `
                  <tr>
                    <td class="mono">${esc(d.date)}</td>
                    <td class="mono">${d.tempMinC}° / <strong>${d.tempMaxC}°C</strong></td>
                    <td class="mono">${d.rainSumMm} mm</td>
                    <td class="mono">${d.windMaxKmh} km/h</td>
                    <td class="mono">${d.et0Mm !== null ? `${d.et0Mm} mm` : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          </div>

          <div class="card" style="background:var(--bg-canvas)">
            <h4 style="margin-bottom:8px">${b('Past 7 Days Observed Weather History', 'ಹಿಂದಿನ 7 ದಿನಗಳ ಹವಾಮಾನ ಇತಿಹಾಸ')}</h4>
            <div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Min / Max</th><th>Rain</th><th>Max Wind</th></tr></thead>
              <tbody>
                ${(w.past7Days || []).map((d) => `
                  <tr>
                    <td class="mono">${esc(d.date)}</td>
                    <td class="mono">${d.tempMinC}° / <strong>${d.tempMaxC}°C</strong></td>
                    <td class="mono">${d.rainSumMm} mm</td>
                    <td class="mono">${d.windMaxKmh} km/h</td>
                  </tr>
                `).join('') || '<tr><td colspan="4" class="muted">No past daily observations returned.</td></tr>'}
              </tbody>
            </table></div>
          </div>
        </div>

        <div class="card" style="background:var(--bg-canvas)">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
            <h4>${b('Next 24-Hour Hourly Spray & Moisture Schedule', 'ಮುಂದಿನ 24 ಗಂಟೆಗಳ ವಿವರ')}</h4>
            <a class="btn btn-outline btn-xs" target="_blank" rel="noopener noreferrer" href="https://bhuvan-app1.nrsc.gov.in/bhuvan2d/bhuvan/bhuvan2d.php?lat=${w.lat}&lon=${w.lng}&zoom=13">${b('Open ISRO Bhuvan Satellite View', 'ISRO ಭುವನ್ ಉಪಗ್ರಹ ನಕ್ಷೆ')} &rarr;</a>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Time</th><th>Temp</th><th>Humidity</th><th>Rain Prob</th><th>Wind</th><th>Spray?</th></tr></thead>
            <tbody>
              ${(w.hourlyNext24h || []).slice(0, 12).map((h) => {
                const ok = h.windKmh < 15 && h.rainProbPct < 30 && h.tempC <= 35;
                return `
                  <tr>
                    <td class="mono">${esc(h.time.slice(11, 16))}</td>
                    <td class="mono">${h.tempC}°C</td>
                    <td class="mono">${h.humidityPct}%</td>
                    <td class="mono">${h.rainProbPct}%</td>
                    <td class="mono">${h.windKmh} km/h</td>
                    <td><span class="badge ${ok ? 'badge-green' : 'badge-amber'}">${ok ? 'Safe' : 'Hold'}</span></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table></div>
        </div>
      ` : `
        <div class="card" style="background:var(--bg-canvas);text-align:center;padding:24px">
          <p class="muted">${b(`Click "Refresh Live Weather" to load real Open-Meteo weather and soil moisture for ${dist.en}.`, `${dist.kn} ಜಿಲ್ಲೆಯ ನೈಜ ಹವಾಮಾನ ನೋಡಲು ಮೇಲಿನ ಬಟನ್ ಒತ್ತಿರಿ.`)}</p>
        </div>
      `}
    </div>
  `;
}

function renderOcrScannerView(user, state) {
  const history = (state.ocrScans || []).filter((x) => x.userId === user.uid);
  const res = extrasUi.ocrResult;

  return `
    <div class="alert alert-warn" style="margin-bottom:16px">
      <span><strong>${b('Safety Notice:', 'ಎಚ್ಚರಿಕೆ ಸೂಚನೆ:')}</strong> ${b('OCR reads only clearly printed text. If dosage is unclear, KrishiAI always advises reading the physical label or asking your local RSK officer.', 'OCR ಕೇವಲ ಸ್ಪಷ್ಟವಾಗಿ ಮುದ್ರಿತ ಪಠ್ಯವನ್ನು ಮಾತ್ರ ಓದುತ್ತದೆ. ಪ್ರಮಾಣ ಸ್ಪಷ್ಟವಿಲ್ಲದಿದ್ದರೆ RSK ಅಧಿಕಾರಿಯನ್ನು ಕೇಳಿ.')}</span>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('AI Label & Receipt OCR Scanner', 'ಔಷಧಿ ಲೇಬಲ್ ಮತ್ತು ರಶೀದಿ OCR ಸ್ಕ್ಯಾನರ್')}</h3>
          <span class="badge badge-green">Central Gemini Vision</span>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${b('Document Type', 'ದಾಖಲೆಯ ವಿಧ')}</label>
            <select id="ocr-kind">
              <option value="pesticide_label" ${extrasUi.ocrDocKind === 'pesticide_label' ? 'selected' : ''}>${b('Pesticide / Spray Bottle Label', 'ಕೀಟನಾಶಕ ಲೇಬಲ್')}</option>
              <option value="fertilizer_bag" ${extrasUi.ocrDocKind === 'fertilizer_bag' ? 'selected' : ''}>${b('Fertilizer / Seed Bag', 'ಗೊಬ್ಬರ / ಬೀಜದ ಚೀಲ')}</option>
              <option value="input_receipt" ${extrasUi.ocrDocKind === 'input_receipt' ? 'selected' : ''}>${b('Agri Input Bill / Receipt', 'ಅಂಗಡಿ ಬಿಲ್ / ರಶೀದಿ')}</option>
            </select>
          </div>
          <div class="form-group">
            <label>${b('Related Crop (Optional)', 'ಬೆಳೆ (ಐಚ್ಛಿಕ)')}</label>
            <input type="text" id="ocr-crop" value="${esc(extrasUi.ocrCrop)}" />
          </div>
        </div>
        <div class="dropzone" id="ocr-dropzone">
          <p><strong>${b('Tap here to upload label or receipt photo', 'ಲೇಬಲ್ ಅಥವಾ ರಶೀದಿ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ')}</strong></p>
          <input type="file" id="ocr-file" accept="image/*" class="hidden" />
        </div>
        <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="btn-run-ocr" ${extrasUi.ocrImageUrl && !extrasUi.ocrLoading ? '' : 'disabled'}>
            ${icon('scan-text')} ${extrasUi.ocrLoading ? b('Reading Text...', 'ಪಠ್ಯ ಓದಲಾಗುತ್ತಿದೆ...') : b('Extract Text & Dosage', 'ಪಠ್ಯ ಮತ್ತು ವಿವರ ಪಡೆಯಿರಿ')}
          </button>
        </div>
        <div class="preview-box" style="margin-top:14px">
          ${extrasUi.ocrImageUrl ? `<img src="${esc(extrasUi.ocrImageUrl)}" alt="OCR document preview" />` : `<span class="muted">${b('No label/receipt uploaded yet', 'ಇನ್ನೂ ಚಿತ್ರ ಆಯ್ಕೆಯಾಗಿಲ್ಲ')}</span>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Extracted OCR Result & History', 'OCR ಫಲಿತಾಂಶ ಮತ್ತು ಇತಿಹಾಸ')}</h3></div>
        ${res ? `
          <div class="card" style="background:var(--bg-canvas);margin-bottom:14px">
            <p><strong>${b('Supplier / Product:', 'ಉತ್ಪನ್ನ / ಅಂಗಡಿ:')}</strong> ${esc(res.productOrSupplier || '—')}</p>
            ${res.activeIngredient ? `<p><strong>${b('Active Ingredient:', 'ಘಟಕಾಂಶ:')}</strong> ${esc(res.activeIngredient)}</p>` : ''}
            <p><strong>${b('Dosage Readout:', 'ಪ್ರಮಾಣ ಮಾಹಿತಿ:')}</strong> ${esc(res.dosageText || 'Dosage not found — read the printed label carefully')}</p>
            ${res.totalAmount ? `<p><strong>${b('Bill Amount:', 'ಬಿಲ್ ಮೊತ್ತ:')}</strong> <span class="mono">₹${Number(res.totalAmount).toLocaleString('en-IN')}</span> <button type="button" class="btn btn-secondary btn-xs" id="btn-ocr-to-expense">${b('Add to Farm Expense', 'ಖರ್ಚಿಗೆ ಸೇರಿಸಿ')}</button></p>` : ''}
            <p style="margin-top:8px"><strong>${b('Summary:', 'ಸಾರಾಂಶ:')}</strong> ${esc(res.summary || '')}</p>
            <details style="margin-top:8px"><summary class="muted">${b('Raw Extracted Text', 'ಮೂಲ ಪಠ್ಯ ನೋಡಿ')}</summary><pre style="white-space:pre-wrap;font-size:0.8rem">${esc(res.detectedText || '')}</pre></details>
          </div>
        ` : `<p class="muted">${b('Upload a pesticide label or farm shop receipt to extract verified printed text and log expenses.', 'ಪಠ್ಯ ಮತ್ತು ಬಿಲ್ ಮೊತ್ತವನ್ನು ಪಡೆಯಲು ಎಡಭಾಗದಲ್ಲಿ ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.')}</p>`}

        <h4 style="margin-top:16px">${b('Saved OCR History', 'ಉಳಿಸಿದ OCR ಇತಿಹಾಸ')} (${history.length})</h4>
        ${history.slice(0, 8).map((h) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline)">
            <strong>${esc(h.productOrSupplier || h.docKind)}</strong>
            ${h.totalAmount ? ` • <span class="mono">₹${h.totalAmount}</span>` : ''}
            <div class="muted" style="font-size:0.82rem">${esc(h.dosageText || h.summary || '')}</div>
          </div>
        `).join('') || `<p class="muted">${b('No scans saved yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಸ್ಕ್ಯಾನ್ ಉಳಿಸಿಲ್ಲ.')}</p>`}
      </div>
    </div>
  `;
}

function renderQualityAndIntelligenceView(user, state) {
  const activeListings = (state.listings || []).filter((l) => l.status === 'active');
  const cachedMandi = getCachedGeminiMandi();
  const mandiRecords = cachedMandi?.priceRecords || [];
  const baseModal = Number(extrasUi.calcBaseline || cachedMandi?.summary?.modalPrice || 0);
  const priceEst = estimateCropPriceRuleBased({
    baselineModalPrice: baseModal,
    quality: 'Grade A',
    quantityQtl: 10,
  });

  // Real Market Intelligence grouped purely from actual active listings + fetched mandi quotes
  const byCrop = new Map();
  for (const l of activeListings) {
    if (!byCrop.has(l.cropName)) byCrop.set(l.cropName, []);
    byCrop.get(l.cropName).push(Number(l.pricePerQuintal));
  }
  const cropInsights = Array.from(byCrop.entries()).map(([cropName, prices]) => ({
    cropName,
    lots: prices.length,
    avgAsk: Math.round(prices.reduce((a, b2) => a + b2, 0) / prices.length),
    minAsk: Math.min(...prices),
    maxAsk: Math.max(...prices),
  }));

  const gr = extrasUi.gradeResult;

  return `
    <div class="grid-2" style="margin-bottom:16px">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('AI Crop Quality Grader', 'AI ಬೆಳೆ ಗುಣಮಟ್ಟ ಪರೀಕ್ಷಕ')}</h3>
          <span class="badge badge-green">Gemini Vision</span>
        </div>
        <div class="form-group">
          <label>${b('Select Crop', 'ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ')}</label>
          <select id="qg-crop">
            ${KARNATAKA_CROPS.map((c) => `<option value="${esc(c.en)}" ${extrasUi.gradeCrop === c.en ? 'selected' : ''}>${esc(b(c.en, c.kn))}</option>`).join('')}
          </select>
        </div>
        <div class="dropzone" id="qg-dropzone">
          <p><strong>${b('Upload harvest produce photo for visual grading', 'ಬೆಳೆ ಗುಣಮಟ್ಟ ಪರೀಕ್ಷಿಸಲು ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ')}</strong></p>
          <input type="file" id="qg-file" accept="image/*" class="hidden" />
        </div>
        <div style="display:flex;gap:10px;margin-top:12px">
          <button type="button" class="btn btn-primary" id="btn-run-qg" ${extrasUi.gradeImageUrl && !extrasUi.gradeLoading ? '' : 'disabled'}>
            ${icon('sparkles')} ${extrasUi.gradeLoading ? b('Inspecting Lot...', 'ಪರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ...') : b('Grade Visual Quality', 'ಗುಣಮಟ್ಟ ಪರಿಶೀಲಿಸಿ')}
          </button>
        </div>
        <div class="preview-box" style="margin-top:12px">
          ${extrasUi.gradeImageUrl ? `<img src="${esc(extrasUi.gradeImageUrl)}" alt="Crop lot quality preview" />` : `<span class="muted">${b('No produce image selected', 'ಚಿತ್ರ ಆಯ್ಕೆಯಾಗಿಲ್ಲ')}</span>`}
        </div>
        ${gr ? `
          <div class="card" style="background:var(--bg-canvas);margin-top:12px">
            <span class="badge badge-amber">${esc(gr.gradeEstimate || 'Uncertain')} (${b('Preliminary Visual Estimate', 'ಪ್ರಾಥಮಿಕ ದೃಶ್ಯ ಅಂದಾಜು')})</span>
            ${gr.visualScore ? `<p style="margin-top:6px"><strong>${b('Visual Score:', 'ಅಂಕ:')}</strong> <span class="mono">${gr.visualScore}/100</span></p>` : ''}
            <p>${esc(gr.summary || '')}</p>
            ${gr.sortingAdvice ? `<p class="muted"><strong>${b('Sorting Advice:', 'ವಿಂಗಡಣೆ ಸಲಹೆ:')}</strong> ${esc(gr.sortingAdvice)}</p>` : ''}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('Rule-Based Price Estimator & Itemized Profit', 'ದರ ಅಂದಾಜು ಮತ್ತು ಸಮಗ್ರ ಲಾಭದ ಲೆಕ್ಕಾಚಾರ')}</h3>
          <span class="badge badge-amber">${b('Estimate Only', 'ಅಂದಾಜು ಮಾತ್ರ')}</span>
        </div>
        <div class="form-group">
          <label>${b('Verified APMC / Market Baseline (₹ / Qtl)', 'ದೃಢೀಕೃತ APMC ಮೂಲ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)')}</label>
          <input type="number" id="pe-baseline" value="${esc(baseModal || '')}" placeholder="${b('Auto-filled from Gemini Mandi search or enter rate', 'Gemini ಮಂಡಿ ಹುಡುಕಾಟದಿಂದ ಅಥವಾ ನಮೂದಿಸಿ')}" />
        </div>
        ${priceEst.supported ? `
          <div class="alert alert-info" style="margin-bottom:12px">
            <span><strong>${esc(priceEst.label)}:</strong> ₹${priceEst.estimatedPerQtl.toLocaleString('en-IN')}/qtl (${b('Range', 'ಶ್ರೇಣಿ')}: ₹${priceEst.rangeLow}–₹${priceEst.rangeHigh})<br/><span class="muted">${esc(priceEst.explanation)}</span></span>
          </div>
        ` : `<p class="muted">${esc(priceEst.reason)}</p>`}

        <hr style="border:none;border-top:1px solid var(--border-hairline);margin:14px 0" />
        <h4 style="margin-bottom:8px">${b('Detailed Itemized Crop Profit Estimator', 'ವಿವರವಾದ ಬೆಳೆ ಖರ್ಚು ಮತ್ತು ಲಾಭ ಲೆಕ್ಕಾಚಾರ')}</h4>
        <div class="form-row-3">
          <div class="form-group"><label>Acres</label><input type="number" id="pi-acres" value="2" step="0.5" /></div>
          <div class="form-group"><label>Yield (Qtl/Acre)</label><input type="number" id="pi-yield" value="12" /></div>
          <div class="form-group"><label>Price (₹/Qtl)</label><input type="number" id="pi-price" value="${baseModal || 3600}" /></div>
        </div>
        <div class="form-row-3">
          <div class="form-group"><label>Seeds (₹)</label><input type="number" id="pi-seeds" value="4000" /></div>
          <div class="form-group"><label>Fertilizer/Spray (₹)</label><input type="number" id="pi-fert" value="9000" /></div>
          <div class="form-group"><label>Labor (₹)</label><input type="number" id="pi-labor" value="14000" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Transport (₹)</label><input type="number" id="pi-trans" value="3500" /></div>
          <div class="form-group"><label>Irrigation & Misc (₹)</label><input type="number" id="pi-misc" value="2500" /></div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-run-itemized-profit">${b('Compute Net Profit & Break-Even', 'ನಿವ್ವಳ ಲಾಭ ಲೆಕ್ಕಹಾಕಿ')}</button>
        <div id="pi-output" style="margin-top:10px"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Market Intelligence (Real Active Listings & Grounded Quotes)', 'ನೈಜ ಮಾರುಕಟ್ಟೆ ವಿಶ್ಲೇಷಣೆ')}</h3>
      </div>
      ${cropInsights.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Crop</th><th>Active Lots</th><th>Farmer Avg Ask</th><th>Ask Range</th></tr></thead>
          <tbody>
            ${cropInsights.map((c) => `
              <tr>
                <td><strong>${esc(c.cropName)}</strong></td>
                <td class="mono">${c.lots}</td>
                <td class="mono">₹${c.avgAsk.toLocaleString('en-IN')}/qtl</td>
                <td class="mono">₹${c.minAsk.toLocaleString('en-IN')} – ₹${c.maxAsk.toLocaleString('en-IN')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table></div>
      ` : `<p class="muted">${b('No active marketplace listings yet. Market averages appear automatically as farmers publish real lots.', 'ಇನ್ನೂ ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿಗಳಿಲ್ಲ. ರೈತರು ಬೆಳೆ ಪ್ರಕಟಿಸಿದಂತೆ ಇಲ್ಲಿ ನೈಜ ಸರಾಸರಿ ದರ ಕಾಣಿಸುತ್ತದೆ.')}</p>`}
      ${mandiRecords.length ? `<p class="muted" style="margin-top:10px">${b('Latest Grounded Gemini APMC Baseline:', 'ಇತ್ತೀಚಿನ Gemini APMC ದರ:')} <strong>${esc(cachedMandi.query?.commodity || '')}</strong> @ ${esc(cachedMandi.nearestMandi?.name || '')} — Modal <strong class="mono">₹${cachedMandi.summary?.modalPrice}/qtl</strong></p>` : ''}
    </div>
  `;
}

function renderBuyerDemandsView(user, state) {
  const demands = (state.demands || []).slice().sort((a, b2) => (b2.createdAt || 0) - (a.createdAt || 0));
  const quotes = state.demandQuotes || [];

  return `
    ${user.role === 'buyer' ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header">
          <h3 class="card-title">${b('Post New Crop Requirement (Reverse Marketplace)', 'ಖರೀದಿದಾರರ ಬೆಳೆ ಬೇಡಿಕೆ ಪ್ರಕಟಿಸಿ')}</h3>
        </div>
        <form id="form-post-demand">
          <div class="form-row-3">
            <div class="form-group">
              <label>${b('Crop Needed', 'ಬೇಕಾದ ಬೆಳೆ')}</label>
              <select id="dm-crop">
                ${KARNATAKA_CROPS.map((c) => `<option value="${c.id}">${esc(b(c.en, c.kn))}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>${b('Quantity Required (Qtl)', 'ಬೇಕಾದ ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="dm-qty" min="1" value="20" required /></div>
            <div class="form-group"><label>${b('Max Price (₹ / Qtl)', 'ಗರಿಷ್ಠ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="dm-price" min="100" value="4000" required /></div>
          </div>
          <div class="form-row-3">
            <div class="form-group"><label>${b('Preferred District', 'ಜಿಲ್ಲೆ')}</label><select id="dm-dist">${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === user.district ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}</select></div>
            <div class="form-group"><label>${b('Quality Grade', 'ಗುಣಮಟ್ಟ')}</label><select id="dm-qual"><option>Grade A</option><option>Organic</option><option>Grade B</option></select></div>
            <div class="form-group"><label>${b('Delivery Needed By', 'ತಲುಪಬೇಕಾದ ದಿನಾಂಕ')}</label><input type="date" id="dm-date" /></div>
          </div>
          <div class="form-group"><label>${b('Additional Specifications', 'ಹೆಚ್ಚುವರಿ ವಿವರ')}</label><input type="text" id="dm-notes" placeholder="e.g. Dry moisture below 11%, farm pickup available" /></div>
          <button type="submit" class="btn btn-primary">${b('Publish Crop Requirement to Farmers', 'ರೈತರಿಗೆ ಬೇಡಿಕೆ ಪ್ರಕಟಿಸಿ')}</button>
        </form>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Active Buyer Crop Demands (Reverse Marketplace)', 'ಖರೀದಿದಾರರ ನೈಜ ಬೆಳೆ ಬೇಡಿಕೆಗಳು')} (${demands.length})</h3>
      </div>
      ${demands.map((dm) => {
        const dist = getDistrictById(dm.district);
        const dmQuotes = quotes.filter((q) => q.demandId === dm.id);
        return `
          <div class="card" style="background:var(--bg-canvas);margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px">
              <div>
                <h4>${esc(dm.cropName)} — <span class="mono">${dm.quantityQtl} qtl</span> @ up to <strong class="mono">₹${Number(dm.maxPricePerQtl).toLocaleString('en-IN')}/qtl</strong></h4>
                <div class="muted">${b('Buyer:', 'ಖರೀದಿದಾರ:')} <strong>${esc(dm.buyerName)}</strong> • ${esc(b(dist.en, dist.kn))} • Grade: ${esc(dm.quality)} ${dm.deliveryBy ? `• Needed by ${esc(dm.deliveryBy)}` : ''}</div>
                ${dm.notes ? `<p style="margin-top:4px">${esc(dm.notes)}</p>` : ''}
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <span class="badge ${dm.status === 'fulfilled' ? 'badge-green' : 'badge-amber'}">${esc(dm.status)}</span>
                ${user.role === 'farmer' && dm.status === 'open' ? `<button type="button" class="btn btn-primary btn-sm" data-action="quote-demand" data-id="${dm.id}">${b('Send Farmer Quote', 'ದರ ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ')}</button>` : ''}
              </div>
            </div>
            ${dmQuotes.length ? `
              <div style="margin-top:10px;border-top:1px solid var(--border-hairline);padding-top:8px">
                <strong>${b('Farmer Quotes:', 'ರೈತರ ಪ್ರಸ್ತಾವನೆಗಳು:')} (${dmQuotes.length})</strong>
                ${dmQuotes.map((qt) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;gap:8px;flex-wrap:wrap">
                    <span><strong>${esc(qt.farmerName)}</strong>: <span class="mono">${qt.quantityQtl} qtl @ ₹${qt.offeredPricePerQtl}/qtl</span> ${qt.notes ? `— ${esc(qt.notes)}` : ''}</span>
                    <div>
                      <span class="badge ${qt.status === 'accepted' ? 'badge-green' : qt.status === 'rejected' ? 'badge-red' : 'badge-gray'}">${esc(qt.status)}</span>
                      ${user.uid === dm.buyerId && qt.status === 'pending' ? `
                        <button type="button" class="btn btn-primary btn-xs" data-action="accept-demand-quote" data-id="${qt.id}">${t('accept')}</button>
                        <button type="button" class="btn btn-danger btn-xs" data-action="reject-demand-quote" data-id="${qt.id}">${t('reject')}</button>
                      ` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }).join('') || `<p class="muted">${b('No buyer crop demands posted yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಖರೀದಿದಾರರ ಬೇಡಿಕೆ ಪ್ರಕಟವಾಗಿಲ್ಲ.')}</p>`}
    </div>
  `;
}

function renderCommunityHubView(user, state) {
  const posts = (state.communityPosts || [])
    .filter((p) => extrasUi.communityFilter === 'all' || p.category === extrasUi.communityFilter)
    .sort((a, b2) => (b2.createdAt || 0) - (a.createdAt || 0));

  return `
    <div class="grid-2" style="margin-bottom:16px">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Karnataka Expert Helpline & KVK Desk', 'ತಜ್ಞರ ಸಹಾಯವಾಣಿ ಮತ್ತು ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ')}</h3></div>
        <div style="display:grid;gap:8px;margin-bottom:12px">
          <div style="padding:10px;background:var(--bg-canvas);border-radius:10px"><strong>Kisan Call Centre (Toll-Free):</strong> <span class="mono">1800-180-1551</span> (6 AM – 10 PM, Kannada & English)</div>
          <div style="padding:10px;background:var(--bg-canvas);border-radius:10px"><strong>UAS GKVK Bengaluru Helpline:</strong> <span class="mono">080-23330153</span></div>
          <div style="padding:10px;background:var(--bg-canvas);border-radius:10px"><strong>UAS Dharwad / Raichur KVK:</strong> <span class="mono">0836-2214420 / 08532-220154</span></div>
        </div>
        <form id="form-expert-ticket">
          <h4 style="margin-bottom:8px">${b('Submit Question to Agricultural Officer / Support', 'ತಜ್ಞರಿಗೆ ಪ್ರಶ್ನೆ ಕಳುಹಿಸಿ')}</h4>
          <div class="form-group"><label>${b('Subject', 'ವಿಷಯ')}</label><input type="text" id="exp-sub" required placeholder="e.g. Soil salinity / Crop insurance doubt" /></div>
          <div class="form-group"><label>${b('Question Details', 'ವಿವರಗಳು')}</label><textarea id="exp-det" rows="2" required></textarea></div>
          <button type="submit" class="btn btn-secondary btn-sm">${b('Send to Expert / Support', 'ಪ್ರಶ್ನೆ ಕಳುಹಿಸಿ')}</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Ask / Share with Farmers Community', 'ರೈತರ ಸಮುದಾಯ ಚರ್ಚೆಯಲ್ಲಿ ಪೋಸ್ಟ್ ಮಾಡಿ')}</h3></div>
        <form id="form-community-post">
          <div class="form-row">
            <div class="form-group"><label>${b('Topic Category', 'ವಿಭಾಗ')}</label>
              <select id="cp-cat">
                <option value="crop_care">${b('Crop Care & Pests', 'ಬೆಳೆ ಆರೈಕೆ')}</option>
                <option value="market_tips">${b('Market & Storage', 'ಮಾರುಕಟ್ಟೆ ಸಲಹೆ')}</option>
                <option value="schemes">${b('Govt Schemes', 'ಸರ್ಕಾರಿ ಯೋಜನೆ')}</option>
                <option value="equipment">${b('Machinery Sharing', 'ಯಂತ್ರೋಪಕರಣ')}</option>
              </select>
            </div>
            <div class="form-group"><label>${t('district_label')}</label>
              <select id="cp-dist">${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === user.district ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}</select>
            </div>
          </div>
          <div class="form-group"><label>${b('Title', 'ಶೀರ್ಷಿಕೆ')}</label><input type="text" id="cp-title" required placeholder="e.g. Looking to share harvester in Maddur this week" /></div>
          <div class="form-group"><label>${b('Message', 'ವಿವರ')}</label><textarea id="cp-body" rows="3" required></textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">${b('Publish Post', 'ಪ್ರಕಟಿಸಿ')}</button>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Farmer Community Forum (Real User Posts)', 'ರೈತರ ಸಮುದಾಯ ವೇದಿಕೆ')} (${posts.length})</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${[['all', 'All'], ['crop_care', 'Crop Care'], ['market_tips', 'Market'], ['schemes', 'Schemes'], ['equipment', 'Equipment']].map(([id, lbl]) => `
            <button type="button" class="btn ${extrasUi.communityFilter === id ? 'btn-primary' : 'btn-outline'} btn-xs" data-comm-flt="${id}">${lbl}</button>
          `).join('')}
        </div>
      </div>
      ${posts.map((p) => {
        const dist = getDistrictById(p.district);
        const replies = p.replies || [];
        return `
          <div class="card" style="background:var(--bg-canvas);margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
              <div>
                <span class="badge badge-blue">${esc(p.category)}</span>
                <strong style="margin-left:6px">${esc(p.title)}</strong>
                <div class="muted" style="font-size:0.82rem">${esc(p.authorName)} • ${esc(b(dist.en, dist.kn))} • ${new Date(p.createdAt).toLocaleDateString()}</div>
              </div>
              <button type="button" class="btn btn-outline btn-xs" data-action="upvote-post" data-id="${p.id}">▲ ${p.upvotes || 0}</button>
            </div>
            <p style="margin:8px 0">${esc(p.body)}</p>
            ${replies.map((r) => `<div style="padding:6px 10px;margin-top:4px;border-left:3px solid var(--green-700);background:#fff;border-radius:6px"><strong>${esc(r.authorName)}</strong> ${r.isExpert ? '<span class="badge badge-green">Expert/Admin</span>' : ''}: ${esc(r.body)}</div>`).join('')}
            <form class="form-comm-reply" data-post-id="${p.id}" style="display:flex;gap:8px;margin-top:8px">
              <input type="text" required placeholder="${b('Write a helpful reply...', 'ಉತ್ತರ ಬರೆಯಿರಿ...')}" />
              <button type="submit" class="btn btn-secondary btn-xs">${b('Reply', 'ಉತ್ತರಿಸಿ')}</button>
            </form>
          </div>
        `;
      }).join('') || `<p class="muted">${b('No community discussions posted yet. Be the first farmer or buyer to post a genuine question above.', 'ಇನ್ನೂ ಯಾವುದೇ ಪೋಸ್ಟ್‌ಗಳಿಲ್ಲ. ಮೇಲಿನ ಫಾರ್ಮ್ ಮೂಲಕ ಪ್ರಶ್ನೆ ಅಥವಾ ಸಲಹೆ ಪ್ರಕಟಿಸಿ.')}</p>`}
    </div>
  `;
}

function renderLogisticsAndTraceabilityView(user, state) {
  const bookings = (state.transportBookings || []).filter((b2) => b2.userId === user.uid || user.role === 'admin');
  const distId = extrasUi.logisticsDistrict || user.district || 'belagavi';
  const myLots = (state.listings || []).filter((l) => user.role === 'farmer' ? l.farmerId === user.uid : l.status === 'active');
  const selectedLot = myLots.find((l) => l.id === extrasUi.traceItemId) || myLots[0] || null;
  const tracePayload = selectedLot
    ? JSON.stringify({
        krishiaiTraceId: selectedLot.id,
        crop: selectedLot.cropName,
        originDistrict: getDistrictById(selectedLot.district).en,
        taluk: selectedLot.taluk,
        farmer: selectedLot.farmerName,
        quality: selectedLot.quality,
        qtyQtl: selectedLot.quantityQuintal,
      })
    : '';

  // FPO Group Selling candidates (multiple active lots of same crop)
  const cropGroups = new Map();
  (state.listings || []).filter((l) => l.status === 'active').forEach((l) => {
    const key = `${l.cropName}__${getDistrictById(l.district).en}`;
    if (!cropGroups.has(key)) cropGroups.set(key, { cropName: l.cropName, district: getDistrictById(l.district).en, lots: 0, totalQtl: 0 });
    const g = cropGroups.get(key);
    g.lots++;
    g.totalQtl += Number(l.quantityQuintal || 0);
  });

  return `
    <div class="grid-2" style="margin-bottom:16px">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Farm Pickup Transport Booking', 'ಬೆಳೆ ಸಾಗಾಟ ವಾಹನ ಬುಕಿಂಗ್')}</h3></div>
        <form id="form-transport-book">
          <div class="form-row">
            <div class="form-group"><label>${b('Crop / Load Description', 'ಬೆಳೆ / ಲೋಡ್ ವಿವರ')}</label><input type="text" id="tr-crop" required placeholder="e.g. Ragi 25 qtl bags" /></div>
            <div class="form-group"><label>${b('Weight (Quintals)', 'ತೂಕ (ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="tr-wt" min="1" value="15" required /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('Vehicle Type', 'ವಾಹನದ ವಿಧ')}</label>
              <select id="tr-veh">
                <option value="Mini Tempo (1.5 Ton)">Mini Tempo (1.5 Ton / 15 qtl)</option>
                <option value="Pickup Truck (3 Ton)">Pickup Truck (3 Ton / 30 qtl)</option>
                <option value="Tractor Trailer (5 Ton)">Tractor Trailer (5 Ton)</option>
                <option value="Lorry (10+ Ton)">Lorry (10+ Ton / Bulk)</option>
              </select>
            </div>
            <div class="form-group"><label>${b('Pickup Date', 'ದಿನಾಂಕ')}</label><input type="date" id="tr-date" required value="${new Date().toISOString().slice(0, 10)}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('Pickup District & Taluk', 'ಪಿಕ್ಅಪ್ ಸ್ಥಳ')}</label><input type="text" id="tr-from" required value="${esc(`${getDistrictById(user.district).en}, ${user.taluk || ''}`)}" /></div>
            <div class="form-group"><label>${b('Destination (APMC / Buyer)', 'ತಲುಪಬೇಕಾದ ಸ್ಥಳ')}</label><input type="text" id="tr-to" required placeholder="e.g. Yeshwanthpur APMC" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">${b('Submit Transport Request', 'ಸಾಗಾಟ ವಿನಂತಿ ಸಲ್ಲಿಸಿ')}</button>
        </form>
        <div style="margin-top:12px">
          <h4>${b('My Transport Requests', 'ನನ್ನ ಸಾಗಾಟ ವಿನಂತಿಗಳು')} (${bookings.length})</h4>
          ${bookings.map((bk) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline);display:flex;justify-content:space-between;gap:8px">
              <div><strong>${esc(bk.cropName)}</strong> (${bk.weightQtl} qtl • ${esc(bk.vehicleType)})<div class="muted">${esc(bk.pickupFrom)} &rarr; ${esc(bk.dropLocation)} (${esc(bk.pickupDate)})</div></div>
              <span class="badge badge-amber">${esc(bk.status)}</span>
            </div>
          `).join('') || `<p class="muted">${b('No transport requests yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಸಾಗಾಟ ವಿನಂತಿ ಇಲ್ಲ.')}</p>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('Cold Storage & Warehouse Finder (Live OSM)', 'ಶೀತಲ ಗೃಹ ಮತ್ತು ಗೋದಾಮು ಹುಡುಕಾಟ')}</h3>
          <div style="display:flex;gap:6px">
            <select id="cs-district" style="width:auto">
              ${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === distId ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-find-cold-storage">${b('Find Nearby', 'ಹುಡುಕಿ')}</button>
          </div>
        </div>
        ${extrasUi.coldLoading ? `<p class="muted">${b('Querying OpenStreetMap Overpass for cold storages & warehouses...', 'OpenStreetMap ನಲ್ಲಿ ಹುಡುಕಲಾಗುತ್ತಿದೆ...')}</p>` : ''}
        ${extrasUi.coldStorages.length ? `
          <div style="display:grid;gap:8px">
            ${extrasUi.coldStorages.map((cs) => `
              <div style="padding:10px;background:var(--bg-canvas);border-radius:10px;display:flex;justify-content:space-between;align-items:center">
                <div><strong>${esc(cs.name)}</strong><div class="muted">${esc(cs.category)} • ${cs.distanceKm} km away</div></div>
                <a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${cs.lat},${cs.lng}">Map</a>
              </div>
            `).join('')}
          </div>
        ` : `<p class="muted">${extrasUi.coldStorageSource ? b('No tagged OpenStreetMap cold-storage/warehouse nodes returned within 30 km of this district centre.', 'ಈ ಜಿಲ್ಲೆಯ 30 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ OSM ನಲ್ಲಿ ಗೋದಾಮುಗಳು ಲಭ್ಯವಿಲ್ಲ.') : b('Select a Karnataka district and click "Find Nearby" to search real mapped cold storages & warehouses.', 'ಜಿಲ್ಲೆ ಆಯ್ಕೆಮಾಡಿ "ಹುಡುಕಿ" ಒತ್ತಿರಿ.')}</p>`}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Crop Batch Traceability QR Matrix', 'ಬೆಳೆ ಮೂಲ ಪತ್ತೆ QR ಕೋಡ್')}</h3></div>
        ${selectedLot ? `
          <div class="form-group">
            <label>${b('Select Crop Lot', 'ಬೆಳೆ ಪಟ್ಟಿ ಆಯ್ಕೆಮಾಡಿ')}</label>
            <select id="trace-lot-select">${myLots.map((l) => `<option value="${l.id}" ${l.id === selectedLot.id ? 'selected' : ''}>${esc(l.cropName)} — ${esc(l.farmerName)} (${l.quantityQuintal} qtl)</option>`).join('')}</select>
          </div>
          <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
            <div>${renderTraceabilityMatrixSvg(tracePayload, 168)}</div>
            <div style="flex:1;min-width:190px">
              <p><strong>Lot ID:</strong> <span class="mono">${esc(selectedLot.id)}</span></p>
              <p><strong>Crop:</strong> ${esc(selectedLot.cropName)} (${esc(selectedLot.quality)})</p>
              <p><strong>Origin:</strong> ${esc(getDistrictById(selectedLot.district).en)}, ${esc(selectedLot.taluk)}</p>
              <p><strong>Farmer:</strong> ${esc(selectedLot.farmerName)}</p>
              <p class="muted" style="font-size:0.8rem">Verify against central ledger <span class="mono">/api/v1/traceability/${esc(selectedLot.id)}</span></p>
            </div>
          </div>
        ` : `<p class="muted">${b('Publish or view an active crop listing to generate its traceability QR code.', 'QR ಕೋಡ್ ರಚಿಸಲು ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿ ಇರಬೇಕು.')}</p>`}
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('FPO / Group Selling Aggregation Hub', 'ಸಾಮೂಹಿಕ ಮಾರಾಟ / FPO ಕೇಂದ್ರ')}</h3></div>
        ${Array.from(cropGroups.values()).length ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Crop</th><th>District Pool</th><th>Lots</th><th>Combined Volume</th></tr></thead>
            <tbody>
              ${Array.from(cropGroups.values()).map((g) => `
                <tr><td><strong>${esc(g.cropName)}</strong></td><td>${esc(g.district)}</td><td class="mono">${g.lots}</td><td class="mono"><strong>${g.totalQtl} qtl</strong></td></tr>
              `).join('')}
            </tbody>
          </table></div>
        ` : `<p class="muted">${b('Multiple farmer lots of the same crop and district automatically pool here for bulk buyers.', 'ಒಂದೇ ಜಿಲ್ಲೆ ಮತ್ತು ಬೆಳೆಯ ಹಲವು ರೈತರ ಪಟ್ಟಿಗಳು ಇಲ್ಲಿ ಸಗಟು ಖರೀದಿದಾರರಿಗೆ ಒಟ್ಟುಗೂಡುತ್ತವೆ.')}</p>`}
      </div>
    </div>
  `;
}

function renderDemoWalletView(user, state) {
  const myOrders = (state.orders || []).filter((o) => user.role === 'farmer' ? o.farmerId === user.uid : o.buyerId === user.uid);
  const settled = myOrders.filter((o) => o.status === 'completed' || o.paymentStatus === 'Demo Payment Successful' || o.paymentStatus === 'Cash Payment Collected');
  const escrowHeld = myOrders.filter((o) => o.status === 'accepted' && !settled.includes(o));
  const settledTotal = settled.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const escrowTotal = escrowHeld.reduce((s, o) => s + Number(o.totalAmount || 0), 0);

  return `
    <div class="demo-receipt-banner" style="margin-bottom:16px">DEMO TRANSACTION LEDGER – NO REAL MONEY STORED OR TRANSFERRED</div>
    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card"><div class="stat-label">${user.role === 'farmer' ? b('Settled Order Value (Demo)', 'ಪೂರ್ಣಗೊಂಡ ವಹಿವಾಟು (ಡೆಮೊ)') : b('Total Paid (Demo)', 'ಪಾವತಿಸಿದ ಮೊತ್ತ (ಡೆಮೊ)')}</div><div class="stat-value">₹${settledTotal.toLocaleString('en-IN')}</div></div>
      <div class="stat-card"><div class="stat-label">${b('In Progress / Escrow (Demo)', 'ಪ್ರಗತಿಯಲ್ಲಿರುವ ಮೊತ್ತ (ಡೆಮೊ)')}</div><div class="stat-value">₹${escrowTotal.toLocaleString('en-IN')}</div></div>
      <div class="stat-card"><div class="stat-label">${b('Confirmed Orders', 'ಒಟ್ಟು ಆರ್ಡರ್‌ಗಳು')}</div><div class="stat-value">${myOrders.length}</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Prototype Payment & Settlement History', 'ಡೆಮೊ ಪಾವತಿ ಇತಿಹಾಸ')}</h3></div>
        ${myOrders.length ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Order</th><th>Crop</th><th>Amount</th><th>Method</th><th>Demo Status</th></tr></thead>
            <tbody>
              ${myOrders.map((o) => `
                <tr>
                  <td class="mono">${esc(o.id)}</td>
                  <td>${esc(o.cropName)} (${o.quantityQuintal} qtl)</td>
                  <td class="mono">₹${Number(o.totalAmount).toLocaleString('en-IN')}</td>
                  <td>${esc(o.paymentMethod || '—')}</td>
                  <td><span class="badge ${o.paymentStatus ? 'badge-blue' : 'badge-gray'}">${esc(o.paymentStatus || o.status)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        ` : `<p class="muted">${b('No order transactions yet.', 'ಇನ್ನೂ ಯಾವುದೇ ವಹಿವಾಟುಗಳಿಲ್ಲ.')}</p>`}
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('How KrishiAI Escrow Protection Works (Prototype)', 'ಸುರಕ್ಷಿತ ಎಸ್ಕ್ರೋ ಪಾವತಿ ವಿಧಾನ (ಪ್ರೋಟೋಟೈಪ್)')}</h3></div>
        <ol style="padding-left:20px;display:grid;gap:8px">
          <li><strong>${b('Order Confirmed:', 'ಆರ್ಡರ್ ದೃಢೀಕರಣ:')}</strong> ${b('Farmer accepts request and stock is atomically reserved.', 'ರೈತರು ಒಪ್ಪಿದಾಗ ಬೆಳೆ ಪ್ರಮಾಣ ಮೀಸಲಾಗುತ್ತದೆ.')}</li>
          <li><strong>${b('Demo Hold:', 'ಡೆಮೊ ಪಾವತಿ:')}</strong> ${b('Buyer records Cash on Delivery or UPI/Card prototype receipt.', 'ಖರೀದಿದಾರರು ಡೆಮೊ ಪಾವತಿ ವಿಧಾನವನ್ನು ಆಯ್ಕೆಮಾಡುತ್ತಾರೆ.')}</li>
          <li><strong>${b('8-Stage Delivery Verification:', '8-ಹಂತದ ವಿತರಣೆ:')}</strong> ${b('Weight & quality are verified upon delivery confirmation.', 'ತೂಕ ಮತ್ತು ಗುಣಮಟ್ಟ ದೃಢೀಕರಿಸಿದ ನಂತರ ಆರ್ಡರ್ ಪೂರ್ಣಗೊಳ್ಳುತ್ತದೆ.')}</li>
          <li><strong>${b('Settlement Receipt:', 'ರಶೀದಿ:')}</strong> ${b('Download PDF invoice clearly marked DEMO TRANSACTION.', 'PDF ರಶೀದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಬಹುದು (ನೈಜ ಹಣ ವರ್ಗಾವಣೆ ಇಲ್ಲ).')}</li>
        </ol>
      </div>
    </div>
  `;
}

export function bindExtrasEvents(root, ctx) {
  const { user, state, refresh, toast } = ctx;

  // Weather
  root.querySelector('#wx-district-select')?.addEventListener('change', async (e) => {
    extrasUi.weatherLoading = true;
    extrasUi.weatherDistrict = e.target.value;
    refresh();
    extrasUi.weatherData = await fetchDistrictWeatherFull(extrasUi.weatherDistrict);
    extrasUi.weatherLoading = false;
    refresh();
  });
  root.querySelector('#btn-wx-refresh')?.addEventListener('click', async () => {
    extrasUi.weatherLoading = true;
    const dist = root.querySelector('#wx-district-select')?.value || user.district || 'mandya';
    extrasUi.weatherDistrict = dist;
    refresh();
    extrasUi.weatherData = await fetchDistrictWeatherFull(dist);
    extrasUi.weatherLoading = false;
    refresh();
  });

  // OCR Scanner
  const ocrFile = root.querySelector('#ocr-file');
  root.querySelector('#ocr-dropzone')?.addEventListener('click', () => ocrFile?.click());
  ocrFile?.addEventListener('change', async () => {
    if (!ocrFile.files[0]) return;
    extrasUi.ocrDocKind = root.querySelector('#ocr-kind')?.value || 'pesticide_label';
    extrasUi.ocrCrop = root.querySelector('#ocr-crop')?.value || '';
    extrasUi.ocrImageUrl = await compressAndUploadImage(ocrFile.files[0], `ocr/${user.uid}`);
    refresh();
  });
  root.querySelector('#btn-run-ocr')?.addEventListener('click', async () => {
    if (!extrasUi.ocrImageUrl) return;
    extrasUi.ocrDocKind = root.querySelector('#ocr-kind')?.value || 'pesticide_label';
    extrasUi.ocrCrop = root.querySelector('#ocr-crop')?.value || '';
    extrasUi.ocrLoading = true;
    refresh();
    try {
      const out = await scanLabelOrReceiptOcr({
        docKind: extrasUi.ocrDocKind,
        imageDataUrl: extrasUi.ocrImageUrl,
        cropName: extrasUi.ocrCrop,
        lang: getLang(),
      });
      extrasUi.ocrResult = out;
      await createDoc('ocrScans', {
        userId: user.uid,
        docKind: extrasUi.ocrDocKind,
        cropName: extrasUi.ocrCrop,
        ...out,
      });
    } catch (err) {
      toast(err.message, 'warn');
    } finally {
      extrasUi.ocrLoading = false;
      refresh();
    }
  });
  root.querySelector('#btn-ocr-to-expense')?.addEventListener('click', async () => {
    if (!extrasUi.ocrResult?.totalAmount) return;
    await createDoc('farmLogs', {
      farmerId: user.uid,
      logType: 'diary',
      title: `Receipt: ${extrasUi.ocrResult.productOrSupplier || 'Agri Inputs'} (₹${extrasUi.ocrResult.totalAmount})`,
      date: new Date().toISOString().slice(0, 10),
      notes: `OCR extracted receipt total ₹${extrasUi.ocrResult.totalAmount}. ${extrasUi.ocrResult.summary || ''}`,
    });
    toast(b('Receipt logged to Farm Diary!', 'ರಶೀದಿ ಕೃಷಿ ದಿನಚರಿಗೆ ಸೇರಿಸಲಾಗಿದೆ!'));
  });

  // Quality Grader & Profit Estimator
  const qgFile = root.querySelector('#qg-file');
  root.querySelector('#qg-dropzone')?.addEventListener('click', () => qgFile?.click());
  qgFile?.addEventListener('change', async () => {
    if (!qgFile.files[0]) return;
    extrasUi.gradeCrop = root.querySelector('#qg-crop')?.value || 'Cotton';
    extrasUi.gradeImageUrl = await compressAndUploadImage(qgFile.files[0], `grades/${user.uid}`);
    refresh();
  });
  root.querySelector('#btn-run-qg')?.addEventListener('click', async () => {
    if (!extrasUi.gradeImageUrl) return;
    extrasUi.gradeCrop = root.querySelector('#qg-crop')?.value || 'Cotton';
    extrasUi.gradeLoading = true;
    refresh();
    try {
      const out = await gradeCropQuality({ cropName: extrasUi.gradeCrop, imageDataUrl: extrasUi.gradeImageUrl, lang: getLang() });
      extrasUi.gradeResult = out;
      await createDoc('qualityGrades', { userId: user.uid, cropName: extrasUi.gradeCrop, ...out });
    } catch (err) {
      toast(err.message, 'warn');
    } finally {
      extrasUi.gradeLoading = false;
      refresh();
    }
  });
  root.querySelector('#pe-baseline')?.addEventListener('change', (e) => {
    extrasUi.calcBaseline = e.target.value;
    refresh();
  });
  root.querySelector('#btn-run-itemized-profit')?.addEventListener('click', () => {
    const out = estimateProfit({
      acres: root.querySelector('#pi-acres')?.value,
      yieldQtlPerAcre: root.querySelector('#pi-yield')?.value,
      pricePerQtl: root.querySelector('#pi-price')?.value,
      seedsCost: root.querySelector('#pi-seeds')?.value,
      fertilizerCost: root.querySelector('#pi-fert')?.value,
      laborCost: root.querySelector('#pi-labor')?.value,
      transportCost: root.querySelector('#pi-trans')?.value,
      miscCost: root.querySelector('#pi-misc')?.value,
    });
    const breakEvenPerQtl = out.totalYield > 0 ? Math.round(out.totalCost / out.totalYield) : 0;
    root.querySelector('#pi-output').innerHTML = `<div class="alert alert-info"><span>Yield: <strong class="mono">${out.totalYield} qtl</strong> | Total Cost: <strong class="mono">₹${out.totalCost.toLocaleString('en-IN')}</strong> (Break-even: <strong class="mono">₹${breakEvenPerQtl}/qtl</strong>) | Gross: <strong class="mono">₹${out.grossRevenue.toLocaleString('en-IN')}</strong> | Net Profit: <strong class="mono">₹${out.netProfit.toLocaleString('en-IN')}</strong> (${out.roiPct}% ROI)</span></div>`;
  });

  // Buyer Demands Reverse Marketplace
  root.querySelector('#form-post-demand')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cropId = root.querySelector('#dm-crop').value;
    const cropObj = KARNATAKA_CROPS.find((c) => c.id === cropId);
    await createDoc('demands', {
      buyerId: user.uid,
      buyerName: user.name,
      cropId,
      cropName: cropObj ? cropObj.en : cropId,
      quantityQtl: Number(root.querySelector('#dm-qty').value),
      maxPricePerQtl: Number(root.querySelector('#dm-price').value),
      district: root.querySelector('#dm-dist').value,
      quality: root.querySelector('#dm-qual').value,
      deliveryBy: root.querySelector('#dm-date').value,
      notes: root.querySelector('#dm-notes').value.trim(),
      status: 'open',
    });
    toast(b('Buyer demand posted!', 'ಬೇಡಿಕೆ ಪ್ರಕಟಿಸಲಾಗಿದೆ!'));
  });

  root.querySelectorAll('[data-action="quote-demand"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dm = (state.demands || []).find((d) => d.id === btn.dataset.id);
      if (!dm) return;
      ctx.openModal(b('Submit Farmer Quote', 'ರೈತರ ದರ ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ'), `
        <form id="form-dm-quote">
          <div class="form-row">
            <div class="form-group"><label>${b('Available Qty (Qtl)', 'ಲಭ್ಯ ಪ್ರಮಾಣ')}</label><input type="number" id="dq-qty" value="${dm.quantityQtl}" min="1" required /></div>
            <div class="form-group"><label>${b('Offered Price (₹/Qtl)', 'ನಿಮ್ಮ ದರ')}</label><input type="number" id="dq-price" value="${dm.maxPricePerQtl}" min="100" required /></div>
          </div>
          <div class="form-group"><label>${b('Notes', 'ಟಿಪ್ಪಣಿ')}</label><input type="text" id="dq-note" placeholder="Harvested fresh / transport note" /></div>
          <button type="submit" class="btn btn-primary">${b('Send Quote to Buyer', 'ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#form-dm-quote').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          await createDoc('demandQuotes', {
            demandId: dm.id,
            farmerId: user.uid,
            farmerName: user.name,
            quantityQtl: Number(modalEl.querySelector('#dq-qty').value),
            offeredPricePerQtl: Number(modalEl.querySelector('#dq-price').value),
            notes: modalEl.querySelector('#dq-note').value.trim(),
            status: 'pending',
          });
          await pushNotification({ userId: dm.buyerId, title: 'New Farmer Quote / ಹೊಸ ರೈತರ ಪ್ರಸ್ತಾವನೆ', body: `${user.name} quoted ₹${modalEl.querySelector('#dq-price').value}/qtl for ${dm.cropName}.`, linkView: 'buyer_demands' });
          ctx.closeModal();
          toast(b('Quote sent to buyer!', 'ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲಾಗಿದೆ!'));
        });
      });
    });
  });

  root.querySelectorAll('[data-action="accept-demand-quote"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const qt = (state.demandQuotes || []).find((q) => q.id === btn.dataset.id);
      if (!qt) return;
      const dm = (state.demands || []).find((d) => d.id === qt.demandId);
      await updateDocItem('demandQuotes', qt.id, { status: 'accepted' });
      if (dm) await updateDocItem('demands', dm.id, { status: 'fulfilled' });
      const now = Date.now();
      await createDoc('orders', {
        listingId: '',
        cropId: dm?.cropId || 'ragi',
        cropName: dm?.cropName || 'Crop Lot',
        farmerId: qt.farmerId,
        farmerName: qt.farmerName,
        buyerId: user.uid,
        buyerName: user.name,
        quantityQuintal: qt.quantityQtl,
        offeredPricePerQuintal: qt.offeredPricePerQtl,
        totalAmount: qt.quantityQtl * qt.offeredPricePerQtl,
        status: 'accepted',
        stageIndex: 2,
        stageHistory: [{ stage: 'request_submitted', timestamp: now }, { stage: 'farmer_accepted', timestamp: now }, { stage: 'order_confirmed', timestamp: now }],
        paymentMethod: '',
        paymentStatus: '',
      });
      toast(b('Quote accepted & confirmed order created!', 'ಪ್ರಸ್ತಾವನೆ ಸ್ವೀಕರಿಸಿ ಆರ್ಡರ್ ರಚಿಸಲಾಗಿದೆ!'));
    });
  });

  root.querySelectorAll('[data-action="reject-demand-quote"]').forEach((btn) => {
    btn.addEventListener('click', () => updateDocItem('demandQuotes', btn.dataset.id, { status: 'rejected' }));
  });

  // Community Forum & Expert Ticket
  root.querySelectorAll('[data-comm-flt]').forEach((btn) => {
    btn.addEventListener('click', () => { extrasUi.communityFilter = btn.dataset.commFlt; refresh(); });
  });
  root.querySelector('#form-community-post')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('communityPosts', {
      authorId: user.uid,
      authorName: user.name,
      category: root.querySelector('#cp-cat').value,
      district: root.querySelector('#cp-dist').value,
      title: root.querySelector('#cp-title').value.trim(),
      body: root.querySelector('#cp-body').value.trim(),
      upvotes: 0,
      replies: [],
    });
    toast(b('Post published to Community Forum!', 'ಸಮುದಾಯ ವೇದಿಕೆಯಲ್ಲಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!'));
  });
  root.querySelectorAll('[data-action="upvote-post"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const p = (state.communityPosts || []).find((x) => x.id === btn.dataset.id);
      if (p) await updateDocItem('communityPosts', p.id, { upvotes: (p.upvotes || 0) + 1 });
    });
  });
  root.querySelectorAll('.form-comm-reply').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const post = (state.communityPosts || []).find((x) => x.id === form.dataset.postId);
      if (!post) return;
      const body = form.querySelector('input').value.trim();
      if (!body) return;
      const nextReplies = [...(post.replies || []), { authorId: user.uid, authorName: user.name, body, isExpert: user.role === 'admin', createdAt: Date.now() }];
      await updateDocItem('communityPosts', post.id, { replies: nextReplies });
    });
  });
  root.querySelector('#form-expert-ticket')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('reports', {
      reporterId: user.uid,
      reporterName: user.name,
      targetType: 'expert_helpline',
      targetId: getDistrictById(user.district).en,
      reason: root.querySelector('#exp-sub').value.trim(),
      details: root.querySelector('#exp-det').value.trim(),
      status: 'open',
    });
    toast(b('Expert Helpline question submitted to officers/support.', 'ತಜ್ಞರಿಗೆ ಪ್ರಶ್ನೆ ಕಳುಹಿಸಲಾಗಿದೆ.'));
  });

  // Logistics, Cold Storage, Traceability QR
  root.querySelector('#form-transport-book')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('transportBookings', {
      userId: user.uid,
      userName: user.name,
      cropName: root.querySelector('#tr-crop').value.trim(),
      weightQtl: Number(root.querySelector('#tr-wt').value),
      vehicleType: root.querySelector('#tr-veh').value,
      pickupDate: root.querySelector('#tr-date').value,
      pickupFrom: root.querySelector('#tr-from').value.trim(),
      dropLocation: root.querySelector('#tr-to').value.trim(),
      status: 'requested',
    });
    toast(b('Transport booking request saved!', 'ಸಾಗಾಟ ವಿನಂತಿ ದಾಖಲಾಗಿದೆ!'));
  });

  root.querySelector('#btn-find-cold-storage')?.addEventListener('click', async () => {
    extrasUi.logisticsDistrict = root.querySelector('#cs-district')?.value || user.district || 'belagavi';
    extrasUi.coldLoading = true;
    refresh();
    const out = await fetchNearbyOsmFacilities({ districtId: extrasUi.logisticsDistrict, kind: 'cold_storage' });
    extrasUi.coldStorages = out.places || [];
    extrasUi.coldStorageSource = out.source || 'checked';
    extrasUi.coldLoading = false;
    refresh();
  });

  root.querySelector('#trace-lot-select')?.addEventListener('change', (e) => {
    extrasUi.traceItemId = e.target.value;
    refresh();
  });
}
