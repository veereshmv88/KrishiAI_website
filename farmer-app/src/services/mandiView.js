import { apiRequest } from './api.js';

const DISTRICT_APMC_MAP = {
  bagalkot: { name: 'Bagalkote', apmc: 'Bagalkote APMC' },
  bagalkote: { name: 'Bagalkote', apmc: 'Bagalkote APMC' },
  ballari: { name: 'Ballari', apmc: 'Ballari APMC' },
  belagavi: { name: 'Belagavi', apmc: 'Belagavi APMC' },
  bengaluru_rural: { name: 'Bengaluru Rural', apmc: 'Doddaballapura APMC' },
  bengaluru_urban: { name: 'Bengaluru Urban', apmc: 'Yeshwanthpur APMC' },
  bidar: { name: 'Bidar', apmc: 'Bidar APMC' },
  chamarajanagar: { name: 'Chamarajanagara', apmc: 'Chamarajanagara APMC' },
  chamarajanagara: { name: 'Chamarajanagara', apmc: 'Chamarajanagara APMC' },
  chikkaballapur: { name: 'Chikkaballapura', apmc: 'Chikkaballapura APMC' },
  chikkaballapura: { name: 'Chikkaballapura', apmc: 'Chikkaballapura APMC' },
  chikkamagaluru: { name: 'Chikkamagaluru', apmc: 'Chikkamagaluru APMC' },
  chitradurga: { name: 'Chitradurga', apmc: 'Chitradurga APMC' },
  dakshina_kannada: { name: 'Dakshina Kannada', apmc: 'Mangaluru APMC' },
  davanagere: { name: 'Davanagere', apmc: 'Davanagere APMC' },
  dharwad: { name: 'Dharwad', apmc: 'Hubballi APMC' },
  gadag: { name: 'Gadag', apmc: 'Gadag APMC' },
  hassan: { name: 'Hassan', apmc: 'Hassan APMC' },
  haveri: { name: 'Haveri', apmc: 'Byadgi APMC' },
  kalaburagi: { name: 'Kalaburagi', apmc: 'Kalaburagi APMC' },
  kodagu: { name: 'Kodagu', apmc: 'Madikeri APMC' },
  kolar: { name: 'Kolar', apmc: 'Kolar APMC' },
  koppal: { name: 'Koppal', apmc: 'Gangavati APMC' },
  mandya: { name: 'Mandya', apmc: 'Mandya APMC' },
  mysuru: { name: 'Mysuru', apmc: 'Mysuru APMC' },
  raichur: { name: 'Raichur', apmc: 'Raichur APMC' },
  ramanagara: { name: 'Ramanagara', apmc: 'Ramanagara APMC' },
  shivamogga: { name: 'Shivamogga', apmc: 'Shivamogga APMC' },
  tumakuru: { name: 'Tumakuru', apmc: 'Tiptur APMC' },
  udupi: { name: 'Udupi', apmc: 'Udupi APMC' },
  uttara_kannada: { name: 'Uttara Kannada', apmc: 'Sirsi APMC' },
  vijayanagara: { name: 'Vijayanagara', apmc: 'Hosapete APMC' },
  vijayapura: { name: 'Vijayapura', apmc: 'Vijayapura APMC' },
  yadgir: { name: 'Yadgir', apmc: 'Yadgir APMC' },
};

const COMMODITY_OPTIONS = [
  'Cotton', 'Ragi', 'Paddy (Rice)', 'Maize', 'Tur Dal (Red Gram)', 'Sugarcane',
  'Tomato', 'Onion', 'Potato', 'Arecanut', 'Coconut', 'Chilli (Byadgi)', 'Groundnut',
  'Turmeric', 'Ginger', 'Banana', 'Jowar', 'Coffee',
];

export function resolveMandiForDistrict(districtVal = 'belagavi', manualMandi = '') {
  const key = String(districtVal || 'belagavi').trim().toLowerCase().replace(/\s+/g, '_');
  const found = DISTRICT_APMC_MAP[key] || { name: districtVal || 'Belagavi', apmc: `${districtVal || 'Belagavi'} APMC` };
  return {
    district: found.name,
    mandi: manualMandi.trim() || found.apmc,
  };
}

