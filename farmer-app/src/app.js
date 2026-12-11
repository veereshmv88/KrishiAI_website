import { apiRequest, getTokens, setTokens, connectSocket, disconnectSocket, askCopilot } from './services/api.js';
import { renderGeminiMandiSection, bindGeminiMandiEvents } from './services/mandiView.js';
import { ENV } from '../config/env.js';

const DISTRICTS = [
  'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar', 'Chamarajanagar',
  'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag',
  'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
  'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir',
];

const CROPS = [
  { id: 'ragi', name: 'Ragi (Finger Millet)' }, { id: 'paddy', name: 'Paddy (Rice)' },
  { id: 'maize', name: 'Maize' }, { id: 'tur', name: 'Tur Dal (Red Gram)' },
  { id: 'tomato', name: 'Tomato' }, { id: 'onion', name: 'Onion' },
  { id: 'potato', name: 'Potato' }, { id: 'sugarcane', name: 'Sugarcane' },
  { id: 'coconut', name: 'Coconut' }, { id: 'cotton', name: 'Cotton' },
];

const state = {
  user: null,
  lang: localStorage.getItem('krishiai_lang') === 'en' ? 'en' : 'kn',
  view: 'dashboard',
  farms: [],
  crops: [],
  calendar: [],
  products: [],
  requests: [],
  orders: [],
  expenses: [],
  incomeSummary: null,
  incomes: [],
  marketPrices: [],
  weather: null,
  conversations: [],
  activeConvId: null,
  activeMessages: [],
  notifications: [],
  tickets: [],
  copilotOpen: false,
  copilotConvId: null,
  copilotMessages: [],
};

const b = (en, kn) => (state.lang === 'en' ? en : kn);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function speak(txt) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(txt);
  u.lang = state.lang === 'kn' ? 'kn-IN' : 'en-IN';
  window.speechSynthesis.speak(u);
}

async function loadFarmerData() {
  if (!state.user) return;
  const [farmsRes, cropsRes, calRes, prodRes, reqRes, ordRes, expRes, incRes, mktRes, wxRes, convRes, notifRes, tktRes, demRes] = await Promise.all([
    apiRequest('/farms').catch(() => ({ farms: [] })),
    apiRequest('/crops').catch(() => ({ crops: [] })),
    apiRequest('/crops/calendar').catch(() => ({ activities: [] })),
    apiRequest('/products/mine').catch(() => ({ products: [] })),
    apiRequest('/purchase-requests').catch(() => ({ requests: [] })),
    apiRequest('/orders').catch(() => ({ orders: [] })),
    apiRequest('/expenses').catch(() => ({ expenses: [] })),
    apiRequest('/income').catch(() => ({ incomes: [], summary: null })),
    apiRequest('/market-prices').catch(() => ({ records: [] })),
    apiRequest(`/weather?district=${encodeURIComponent(state.user.district || 'mandya')}`).catch(() => ({ weather: null })),
    apiRequest('/conversations').catch(() => ({ conversations: [] })),
    apiRequest('/notifications').catch(() => ({ notifications: [] })),
    apiRequest('/support/tickets').catch(() => ({ tickets: [] })),
    apiRequest('/demands').catch(() => ({ demands: [] })),
  ]);
  state.farms = farmsRes.farms || [];
  state.crops = cropsRes.crops || [];
  state.calendar = calRes.activities || [];
  state.products = prodRes.products || [];
  state.requests = reqRes.requests || [];
  state.orders = ordRes.orders || [];
  state.expenses = expRes.expenses || [];
  state.incomes = incRes.incomes || [];
  state.incomeSummary = incRes.summary || null;
  state.marketPrices = mktRes.records || [];
  state.weather = wxRes.weather || null;
  state.conversations = convRes.conversations || [];
  state.notifications = notifRes.notifications || [];
  state.tickets = tktRes.tickets || [];
  state.demands = demRes.demands || [];
  render();
}

function renderAuth() {
  return `
    <div style="background:#fff;border-bottom:1px solid var(--border);padding:14px 28px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div><strong>ಕೃಷಿAI • KrishiAI Farmer Portal</strong><div class="muted">${b('Independent Farmer App -> Central API', 'ಸ್ವತಂತ್ರ ರೈತ ವೇದಿಕೆ -> ಕೇಂದ್ರ API')}</div></div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn btn-outline btn-sm" id="btn-lang">${state.lang === 'kn' ? 'English' : 'ಕನ್ನಡ'}</button>
        <button class="btn btn-secondary btn-sm" id="btn-api-cfg">${b('API Server URL', 'API ಸರ್ವರ್')}</button>
      </div>
    </div>
    <main class="auth-wrap">
      <div>
        <span class="badge badge-green">${b('CENTRAL POSTGRESQL + GEMINI COPILOT', 'ಕೇಂದ್ರ PostgreSQL + Gemini Copilot')}</span>
        <h1 style="font-size:2.2rem;margin:14px 0">${b('Manage your farms, expenses, crops & direct sales in one place.', 'ನಿಮ್ಮ ಜಮೀನು, ಖರ್ಚು, ಬೆಳೆಗಳು ಮತ್ತು ನೇರ ಮಾರಾಟವನ್ನು ಒಂದೇ ಕಡೆ ನಿರ್ವಹಿಸಿ.')}</h1>
        <p class="muted" style="margin-bottom:16px">${b('Connected to the shared central KrishiAI backend. Buyers see your active crop listings immediately with synchronized orders and real-time messaging.', 'ಕೇಂದ್ರ ಸರ್ವರ್‌ಗೆ ಸಂಪರ್ಕಗೊಂಡಿದೆ. ನೀವು ಪ್ರಕಟಿಸುವ ಬೆಳೆಗಳು ತಕ್ಷಣವೇ ಖರೀದಿದಾರರಿಗೆ ಕಾಣಿಸುತ್ತವೆ.')}</p>
        <img src="./assets/images/hero-indian-farmer.jpg" alt="${b('Indian farmers working in a Karnataka paddy field', 'ಕರ್ನಾಟಕದ ಹೊಲದಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತಿರುವ ರೈತರು')}" style="width:100%;height:210px;object-fit:cover;border-radius:14px;border:1px solid var(--border)" />
      </div>
      <div class="card">
        <div style="display:flex;gap:8px;margin-bottom:16px">
          <button class="btn btn-primary" style="flex:1" id="tab-login">${b('Farmer Login', 'ರೈತ ಲಾಗಿನ್')}</button>
          <button class="btn btn-outline" style="flex:1" id="tab-reg">${b('Farmer Register', 'ರೈತ ನೋಂದಣಿ')}</button>
        </div>
        <form id="form-login">
          <div class="form-group"><label>${b('Email', 'ಇಮೇಲ್')}</label><input type="email" id="l-email" required /></div>
          <div class="form-group"><label>${b('Password', 'ಪಾಸ್‌ವರ್ಡ್')}</label><input type="password" id="l-pass" required /></div>
          <button type="submit" class="btn btn-primary btn-block">${b('Sign In', 'ಲಾಗಿನ್ ಆಗಿ')}</button>
        </form>
        <form id="form-reg" class="hidden">
          <div class="form-row">
            <div class="form-group"><label>${b('Full Name', 'ಪೂರ್ಣ ಹೆಸರು')}</label><input type="text" id="r-name" required /></div>
            <div class="form-group"><label>${b('Phone', 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ')}</label><input type="tel" id="r-phone" required /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('District', 'ಜಿಲ್ಲೆ')}</label><select id="r-dist">${DISTRICTS.map((d) => `<option value="${d.toLowerCase().replace(/\s+/g, '_')}">${d}</option>`).join('')}</select></div>
            <div class="form-group"><label>${b('Taluk', 'ತಾಲೂಕು')}</label><input type="text" id="r-taluk" required value="Mandya" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('Email', 'ಇಮೇಲ್')}</label><input type="email" id="r-email" required /></div>
            <div class="form-group"><label>${b('Password (min 8 chars)', 'ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 8)')}</label><input type="password" id="r-pass" minlength="8" required /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">${b('Create Farmer Account', 'ರೈತ ಖಾತೆ ತೆರೆಯಿರಿ')}</button>
        </form>
      </div>
    </main>
  `;
}