export function renderGeminiMandiSection({ state, districts, b, esc }) {
  const m = state.mandiSearch || {
    commodity: 'Cotton',
    district: state.user?.district || 'belagavi',
    market: '',
    variety: '',
    date: '',
    language: state.lang || 'kn',
    loading: false,
    result: null,
  };
  const resolved = resolveMandiForDistrict(m.district, m.market);
  const res = m.result;
  const records = res?.priceRecords || [];
  const summary = res?.summary || { minPrice: null, maxPrice: null, modalPrice: null };
  const nearestDisplay = res?.nearestMandi?.name ? `${res.nearestMandi.name} (${res.nearestMandi.district})` : `${resolved.mandi} (${resolved.district})`;

  const statusBadge = {
    verified: 'badge-green',
    partially_verified: 'badge-amber',
    unavailable: 'badge-gray',
    search_failed: 'badge-red',
  }[res?.verificationStatus] || 'badge-gray';

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:14px">
        <div>
          <h3>${b('Live Mandi Prices – Gemini AI Intelligence', 'ಲೈವ್ ಮಂಡಿ ದರಗಳು – Gemini AI ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ')}</h3>
          <p class="muted">${b('Real-time grounded APMC mandi search via KrishiAI Central Backend.', 'KrishiAI ಕೇಂದ್ರ ಬ್ಯಾಕೆಂಡ್ ಮೂಲಕ ನೈಜ ಮಂಡಿ ದರ ಪರಿಶೀಲನೆ.')}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="btn-fetch-gemini-mandi" ${m.loading ? 'disabled' : ''}>
            <i data-lucide="sparkles"></i> ${m.loading ? b('Searching...', 'ಹುಡುಕಲಾಗುತ್ತಿದೆ...') : b('Fetch Prices with Gemini AI', 'Gemini AI ಮೂಲಕ ದರ ಪಡೆಯಿರಿ')}
          </button>
          ${res ? `<button class="btn btn-outline btn-sm" id="btn-retry-gemini-mandi" ${m.loading ? 'disabled' : ''}>${b('Fresh Retry', 'ಮತ್ತೆ ಹುಡುಕಿ')}</button>` : ''}
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>${b('Commodity', 'ಬೆಳೆ')}</label>
          <select id="gm-commodity">
            ${COMMODITY_OPTIONS.map((c) => `<option value="${esc(c)}" ${m.commodity === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${b('District', 'ಜಿಲ್ಲೆ')}</label>
          <select id="gm-district">
            ${districts.map((d) => {
              const val = d.toLowerCase().replace(/\s+/g, '_');
              const selected = m.district?.toLowerCase().replace(/\s+/g, '_') === val || m.district?.toLowerCase() === d.toLowerCase();
              return `<option value="${esc(val)}" ${selected ? 'selected' : ''}>${esc(d)}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${b('Nearest Mandi', 'ಹತ್ತಿರದ ಮಂಡಿ')}</label>
          <input type="text" id="gm-nearest-display" value="${esc(nearestDisplay)}" readonly style="background:var(--bg-canvas);font-weight:700" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>${b('Market / APMC (Optional)', 'ಮಂಡಿ / APMC (ಐಚ್ಛಿಕ)')}</label>
          <input type="text" id="gm-market" value="${esc(m.market)}" placeholder="${esc(resolved.mandi)}" />
        </div>
        <div class="form-group">
          <label>${b('Variety (Optional)', 'ತಳಿ (ಐಚ್ಛಿಕ)')}</label>
          <input type="text" id="gm-variety" value="${esc(m.variety)}" placeholder="e.g. Bunny / Hybrid / FAQ" />
        </div>
        <div class="form-group">
          <label>${b('Date (Optional)', 'ದಿನಾಂಕ (ಐಚ್ಛಿಕ)')}</label>
          <input type="date" id="gm-date" value="${esc(m.date)}" />
        </div>
        <div class="form-group">
          <label>${b('Language', 'ಭಾಷೆ')}</label>
          <select id="gm-lang">
            <option value="kn" ${m.language === 'kn' ? 'selected' : ''}>ಕನ್ನಡ</option>
            <option value="en" ${m.language === 'en' ? 'selected' : ''}>English</option>
            <option value="hi" ${m.language === 'hi' ? 'selected' : ''}>हिन्दी</option>
            <option value="ta" ${m.language === 'ta' ? 'selected' : ''}>தமிழ்</option>
            <option value="te" ${m.language === 'te' ? 'selected' : ''}>తెలుగు</option>
            <option value="mr" ${m.language === 'mr' ? 'selected' : ''}>मराठी</option>
          </select>
        </div>
      </div>

      ${m.loading ? `<div class="alert alert-warn" style="margin-bottom:12px">${b('Searching live APMC reports via Gemini Google Search grounding...', 'Gemini Google Search ಮೂಲಕ ಲೈವ್ ಮಂಡಿ ದರ ಹುಡುಕಲಾಗುತ್ತಿದೆ...')}</div>` : ''}

      ${res ? `
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;padding:10px;background:var(--bg-canvas);border-radius:10px">
          <div>
            <span class="badge ${statusBadge}">${esc(res.verificationStatus)}</span>
            ${res.cacheHit ? `<span class="badge" style="margin-left:6px">Cached</span>` : ''}
            ${res.reportedDate ? `<span class="muted" style="margin-left:8px">${b('Reported Date:', 'ವರದಿ ದಿನಾಂಕ:')} <strong class="mono">${esc(res.reportedDate)}</strong></span>` : ''}
          </div>
          <div class="muted">${b('Last Searched:', 'ಕೊನೆಯ ಹುಡುಕಾಟ:')} <span class="mono">${esc(new Date(res.searchedAt).toLocaleString())}</span></div>
        </div>
      ` : ''}

      ${res?.discrepancyNote ? `<div class="alert alert-warn" style="margin-bottom:12px"><strong>${b('Discrepancy Notice:', 'ವ್ಯತ್ಯಾಸ ಸೂಚನೆ:')}</strong> ${esc(res.discrepancyNote)}</div>` : ''}

      <div class="stats-grid" style="margin-top:10px">
        <div class="stat-card"><div class="muted">${b('Min Price', 'ಕನಿಷ್ಠ ದರ')}</div><div class="stat-value">${summary.minPrice ? `₹${Number(summary.minPrice).toLocaleString('en-IN')}` : '—'}</div></div>
        <div class="stat-card"><div class="muted">${b('Max Price', 'ಗರಿಷ್ಠ ದರ')}</div><div class="stat-value">${summary.maxPrice ? `₹${Number(summary.maxPrice).toLocaleString('en-IN')}` : '—'}</div></div>
        <div class="stat-card"><div class="muted">${b('Modal Price', 'ಮಾದರಿ ದರ')}</div><div class="stat-value">${summary.modalPrice ? `₹${Number(summary.modalPrice).toLocaleString('en-IN')}` : '—'}</div></div>
        <div class="stat-card"><div class="muted">${b('Nearest Mandi', 'ಹತ್ತಿರದ ಮಂಡಿ')}</div><div class="stat-value" style="font-size:1.05rem">${esc(res?.nearestMandi?.name || resolved.mandi)}</div></div>
      </div>

      ${res?.summaryText ? `<div style="padding:12px;background:var(--bg-canvas);border-radius:10px;margin-bottom:14px">${esc(res.summaryText)}</div>` : ''}

      ${records.length ? `
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;margin-bottom:14px">
            <thead>
              <tr style="border-bottom:1px solid var(--border);text-align:left">
                <th style="padding:8px">${b('Mandi', 'ಮಂಡಿ')}</th>
                <th style="padding:8px">${b('Variety', 'ತಳಿ')}</th>
                <th style="padding:8px">${b('Min Price', 'ಕನಿಷ್ಠ')}</th>
                <th style="padding:8px">${b('Max Price', 'ಗರಿಷ್ಠ')}</th>
                <th style="padding:8px">${b('Modal Price', 'ಮಾದರಿ')}</th>
                <th style="padding:8px">${b('Date', 'ದಿನಾಂಕ')}</th>
              </tr>
            </thead>
            <tbody>
              ${records.map((r) => `
                <tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:8px"><strong>${esc(r.mandi)}</strong><div class="muted">${esc(r.district)}</div></td>
                  <td style="padding:8px">${esc(r.variety)}</td>
                  <td style="padding:8px" class="mono">₹${Number(r.minPrice).toLocaleString('en-IN')}/${esc(r.unit)}</td>
                  <td style="padding:8px" class="mono">₹${Number(r.maxPrice).toLocaleString('en-IN')}/${esc(r.unit)}</td>
                  <td style="padding:8px" class="mono"><strong>₹${Number(r.modalPrice).toLocaleString('en-IN')}/${esc(r.unit)}</strong></td>
                  <td style="padding:8px" class="mono">${esc(r.reportedDate)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<p class="muted">${res ? b('No verified live price records found. KrishiAI does not fabricate missing prices.', 'ದೃಢೀಕೃತ ದರಗಳು ಲಭ್ಯವಿಲ್ಲ.') : b('Select commodity and district and click "Fetch Prices with Gemini AI".', 'ಬೆಳೆ ಮತ್ತು ಜಿಲ್ಲೆ ಆಯ್ಕೆಮಾಡಿ "Gemini AI ಮೂಲಕ ದರ ಪಡೆಯಿರಿ" ಒತ್ತಿರಿ.')}</p>`}

      ${(res?.sources || []).length ? `
        <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px">
          <strong>${b('Verified Sources', 'ದೃಢೀಕೃತ ಮೂಲಗಳು')}</strong>
          <ul style="margin:6px 0 0 18px">
            ${res.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join('')}
          </ul>
        </div>
      ` : ''}
    </div>
  `;
}

export function bindGeminiMandiEvents({ state, render, toast }) {
  const ensure = () => {
    if (!state.mandiSearch) {
      state.mandiSearch = {
        commodity: 'Cotton',
        district: state.user?.district || 'belagavi',
        market: '',
        variety: '',
        date: '',
        language: state.lang || 'kn',
        loading: false,
        result: null,
      };
    }
    return state.mandiSearch;
  };

  document.getElementById('gm-district')?.addEventListener('change', (e) => {
    const m = ensure();
    m.district = e.target.value;
    m.market = '';
    render();
  });

  const runSearch = async (bypassCache = false) => {
    const m = ensure();
    m.commodity = document.getElementById('gm-commodity')?.value || m.commodity;
    m.district = document.getElementById('gm-district')?.value || m.district;
    m.market = document.getElementById('gm-market')?.value.trim() || '';
    m.variety = document.getElementById('gm-variety')?.value.trim() || '';
    m.date = document.getElementById('gm-date')?.value || '';
    m.language = document.getElementById('gm-lang')?.value || state.lang || 'kn';

    const resolved = resolveMandiForDistrict(m.district, m.market);
    m.loading = true;
    render();

    try {
      const result = await apiRequest('/market-prices/gemini-search', {
        method: 'POST',
        body: {
          commodity: m.commodity,
          district: resolved.district,
          state: 'Karnataka',
          mandi: resolved.mandi,
          ...(m.variety ? { variety: m.variety } : {}),
          ...(m.date ? { date: m.date } : {}),
          language: m.language,
          ...(bypassCache ? { bypassCache: true } : {}),
        },
      });
      m.result = result;
    } catch (err) {
      toast(err.message);
    } finally {
      m.loading = false;
      render();
    }
  };

  document.getElementById('btn-fetch-gemini-mandi')?.addEventListener('click', () => runSearch(false));
  document.getElementById('btn-retry-gemini-mandi')?.addEventListener('click', () => runSearch(true));
}