function renderViewBody() {
  const v = state.view;
  if (v === 'dashboard') {
    const activeStock = state.products.filter((p) => p.status === 'active').reduce((s, p) => s + Number(p.quantity), 0);
    const pendingReqs = state.requests.filter((r) => r.status === 'pending' || r.status === 'negotiating').length;
    return `
      <div class="banner">
        <div>
          <h2>${b(`Namaskara, ${state.user.fullName}!`, `ನಮಸ್ಕಾರ, ${state.user.fullName} ಅವರೇ!`)}</h2>
          <p>${state.weather ? `${b('Live Weather:', 'ಹವಾಮಾನ:')} ${state.weather.tempC}°C • ${state.weather.summary} (${state.weather.humidityPct}% humidity)` : b('Manage farms, expenses, crops & marketplace listings.', 'ನಿಮ್ಮ ಜಮೀನು, ಖರ್ಚು ಮತ್ತು ಮಾರಾಟ ನಿರ್ವಹಿಸಿ.')}</p>
        </div>
        <button class="btn btn-secondary" data-nav="copilot"><i data-lucide="sparkles"></i> ${b('Ask KrishiAI Copilot', 'KrishiAI Copilot ಕೇಳಿ')}</button>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="muted">${b('My Farms', 'ನನ್ನ ಜಮೀನುಗಳು')}</div><div class="stat-value">${state.farms.length}</div></div>
        <div class="stat-card"><div class="muted">${b('Active Crops', 'ಸಕ್ರಿಯ ಬೆಳೆಗಳು')}</div><div class="stat-value">${state.crops.length}</div></div>
        <div class="stat-card"><div class="muted">${b('Available Stock', 'ಲಭ್ಯವಿರುವ ದಾಸ್ತಾನು')}</div><div class="stat-value">${activeStock} qtl</div></div>
        <div class="stat-card"><div class="muted">${b('Pending Requests', 'ಬಾಕಿ ಬೇಡಿಕೆಗಳು')}</div><div class="stat-value">${pendingReqs}</div></div>
      </div>
      <div class="grid-3">
        <div class="card"><h3>${b('Net Profit Summary', 'ನಿವ್ವಳ ಲಾಭ ಸಾರಾಂಶ')}</h3><p class="stat-value" style="margin:8px 0">₹${Number(state.incomeSummary?.netProfit || 0).toLocaleString('en-IN')}</p><p class="muted">${b('Actual Income minus Expenses', 'ನೈಜ ಆದಾಯ - ಖರ್ಚು')}</p><button class="btn btn-outline btn-sm" style="margin-top:10px" data-nav="finance">${b('Open Expenses & Income', 'ಖರ್ಚು & ಆದಾಯ')}</button></div>
        <div class="card"><h3>${b('Upcoming Farm Calendar', 'ಮುಂಬರುವ ಕೃಷಿ ಚಟುವಟಿಕೆ')}</h3><p class="muted" style="margin:8px 0">${state.calendar.filter((a) => !a.completed).length} ${b('scheduled activities', 'ಯೋಜಿತ ಕಾರ್ಯಗಳು')}</p><button class="btn btn-outline btn-sm" data-nav="crops">${b('View Calendar', 'ಕ್ಯಾಲೆಂಡರ್ ನೋಡಿ')}</button></div>
        <div class="card"><h3>${b('Market & Orders', 'ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಆರ್ಡರ್')}</h3><p class="muted" style="margin:8px 0">${state.orders.length} ${b('confirmed order(s)', 'ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳು')}</p><button class="btn btn-primary btn-sm" data-nav="marketplace">${b('Publish / Manage Crops', 'ಬೆಳೆ ಪಟ್ಟಿ ಹಾಕಿ')}</button></div>
      </div>
    `;
  }

  if (v === 'farms') {
    return `
      <div class="grid-2">
        <div class="card">
          <h3>${b('Add New Farm', 'ಹೊಸ ಜಮೀನು ಸೇರಿಸಿ')}</h3>
          <form id="form-farm" style="margin-top:12px">
            <div class="form-group"><label>${b('Farm Name', 'ಜಮೀನಿನ ಹೆಸರು')}</label><input id="f-name" required placeholder="Maddur South Plot" /></div>
            <div class="form-row">
              <div class="form-group"><label>${b('Area (Acres)', 'ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)')}</label><input type="number" step="0.1" id="f-acres" required /></div>
              <div class="form-group"><label>${b('Soil Type', 'ಮಣ್ಣಿನ ವಿಧ')}</label><input id="f-soil" placeholder="Red Loamy" /></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>${b('District', 'ಜಿಲ್ಲೆ')}</label><input id="f-dist" required value="${esc(state.user.district)}" /></div>
              <div class="form-group"><label>${b('Taluk', 'ತಾಲೂಕು')}</label><input id="f-taluk" required value="${esc(state.user.taluk)}" /></div>
            </div>
            <button class="btn btn-primary">${b('Save Farm', 'ಜಮೀನು ಉಳಿಸಿ')}</button>
          </form>
        </div>
        <div class="card">
          <h3>${b('My Farms', 'ನನ್ನ ಜಮೀನುಗಳು')} (${state.farms.length})</h3>
          ${state.farms.map((f) => `<div style="padding:10px 0;border-bottom:1px solid var(--border)"><strong>${esc(f.name)}</strong> — <span class="mono">${f.areaAcres} acres</span><div class="muted">${esc(f.district)}, ${esc(f.taluk)} • ${esc(f.soilType || '')}</div></div>`).join('') || `<p class="muted">${b('No farms added yet.', 'ಇನ್ನೂ ಜಮೀನು ಸೇರಿಸಿಲ್ಲ.')}</p>`}
        </div>
      </div>
    `;
  }

  if (v === 'crops') {
    return `
      <div class="grid-2">
        <div class="card">
          <h3>${b('Add Crop to Farm', 'ಬೆಳೆ ದಾಖಲಿಸಿ')}</h3>
          <form id="form-crop" style="margin-top:12px">
            <div class="form-group"><label>${b('Farm', 'ಜಮೀನು')}</label><select id="c-farm" required>${state.farms.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div>
            <div class="form-row">
              <div class="form-group"><label>${b('Crop', 'ಬೆಳೆ')}</label><select id="c-id">${CROPS.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
              <div class="form-group"><label>${b('Season', 'ಹಂಗಾಮು')}</label><select id="c-season"><option>Kharif</option><option>Rabi</option><option>Summer</option></select></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>${b('Sowing Date', 'ಬಿತ್ತನೆ ದಿನಾಂಕ')}</label><input type="date" id="c-date" required value="${new Date().toISOString().slice(0, 10)}" /></div>
              <div class="form-group"><label>${b('Area (Acres)', 'ವಿಸ್ತೀರ್ಣ')}</label><input type="number" step="0.1" id="c-acres" required value="1.5" /></div>
            </div>
            <button class="btn btn-primary" ${state.farms.length ? '' : 'disabled'}>${b('Add Crop', 'ಬೆಳೆ ಸೇರಿಸಿ')}</button>
          </form>
        </div>
        <div class="card">
          <h3>${b('Tracked Crops & Calendar', 'ಬೆಳೆಗಳು ಮತ್ತು ಕ್ಯಾಲೆಂಡರ್')}</h3>
          ${state.crops.map((c) => `<div style="padding:10px 0;border-bottom:1px solid var(--border)"><strong>${esc(c.cropName)}</strong> <span class="badge badge-green">${esc(c.status)}</span><div class="muted">${esc(c.farm?.name || '')} • ${c.areaAcres} acres (${esc(c.season)})</div></div>`).join('') || `<p class="muted">${b('Create a farm first, then add crops.', 'ಮೊದಲು ಜಮೀನು ಸೇರಿಸಿ ನಂತರ ಬೆಳೆ ದಾಖಲಿಸಿ.')}</p>`}
        </div>
      </div>
    `;
  }

  if (v === 'marketplace') {
    return `
      <div class="grid-2">
        <div class="card">
          <h3>${b('Publish Crop Listing', 'ಮಾರಾಟ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಿ')}</h3>
          <form id="form-prod" style="margin-top:12px">
            <div class="form-row">
              <div class="form-group"><label>${b('Crop', 'ಬೆಳೆ')}</label><select id="p-crop">${CROPS.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
              <div class="form-group"><label>${b('Quality', 'ಗುಣಮಟ್ಟ')}</label><select id="p-qual"><option>Grade A</option><option>Grade B</option><option>Organic</option></select></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>${b('Quantity (Quintals)', 'ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" step="0.5" id="p-qty" required /></div>
              <div class="form-group"><label>${b('Price (₹ / Quintal)', 'ದರ (₹/ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="p-price" required /></div>
            </div>
            <div class="form-group"><label>${b('Description', 'ವಿವರ')}</label><textarea id="p-desc" rows="2"></textarea></div>
            <button class="btn btn-primary">${b('Publish to Central Marketplace', 'ಮಾರುಕಟ್ಟೆಗೆ ಪ್ರಕಟಿಸಿ')}</button>
          </form>
        </div>
        <div class="card">
          <h3>${b('My Listings', 'ನನ್ನ ಬೆಳೆ ಪಟ್ಟಿಗಳು')} (${state.products.length})</h3>
          ${state.products.map((p) => `<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center"><div><strong>${esc(p.title)}</strong><div class="muted mono">${p.quantity} ${p.unit} @ ₹${p.pricePerUnit}</div></div><span class="badge ${p.status === 'active' ? 'badge-green' : 'badge-amber'}">${esc(p.status)}</span></div>`).join('') || `<p class="muted">${b('No listings yet.', 'ಇನ್ನೂ ಪಟ್ಟಿಗಳಿಲ್ಲ.')}</p>`}
        </div>
      </div>
    `;
  }

  if (v === 'orders') {
    return `
      <div class="card">
        <h3>${b('Buyer Purchase Requests', 'ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು')} (${state.requests.length})</h3>
        ${state.requests.map((r) => `
          <div style="padding:12px;background:var(--bg-canvas);border-radius:10px;margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div><strong>${esc(r.product?.title || '')}</strong> — ${r.quantity} ${r.unit} @ ₹${r.offeredPrice}<div class="muted">${b('Buyer:', 'ಖರೀದಿದಾರ:')} ${esc(r.buyer?.fullName || '')} ${r.message ? `• "${esc(r.message)}"` : ''}</div></div>
            <div>
              <span class="badge badge-amber">${esc(r.status)}</span>
              ${['pending', 'negotiating'].includes(r.status) ? `
                <button class="btn btn-primary btn-sm" data-accept-req="${r.id}">${b('Accept & Reserve Stock', 'ಸ್ವೀಕರಿಸಿ')}</button>
                <button class="btn btn-danger btn-sm" data-reject-req="${r.id}">${b('Reject', 'ತಿರಸ್ಕರಿಸಿ')}</button>
              ` : ''}
            </div>
          </div>
        `).join('') || `<p class="muted">${b('No purchase requests yet.', 'ಇನ್ನೂ ಬೇಡಿಕೆಗಳಿಲ್ಲ.')}</p>`}
      </div>
      <div class="card">
        <h3>${b('Confirmed Orders', 'ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳು')} (${state.orders.length})</h3>
        ${state.orders.map((o) => `
          <div style="padding:12px;background:var(--bg-canvas);border-radius:10px;margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
            <div><strong>${esc(o.items?.[0]?.productTitle || 'Order')}</strong> — ₹${Number(o.totalAmount).toLocaleString('en-IN')}<div class="muted">${b('Buyer Phone:', 'ಫೋನ್:')} ${esc(o.buyer?.phone || '')} • Stage ${o.stageIndex + 1}/8 (${esc(o.status)})</div></div>
            ${o.stageIndex < 6 ? `<button class="btn btn-secondary btn-sm" data-adv-ord="${o.id}" data-next="${o.stageIndex + 1}">${b('Advance Fulfillment Stage', 'ಮುಂದಿನ ಹಂತ')}</button>` : ''}
          </div>
        `).join('') || `<p class="muted">${b('No confirmed orders yet.', 'ಇನ್ನೂ ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ.')}</p>`}
      </div>
    `;
  }

  if (v === 'finance') {
    return `
      <div class="grid-2">
        <div class="card">
          <h3>${b('Record Farm Expense', 'ಕೃಷಿ ಖರ್ಚು ದಾಖಲಿಸಿ')}</h3>
          <form id="form-exp" style="margin-top:12px">
            <div class="form-row">
              <div class="form-group"><label>${b('Category', 'ವಿಭಾಗ')}</label><select id="e-cat"><option>Seeds</option><option>Fertilizers</option><option>Pesticides</option><option>Labour</option><option>Irrigation</option><option>Machinery</option><option>Transportation</option><option>Other</option></select></div>
              <div class="form-group"><label>${b('Amount (₹)', 'ಮೊತ್ತ (₹)')}</label><input type="number" id="e-amt" required /></div>
            </div>
            <div class="form-group"><label>${b('Date', 'ದಿನಾಂಕ')}</label><input type="date" id="e-date" required value="${new Date().toISOString().slice(0, 10)}" /></div>
            <div class="form-group"><label>${b('Description', 'ವಿವರ')}</label><input id="e-desc" /></div>
            <button class="btn btn-primary">${b('Save Expense', 'ಖರ್ಚು ಉಳಿಸಿ')}</button>
          </form>
        </div>
        <div class="card">
          <h3>${b('Record Farm Income', 'ಆದಾಯ ದಾಖಲಿಸಿ')}</h3>
          <form id="form-inc" style="margin-top:12px">
            <div class="form-row">
              <div class="form-group"><label>${b('Source', 'ಮೂಲ')}</label><input id="i-src" required placeholder="APMC Sale / Direct Buyer" /></div>
              <div class="form-group"><label>${b('Amount (₹)', 'ಮೊತ್ತ (₹)')}</label><input type="number" id="i-amt" required /></div>
            </div>
            <div class="form-group"><label>${b('Date', 'ದಿನಾಂಕ')}</label><input type="date" id="i-date" required value="${new Date().toISOString().slice(0, 10)}" /></div>
            <button class="btn btn-secondary">${b('Save Income', 'ಆದಾಯ ಉಳಿಸಿ')}</button>
          </form>
        </div>
      </div>
      <div class="card">
        <h3>${b('Deterministic Profit Summary', 'ನಿವ್ವಳ ಲಾಭ ವಿವರ')}</h3>
        <p class="mono">${b('Expenses:', 'ಒಟ್ಟು ಖರ್ಚು:')} ₹${state.incomeSummary?.totalExpenses || 0} | ${b('Actual Revenue:', 'ನೈಜ ಆದಾಯ:')} ₹${state.incomeSummary?.actualGrossRevenue || 0} | ${b('Net Profit:', 'ನಿವ್ವಳ ಲಾಭ:')} ₹${state.incomeSummary?.netProfit || 0}</p>
      </div>
    `;
  }

  if (v === 'messages') {
    return `
      <div class="grid-2">
        <div class="card">
          <h3>${b('Conversations', 'ಸಂಭಾಷಣೆಗಳು')}</h3>
          ${state.conversations.map((c) => `<button class="btn btn-outline btn-block" style="margin-top:8px;justify-content:space-between" data-open-conv="${c.id}"><span>${esc(c.buyer?.fullName || 'Buyer')} — ${esc(c.product?.title || '')}</span></button>`).join('') || `<p class="muted">${b('No conversations yet.', 'ಇನ್ನೂ ಸಂಭಾಷಣೆಗಳಿಲ್ಲ.')}</p>`}
        </div>
        <div class="card">
          <h3>${b('Messages', 'ಸಂದೇಶಗಳು')}</h3>
          <div style="max-height:280px;overflow-y:auto;margin:10px 0">${state.activeMessages.map((m) => `<div class="msg ${m.senderId === state.user.id ? 'mine' : ''}" style="margin-bottom:8px">${esc(m.body)}</div>`).join('')}</div>
          ${state.activeConvId ? `<form id="form-msg" style="display:flex;gap:8px"><input id="m-body" required placeholder="..." /><button class="btn btn-primary">${b('Send', 'ಕಳುಹಿಸಿ')}</button></form>` : ''}
        </div>
      </div>
    `;
  }

  if (v === 'mandi') {
    return renderGeminiMandiSection({ state, districts: DISTRICTS, b, esc });
  }

  if (v === 'weather') {
    const w = state.weather;
    return `
      <div class="card">
        <h3>${b('Live Weather, 7-Day Forecast & Spray Safety', 'ಲೈವ್ ಹವಾಮಾನ ಮತ್ತು ಸಿಂಪರಣೆ ಸಲಹೆ')}</h3>
        ${w?.current ? `
          <p class="mono"><strong>${w.current.tempC}°C</strong> • ${esc(w.current.summary)} • Humidity ${w.current.humidityPct}% • Wind ${w.current.windKmh} km/h</p>
          <div class="alert alert-warn" style="margin:10px 0">${esc(w.sprayAdvisory?.reason || '')}</div>
          <p><strong>${b('Tomorrow Advisory:', 'ನಾಳೆಯ ಸಲಹೆ:')}</strong> ${esc(w.tomorrowCropAdvisory || '')}</p>
        ` : `<p class="muted">${b('Connect central backend for live district weather & 7-day forecast.', 'ಲೈವ್ ಹವಾಮಾನಕ್ಕಾಗಿ ಕೇಂದ್ರ ಬ್ಯಾಕೆಂಡ್ ಸಂಪರ್ಕಿಸಿ.')}</p>`}
      </div>
    `;
  }

  if (v === 'demands') {
    return `
      <div class="card">
        <h3>${b('Open Buyer Crop Demands (Reverse Marketplace)', 'ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು')}</h3>
        ${(state.demands || []).map((d) => `<div style="padding:10px 0;border-bottom:1px solid var(--border)"><strong>${esc(d.cropName)}</strong> — ${d.quantityQtl} qtl @ max ₹${d.maxPricePerQtl}/qtl (${esc(d.district)})</div>`).join('') || `<p class="muted">${b('No open buyer demands loaded yet.', 'ಇನ್ನೂ ಬೇಡಿಕೆಗಳಿಲ್ಲ.')}</p>`}
      </div>
    `;
  }

  if (v === 'copilot') {
    return `
      <div class="card">
        <h3><i data-lucide="sparkles"></i> KRISHIAI COPILOT — ${b('Smart Agricultural Business Assistant', 'ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ವ್ಯಾಪಾರ ಸಹಾಯಕ')}</h3>
        <div class="alert alert-warn" style="margin-top:10px">${b('Powered securely by central backend Gemini integration using ONLY your authorized farm, crop, expense & order records.', 'ಕೇವಲ ನಿಮ್ಮ ಅಧಿಕೃತ ಜಮೀನು, ಬೆಳೆ ಮತ್ತು ಖರ್ಚು ಮಾಹಿತಿಯನ್ನು ಬಳಸಿ ಕೇಂದ್ರ ಸರ್ವರ್‌ನಿಂದ ಉತ್ತರ ನೀಡುತ್ತದೆ.')}</div>
        <div class="copilot-msgs" style="border:1px solid var(--border);border-radius:12px;margin-bottom:12px;min-height:260px">
          ${state.copilotMessages.map((m) => `<div class="msg ${m.sender === 'user' ? 'mine' : ''}"><div>${esc(m.content)}</div>${m.sender === 'assistant' ? `<button class="btn btn-ghost btn-sm" data-speak="${esc(m.content)}">🔊</button>` : ''}</div>`).join('') || `<p class="muted">${b('Ask Copilot to analyze your expenses, summarize orders, or write a crop listing description.', 'ನಿಮ್ಮ ಖರ್ಚು ವಿಶ್ಲೇಷಿಸಲು ಅಥವಾ ಬೆಳೆ ವಿವರ ಬರೆಯಲು Copilot ಕೇಳಿ.')}</p>`}
        </div>
        <form id="form-copilot-page" style="display:flex;gap:8px">
          <input id="cp-input-page" required placeholder="${b('Ask KrishiAI Copilot in Kannada or English...', 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕೇಳಿ...')}" />
          <button class="btn btn-primary">${b('Ask Copilot', 'ಕೇಳಿ')}</button>
        </form>
      </div>
    `;
  }

  return `<div class="card"><h3>${esc(v)}</h3><p class="muted">${b('Market Prices loaded:', 'ಮಾರುಕಟ್ಟೆ ದಾಖಲೆಗಳು:')} ${state.marketPrices.length}</p></div>`;
}

function render() {
  const root = document.getElementById('root');
  if (!state.user) {
    root.innerHTML = renderAuth();
    bindAuthEvents();
    window.lucide?.createIcons();
    return;
  }

  const navs = [
    ['dashboard', 'layout-dashboard', b('Dashboard', 'ಮುಖಪುಟ')],
    ['farms', 'sprout', b('My Farms', 'ನನ್ನ ಜಮೀನುಗಳು')],
    ['crops', 'wheat', b('Crops & Calendar', 'ಬೆಳೆಗಳು & ಕ್ಯಾಲೆಂಡರ್')],
    ['marketplace', 'store', b('Sell Crops', 'ಬೆಳೆ ಮಾರಾಟ')],
    ['mandi', 'trending-up', b('Live Mandi Prices', 'ಲೈವ್ ಮಂಡಿ ದರ')],
    ['weather', 'cloud-sun', b('Weather & Spray', 'ಹವಾಮಾನ')],
    ['demands', 'megaphone', b('Buyer Demands', 'ಬೇಡಿಕೆಗಳು')],
    ['orders', 'shopping-bag', b('Requests & Orders', 'ಬೇಡಿಕೆ & ಆರ್ಡರ್')],
    ['finance', 'wallet', b('Expenses & Profit', 'ಖರ್ಚು & ಲಾಭ')],
    ['messages', 'message-circle', b('Messages', 'ಸಂದೇಶಗಳು')],
    ['copilot', 'sparkles', 'KrishiAI Copilot'],
  ];

  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div style="padding:8px 10px 14px;border-bottom:1px solid var(--border)"><strong>ಕೃಷಿAI Farmer</strong><div class="muted">${esc(state.user.fullName)}</div></div>
        ${navs.map(([id, ic, lbl]) => `<button class="nav-item ${state.view === id ? 'active' : ''}" data-nav="${id}"><i data-lucide="${ic}"></i><span>${lbl}</span></button>`).join('')}
        <div style="margin-top:auto"><button class="btn btn-outline btn-sm btn-block" id="btn-logout">${b('Logout', 'ನಿರ್ಗಮಿಸಿ')}</button></div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <div><strong>${b('KrishiAI Farmer Portal', 'ಕೃಷಿAI ರೈತ ವೇದಿಕೆ')}</strong> <span class="muted">• ${esc(state.user.district)}</span></div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="btn btn-outline btn-sm" id="btn-listen">🔊 ${b('Listen', 'ಕೇಳಿ')}</button>
            <button class="btn btn-outline btn-sm" id="btn-lang">${state.lang === 'kn' ? 'EN' : 'ಕನ್ನಡ'}</button>
            <span class="badge badge-green">${state.notifications.filter((n) => !n.read).length} 🔔</span>
          </div>
        </header>
        <main class="main-content">${renderViewBody()}</main>
      </div>
    </div>
    <button class="copilot-fab" id="btn-fab-copilot"><i data-lucide="sparkles"></i> Copilot</button>
    <div class="copilot-drawer ${state.copilotOpen ? '' : 'hidden'}">
      <div style="padding:12px 16px;background:var(--green-900);color:#fff;display:flex;justify-content:space-between;align-items:center">
        <strong>KrishiAI Copilot</strong>
        <button id="btn-close-copilot" style="background:none;border:none;color:#fff;font-size:1.2rem;cursor:pointer">&times;</button>
      </div>
      <div class="copilot-msgs">
        ${state.copilotMessages.map((m) => `<div class="msg ${m.sender === 'user' ? 'mine' : ''}">${esc(m.content)}</div>`).join('') || `<p class="muted">${b('Ask anything about your farm, crops, or prices.', 'ನಿಮ್ಮ ಕೃಷಿ ಅಥವಾ ದರದ ಬಗ್ಗೆ ಕೇಳಿ.')}</p>`}
      </div>
      <form id="form-copilot-fab" style="padding:10px;display:flex;gap:8px;border-top:1px solid var(--border)">
        <input id="cp-input-fab" required placeholder="${b('Ask Copilot...', 'ಕೇಳಿ...')}" />
        <button class="btn btn-primary btn-sm">&rarr;</button>
      </form>
    </div>
  `;
  bindShellEvents();
  window.lucide?.createIcons();
}

function bindAuthEvents() {
  document.getElementById('btn-lang')?.addEventListener('click', () => {
    state.lang = state.lang === 'kn' ? 'en' : 'kn';
    localStorage.setItem('krishiai_lang', state.lang);
    render();
  });
  document.getElementById('btn-api-cfg')?.addEventListener('click', () => {
    const next = prompt('Enter Central Backend API Base URL:', localStorage.getItem('krishiai_api_url') || ENV.API_BASE_URL);
    if (next) localStorage.setItem('krishiai_api_url', next.trim());
  });
  document.getElementById('tab-login')?.addEventListener('click', () => {
    document.getElementById('form-login').classList.remove('hidden');
    document.getElementById('form-reg').classList.add('hidden');
  });
  document.getElementById('tab-reg')?.addEventListener('click', () => {
    document.getElementById('form-login').classList.add('hidden');
    document.getElementById('form-reg').classList.remove('hidden');
  });
  document.getElementById('form-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email: document.getElementById('l-email').value, password: document.getElementById('l-pass').value },
      });
      if (res.user.role !== 'farmer') return toast('Please use the Buyer or Admin portal for this account.');
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      state.user = res.user;
      connectSocket(() => loadFarmerData());
      await loadFarmerData();
    } catch (err) { toast(err.message); }
  });
  document.getElementById('form-reg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          role: 'farmer',
          fullName: document.getElementById('r-name').value.trim(),
          phone: document.getElementById('r-phone').value.trim(),
          district: document.getElementById('r-dist').value,
          taluk: document.getElementById('r-taluk').value.trim(),
          email: document.getElementById('r-email').value.trim(),
          password: document.getElementById('r-pass').value,
        },
      });
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      state.user = res.user;
      connectSocket(() => loadFarmerData());
      await loadFarmerData();
    } catch (err) { toast(err.message); }
  });
}

function bindShellEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => el.addEventListener('click', () => { state.view = el.dataset.nav; render(); }));
  document.getElementById('btn-lang')?.addEventListener('click', () => { state.lang = state.lang === 'kn' ? 'en' : 'kn'; localStorage.setItem('krishiai_lang', state.lang); render(); });
  document.getElementById('btn-listen')?.addEventListener('click', () => speak(document.querySelector('.main-content')?.innerText?.slice(0, 300) || ''));
  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await apiRequest('/auth/logout', { method: 'POST', body: { refreshToken: getTokens()?.refreshToken } }).catch(() => undefined);
    setTokens(null); disconnectSocket(); state.user = null; render();
  });
  document.getElementById('btn-fab-copilot')?.addEventListener('click', () => { state.copilotOpen = !state.copilotOpen; render(); });
  document.getElementById('btn-close-copilot')?.addEventListener('click', () => { state.copilotOpen = false; render(); });

  const handleCopilotSubmit = async (inputId) => {
    const el = document.getElementById(inputId);
    const promptTxt = el?.value.trim();
    if (!promptTxt) return;
    state.copilotMessages.push({ sender: 'user', content: promptTxt });
    el.value = '';
    render();
    try {
      const res = await askCopilot({ prompt: promptTxt, conversationId: state.copilotConvId, contextModule: state.view, language: state.lang });
      state.copilotConvId = res.conversationId;
      state.copilotMessages.push({ sender: 'assistant', content: res.message.content });
    } catch (err) {
      state.copilotMessages.push({ sender: 'assistant', content: err.message });
    }
    render();
  };
  document.getElementById('form-copilot-fab')?.addEventListener('submit', (e) => { e.preventDefault(); handleCopilotSubmit('cp-input-fab'); });
  document.getElementById('form-copilot-page')?.addEventListener('submit', (e) => { e.preventDefault(); handleCopilotSubmit('cp-input-page'); });
  document.querySelectorAll('[data-speak]').forEach((btn) => btn.addEventListener('click', () => speak(btn.dataset.speak)));

  document.getElementById('form-farm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/farms', { method: 'POST', body: { name: document.getElementById('f-name').value, areaAcres: Number(document.getElementById('f-acres').value), soilType: document.getElementById('f-soil').value, district: document.getElementById('f-dist').value, taluk: document.getElementById('f-taluk').value } });
      toast(b('Farm saved!', 'ಜಮೀನು ಉಳಿಸಲಾಗಿದೆ!'));
      await loadFarmerData();
    } catch (err) { toast(err.message); }
  });
  document.getElementById('form-crop')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const cid = document.getElementById('c-id').value;
      const cObj = CROPS.find((c) => c.id === cid);
      await apiRequest('/crops', { method: 'POST', body: { farmId: document.getElementById('c-farm').value, cropId: cid, cropName: cObj.name, season: document.getElementById('c-season').value, sowingDate: document.getElementById('c-date').value, areaAcres: Number(document.getElementById('c-acres').value) } });
      toast(b('Crop added!', 'ಬೆಳೆ ದಾಖಲಾಗಿದೆ!'));
      await loadFarmerData();
    } catch (err) { toast(err.message); }
  });
  document.getElementById('form-prod')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const cid = document.getElementById('p-crop').value;
      const cObj = CROPS.find((c) => c.id === cid);
      await apiRequest('/products', { method: 'POST', body: { cropId: cid, title: cObj.name, quality: document.getElementById('p-qual').value, quantity: Number(document.getElementById('p-qty').value), unit: 'quintal', pricePerUnit: Number(document.getElementById('p-price').value), district: state.user.district, taluk: state.user.taluk, description: document.getElementById('p-desc').value } });
      toast(b('Listing published!', 'ಪಟ್ಟಿ ಪ್ರಕಟವಾಗಿದೆ!'));
      await loadFarmerData();
    } catch (err) { toast(err.message); }
  });
  document.querySelectorAll('[data-accept-req]').forEach((btn) => btn.addEventListener('click', async () => {
    try { await apiRequest(`/orders/accept-request/${btn.dataset.acceptReq}`, { method: 'POST', body: { idempotencyKey: `acc_${btn.dataset.acceptReq}` } }); toast(b('Order confirmed & stock updated!', 'ಆರ್ಡರ್ ದೃಢಪಟ್ಟಿದೆ!')); await loadFarmerData(); } catch (err) { toast(err.message); }
  }));
  document.querySelectorAll('[data-reject-req]').forEach((btn) => btn.addEventListener('click', async () => {
    try { await apiRequest(`/purchase-requests/${btn.dataset.rejectReq}/reject`, { method: 'POST' }); await loadFarmerData(); } catch (err) { toast(err.message); }
  }));
  document.querySelectorAll('[data-adv-ord]').forEach((btn) => btn.addEventListener('click', async () => {
    try { await apiRequest(`/orders/${btn.dataset.advOrd}/stage`, { method: 'PATCH', body: { stageIndex: Number(btn.dataset.next) } }); await loadFarmerData(); } catch (err) { toast(err.message); }
  }));
  document.getElementById('form-exp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await apiRequest('/expenses', { method: 'POST', body: { category: document.getElementById('e-cat').value, amount: Number(document.getElementById('e-amt').value), incurredAt: document.getElementById('e-date').value, description: document.getElementById('e-desc').value } }); toast(b('Expense saved!', 'ಖರ್ಚು ಉಳಿಸಲಾಗಿದೆ!')); await loadFarmerData(); } catch (err) { toast(err.message); }
  });
  document.getElementById('form-inc')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await apiRequest('/income', { method: 'POST', body: { source: document.getElementById('i-src').value, amount: Number(document.getElementById('i-amt').value), receivedAt: document.getElementById('i-date').value, isEstimated: false } }); toast(b('Income saved!', 'ಆದಾಯ ಉಳಿಸಲಾಗಿದೆ!')); await loadFarmerData(); } catch (err) { toast(err.message); }
  });
  document.querySelectorAll('[data-open-conv]').forEach((btn) => btn.addEventListener('click', async () => {
    state.activeConvId = btn.dataset.openConv;
    const res = await apiRequest(`/conversations/${state.activeConvId}/messages`);
    state.activeMessages = res.messages || [];
    render();
  }));
  document.getElementById('form-msg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = document.getElementById('m-body').value.trim();
    if (!body) return;
    await apiRequest(`/conversations/${state.activeConvId}/messages`, { method: 'POST', body: { body } });
    const res = await apiRequest(`/conversations/${state.activeConvId}/messages`);
    state.activeMessages = res.messages || [];
    render();
  });
  bindGeminiMandiEvents({ state, render, toast });
}

(async function init() {
  const tokens = getTokens();
  if (tokens?.accessToken) {
    try {
      const me = await apiRequest('/auth/me');
      if (me.user?.role === 'farmer') {
        state.user = me.user;
        connectSocket(() => loadFarmerData());
        await loadFarmerData();
        return;
      }
    } catch { setTokens(null); }
  }
  render();
})();
