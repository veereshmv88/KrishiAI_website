import { apiRequest, getTokens, setTokens, connectSocket, disconnectSocket, askCopilot } from './services/api.js';
import { renderGeminiMandiSection, bindGeminiMandiEvents } from './services/mandiView.js';
import { ENV } from '../config/env.js';

const DISTRICTS = [
  'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar', 'Chamarajanagar',
  'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag',
  'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
  'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir',
];

const state = {
  user: null,
  lang: localStorage.getItem('krishiai_lang') === 'en' ? 'en' : 'kn',
  view: 'dashboard',
  search: '',
  marketplace: [],
  suppliers: [],
  requests: [],
  orders: [],
  saved: [],
  conversations: [],
  activeConvId: null,
  activeMessages: [],
  notifications: [],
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

async function loadBuyerData() {
  if (!state.user) return;
  const qParam = state.search ? `?q=${encodeURIComponent(state.search)}` : '';
  const [mktRes, supRes, reqRes, ordRes, savRes, convRes, notifRes] = await Promise.all([
    apiRequest(`/marketplace${qParam}`).catch(() => ({ items: [] })),
    apiRequest('/users/suppliers').catch(() => ({ suppliers: [] })),
    apiRequest('/purchase-requests').catch(() => ({ requests: [] })),
    apiRequest('/orders').catch(() => ({ orders: [] })),
    apiRequest('/marketplace/saved').catch(() => ({ saved: [] })),
    apiRequest('/conversations').catch(() => ({ conversations: [] })),
    apiRequest('/notifications').catch(() => ({ notifications: [] })),
  ]);
  state.marketplace = mktRes.items || [];
  state.suppliers = supRes.suppliers || [];
  state.requests = reqRes.requests || [];
  state.orders = ordRes.orders || [];
  state.saved = savRes.saved || [];
  state.conversations = convRes.conversations || [];
  state.notifications = notifRes.notifications || [];
  render();
}

function renderAuth() {
  return `
    <div style="background:#fff;border-bottom:1px solid var(--border);padding:14px 28px;display:flex;justify-content:space-between;align-items:center">
      <div><strong>ಕೃಷಿAI • KrishiAI Buyer Portal</strong><div class="muted">${b('Independent Buyer App -> Central API', 'ಸ್ವತಂತ್ರ ಖರೀದಿದಾರ ವೇದಿಕೆ -> ಕೇಂದ್ರ API')}</div></div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-outline btn-sm" id="btn-lang">${state.lang === 'kn' ? 'EN' : 'ಕನ್ನಡ'}</button>
        <button class="btn btn-secondary btn-sm" id="btn-api-cfg">${b('API Server URL', 'API ಸರ್ವರ್')}</button>
      </div>
    </div>
    <main class="auth-wrap">
      <div>
        <span class="badge badge-green">${b('DIRECT FARM PROCUREMENT • CENTRAL POSTGRESQL', 'ನೇರ ರೈತ ಖರೀದಿ • ಕೇಂದ್ರ PostgreSQL')}</span>
        <h1 style="font-size:2.2rem;margin:14px 0">${b('Source directly from verified Karnataka farmers.', 'ಕರ್ನಾಟಕದ ರೈತರಿಂದ ನೇರವಾಗಿ ಬೆಳೆಗಳನ್ನು ಖರೀದಿಸಿ.')}</h1>
        <p class="muted" style="margin-bottom:16px">${b('Discover live farmer crop listings, negotiate prices, submit purchase requests, track 8-stage delivery, and consult KrishiAI Copilot.', 'ರೈತರ ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ಹುಡುಕಿ, ದರ ಮಾತುಕತೆ ನಡೆಸಿ, ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.')}</p>
        <img src="./assets/images/mandi-market.jpg" alt="${b('Indian agricultural produce market', 'ಭಾರತೀಯ ಕೃಷಿ ಮಾರುಕಟ್ಟೆ')}" style="width:100%;height:210px;object-fit:cover;border-radius:14px;border:1px solid var(--border)" />
      </div>
      <div class="card">
        <div style="display:flex;gap:8px;margin-bottom:16px">
          <button class="btn btn-primary" style="flex:1" id="tab-login">${b('Buyer Login', 'ಖರೀದಿದಾರ ಲಾಗಿನ್')}</button>
          <button class="btn btn-outline" style="flex:1" id="tab-reg">${b('Buyer Register', 'ಖರೀದಿದಾರ ನೋಂದಣಿ')}</button>
        </div>
        <form id="form-login">
          <div class="form-group"><label>${b('Email', 'ಇಮೇಲ್')}</label><input type="email" id="l-email" required /></div>
          <div class="form-group"><label>${b('Password', 'ಪಾಸ್‌ವರ್ಡ್')}</label><input type="password" id="l-pass" required /></div>
          <button class="btn btn-primary btn-block">${b('Sign In', 'ಲಾಗಿನ್ ಆಗಿ')}</button>
        </form>
        <form id="form-reg" class="hidden">
          <div class="form-row">
            <div class="form-group"><label>${b('Full Name / Business', 'ಹೆಸರು / ಸಂಸ್ಥೆ')}</label><input id="r-name" required /></div>
            <div class="form-group"><label>${b('Phone', 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ')}</label><input type="tel" id="r-phone" required /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('District', 'ಜಿಲ್ಲೆ')}</label><select id="r-dist">${DISTRICTS.map((d) => `<option value="${d.toLowerCase().replace(/\s+/g, '_')}">${d}</option>`).join('')}</select></div>
            <div class="form-group"><label>${b('Taluk', 'ತಾಲೂಕು')}</label><input id="r-taluk" required value="Bengaluru North" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${b('Email', 'ಇಮೇಲ್')}</label><input type="email" id="r-email" required /></div>
            <div class="form-group"><label>${b('Password (min 8)', 'ಪಾಸ್‌ವರ್ಡ್')}</label><input type="password" id="r-pass" minlength="8" required /></div>
          </div>
          <button class="btn btn-primary btn-block">${b('Create Buyer Account', 'ಖರೀದಿದಾರ ಖಾತೆ ತೆರೆಯಿರಿ')}</button>
        </form>
      </div>
    </main>
  `;
}

function renderViewBody() {
  const v = state.view;
  if (v === 'dashboard') {
    const totalVal = state.orders.reduce((s, o) => s + Number(o.totalAmount), 0);
    return `
      <div class="banner">
        <div><h2>${b(`Welcome, ${state.user.fullName}`, `ಸ್ವಾಗತ, ${state.user.fullName}`)}</h2><p>${b('Discover fresh Karnataka farm lots and manage procurement centrally.', 'ಕರ್ನಾಟಕದ ರೈತರಿಂದ ನೇರವಾಗಿ ಬೆಳೆಗಳನ್ನು ಖರೀದಿಸಿ.')}</p></div>
        <button class="btn btn-secondary" data-nav="marketplace">${b('Browse Marketplace', 'ಮಾರುಕಟ್ಟೆ ನೋಡಿ')}</button>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="muted">${b('Active Marketplace Lots', 'ಲಭ್ಯ ಬೆಳೆಗಳು')}</div><div class="stat-value">${state.marketplace.length}</div></div>
        <div class="stat-card"><div class="muted">${b('Purchase Requests', 'ಖರೀದಿ ವಿನಂತಿಗಳು')}</div><div class="stat-value">${state.requests.length}</div></div>
        <div class="stat-card"><div class="muted">${b('Confirmed Orders', 'ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳು')}</div><div class="stat-value">${state.orders.length}</div></div>
        <div class="stat-card"><div class="muted">${b('Total Order Value', 'ಒಟ್ಟು ಖರೀದಿ ಮೌಲ್ಯ')}</div><div class="stat-value">₹${totalVal.toLocaleString('en-IN')}</div></div>
      </div>
    `;
  }

  if (v === 'marketplace') {
    return `
      <div class="card" style="display:flex;gap:10px;align-items:center">
        <input id="mkt-q" value="${esc(state.search)}" placeholder="${b('Search crop, variety, district...', 'ಬೆಳೆ ಅಥವಾ ಜಿಲ್ಲೆ ಹುಡುಕಿ...')}" />
        <button class="btn btn-primary" id="btn-mkt-search">${b('Search', 'ಹುಡುಕಿ')}</button>
      </div>
      <div class="grid-3">
        ${state.marketplace.map((p) => {
          const imgUrl = p.images?.[0]?.url || `./assets/images/${encodeURIComponent(p.cropId || 'paddy')}.jpg`;
          return `
          <div class="card" style="padding:0;overflow:hidden">
            <img src="${esc(imgUrl)}" alt="${esc(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='./assets/images/paddy.jpg';" style="width:100%;height:165px;object-fit:cover;display:block" />
            <div style="padding:16px 18px">
              <span class="badge badge-green">${esc(p.quality)}</span>
              <h3 style="margin:8px 0">${esc(p.title)}</h3>
              <p class="mono" style="font-size:1.5rem;font-weight:700;letter-spacing:-0.015em;color:var(--green-900)">₹${p.pricePerUnit} / ${esc(p.unit)}</p>
              <p class="muted">${p.quantity} ${esc(p.unit)} • ${esc(p.district)}, ${esc(p.taluk)}</p>
              <p class="muted">${b('Farmer:', 'ರೈತ:')} ${esc(p.farmer?.fullName || '')}</p>
              <div style="display:flex;gap:8px;margin-top:12px">
                <button class="btn btn-primary btn-sm" style="flex:1" data-req-prod="${p.id}">${b('Request Purchase', 'ಖರೀದಿಗೆ ವಿನಂತಿಸಿ')}</button>
                <button class="btn btn-outline btn-sm" data-save-prod="${p.id}" aria-label="Save"><i data-lucide="heart"></i></button>
                <button class="btn btn-secondary btn-sm" data-chat-prod="${p.id}" aria-label="Chat"><i data-lucide="message-circle"></i></button>
              </div>
            </div>
          </div>`;
        }).join('') || `<div class="card"><p class="muted">${b('No active crop listings found.', 'ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿಗಳಿಲ್ಲ.')}</p></div>`}
      </div>
    `;
  }

  if (v === 'suppliers') {
    return `
      <div class="grid-3">
        ${state.suppliers.map((s) => `
          <div class="card">
            <h3>${esc(s.fullName)}</h3>
            <p class="muted">${esc(s.district)}, ${esc(s.taluk)}</p>
            <p class="muted">${s.products?.length || 0} active listing(s) • ${s.trustScore ? `${s.trustScore} ★` : 'New'}</p>
          </div>
        `).join('') || `<p class="muted">${b('No suppliers registered yet.', 'ಇನ್ನೂ ರೈತರು ನೋಂದಾಯಿಸಿಲ್ಲ.')}</p>`}
      </div>
    `;
  }

  if (v === 'orders') {
    return `
      <div class="card">
        <h3>${b('Purchase Requests', 'ಖರೀದಿ ವಿನಂತಿಗಳು')} (${state.requests.length})</h3>
        ${state.requests.map((r) => `<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between"><span><strong>${esc(r.product?.title || '')}</strong> (${r.quantity} ${r.unit} @ ₹${r.offeredPrice})</span><span class="badge badge-amber">${esc(r.status)}</span></div>`).join('') || `<p class="muted">${b('No requests yet.', 'ಇನ್ನೂ ವಿನಂತಿಗಳಿಲ್ಲ.')}</p>`}
      </div>
      <div class="card">
        <h3>${b('Confirmed Orders & Demo Payment Prototype', 'ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಡೆಮೊ ಪಾವತಿ')} (${state.orders.length})</h3>
        ${state.orders.map((o) => `
          <div style="padding:12px;background:var(--bg-canvas);border-radius:10px;margin-top:10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px">
            <div>
              <strong>${esc(o.items?.[0]?.productTitle || 'Order')}</strong> — ₹${Number(o.totalAmount).toLocaleString('en-IN')}
              <div class="muted">${b('Farmer Phone:', 'ರೈತರ ಫೋನ್:')} ${esc(o.farmer?.phone || '')} • Stage ${o.stageIndex + 1}/8 (${esc(o.status)})</div>
              ${o.demoTxnRef ? `<div class="muted mono">DEMO TRANSACTION – NO REAL MONEY TRANSFERRED (${esc(o.paymentStatus)} • ${esc(o.demoTxnRef)})</div>` : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" data-pay-ord="${o.id}">${b('Demo Payment Prototype', 'ಡೆಮೊ ಪಾವತಿ')}</button>
              ${o.stageIndex === 6 ? `<button class="btn btn-secondary btn-sm" data-complete-ord="${o.id}">${b('Confirm Delivery', 'ಪೂರ್ಣಗೊಳಿಸಿ')}</button>` : ''}
            </div>
          </div>
        `).join('') || `<p class="muted">${b('No confirmed orders yet.', 'ಇನ್ನೂ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ.')}</p>`}
      </div>
    `;
  }

  if (v === 'mandi') {
    return renderGeminiMandiSection({ state, districts: DISTRICTS, b, esc });
  }

  if (v === 'demands') {
    return `
      <div class="card">
        <h3>${b('Post Buyer Crop Demand (Reverse Marketplace)', 'ಬೆಳೆ ಬೇಡಿಕೆ ಪ್ರಕಟಿಸಿ')}</h3>
        <form id="form-buyer-demand" style="margin-top:10px">
          <div class="form-row">
            <div class="form-group"><label>Crop</label><input id="bd-crop" required placeholder="Cotton / Ragi" /></div>
            <div class="form-group"><label>Qty (Qtl)</label><input type="number" id="bd-qty" required value="25" /></div>
            <div class="form-group"><label>Max ₹/Qtl</label><input type="number" id="bd-price" required value="4500" /></div>
          </div>
          <button class="btn btn-primary btn-sm">${b('Publish Demand', 'ಪ್ರಕಟಿಸಿ')}</button>
        </form>
      </div>
    `;
  }

  if (v === 'copilot') {
    return `
      <div class="card">
        <h3>KRISHIAI COPILOT — ${b('Buyer Procurement Assistant', 'ಖರೀದಿ ವ್ಯಾಪಾರ ಸಹಾಯಕ')}</h3>
        <div class="copilot-msgs" style="border:1px solid var(--border);border-radius:12px;margin:12px 0;min-height:240px">
          ${state.copilotMessages.map((m) => `<div class="msg ${m.sender === 'user' ? 'mine' : ''}">${esc(m.content)}</div>`).join('') || `<p class="muted">${b('Ask Copilot to compare listings, summarize your orders, or explain prices.', 'ಬೆಳೆ ದರಗಳನ್ನು ಹೋಲಿಸಲು ಅಥವಾ ಆರ್ಡರ್ ವಿವರ ಪಡೆಯಲು ಕೇಳಿ.')}</p>`}
        </div>
        <form id="form-copilot-page" style="display:flex;gap:8px"><input id="cp-input-page" required placeholder="..." /><button class="btn btn-primary">${b('Ask Copilot', 'ಕೇಳಿ')}</button></form>
      </div>
    `;
  }

  return `<div class="card"><h3>${esc(v)}</h3><p class="muted">${state.saved.length} saved item(s) • ${state.conversations.length} conversation(s)</p></div>`;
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
    ['marketplace', 'store', b('Explore Crops', 'ಬೆಳೆಗಳನ್ನು ನೋಡಿ')],
    ['mandi', 'trending-up', b('Live Mandi Prices', 'ಲೈವ್ ಮಂಡಿ ದರ')],
    ['demands', 'megaphone', b('Post Demand', 'ಬೇಡಿಕೆ')],
    ['suppliers', 'users', b('Find Farmers', 'ರೈತರನ್ನು ಹುಡುಕಿ')],
    ['orders', 'shopping-bag', b('Requests & Orders', 'ಆರ್ಡರ್‌ಗಳು')],
    ['copilot', 'sparkles', 'KrishiAI Copilot'],
  ];
  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div style="padding:8px 10px 14px;border-bottom:1px solid var(--border)"><strong>ಕೃಷಿAI Buyer</strong><div class="muted">${esc(state.user.fullName)}</div></div>
        ${navs.map(([id, ic, lbl]) => `<button class="nav-item ${state.view === id ? 'active' : ''}" data-nav="${id}"><i data-lucide="${ic}"></i><span>${lbl}</span></button>`).join('')}
        <div style="margin-top:auto"><button class="btn btn-outline btn-sm btn-block" id="btn-logout">${b('Logout', 'ನಿರ್ಗಮಿಸಿ')}</button></div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <div><strong>${b('KrishiAI Buyer Portal', 'ಕೃಷಿAI ಖರೀದಿದಾರ ವೇದಿಕೆ')}</strong></div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="btn btn-outline btn-sm" id="btn-lang">${state.lang === 'kn' ? 'EN' : 'ಕನ್ನಡ'}</button>
            <span class="badge badge-green">${state.notifications.filter((n) => !n.read).length} 🔔</span>
          </div>
        </header>
        <main class="main-content">${renderViewBody()}</main>
      </div>
    </div>
    <button class="copilot-fab" id="btn-fab-copilot"><i data-lucide="sparkles"></i> Copilot</button>
    <div class="copilot-drawer ${state.copilotOpen ? '' : 'hidden'}">
      <div style="padding:12px 16px;background:var(--green-900);color:#fff;display:flex;justify-content:space-between"><strong>KrishiAI Copilot</strong><button id="btn-close-copilot" style="background:none;border:none;color:#fff;cursor:pointer">&times;</button></div>
      <div class="copilot-msgs">${state.copilotMessages.map((m) => `<div class="msg ${m.sender === 'user' ? 'mine' : ''}">${esc(m.content)}</div>`).join('')}</div>
      <form id="form-copilot-fab" style="padding:10px;display:flex;gap:8px;border-top:1px solid var(--border)"><input id="cp-input-fab" required placeholder="..." /><button class="btn btn-primary btn-sm">&rarr;</button></form>
    </div>
  `;
  bindShellEvents();
  window.lucide?.createIcons();
}

function bindAuthEvents() {
  document.getElementById('btn-lang')?.addEventListener('click', () => { state.lang = state.lang === 'kn' ? 'en' : 'kn'; localStorage.setItem('krishiai_lang', state.lang); render(); });
  document.getElementById('btn-api-cfg')?.addEventListener('click', () => { const n = prompt('API Base URL:', localStorage.getItem('krishiai_buyer_api_url') || ENV.API_BASE_URL); if (n) localStorage.setItem('krishiai_buyer_api_url', n.trim()); });
  document.getElementById('tab-login')?.addEventListener('click', () => { document.getElementById('form-login').classList.remove('hidden'); document.getElementById('form-reg').classList.add('hidden'); });
  document.getElementById('tab-reg')?.addEventListener('click', () => { document.getElementById('form-login').classList.add('hidden'); document.getElementById('form-reg').classList.remove('hidden'); });
  document.getElementById('form-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/auth/login', { method: 'POST', body: { email: document.getElementById('l-email').value, password: document.getElementById('l-pass').value } });
      if (res.user.role !== 'buyer') return toast('Please use the Farmer or Admin portal for this account.');
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      state.user = res.user; connectSocket(() => loadBuyerData()); await loadBuyerData();
    } catch (err) { toast(err.message); }
  });
  document.getElementById('form-reg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/auth/register', { method: 'POST', body: { role: 'buyer', fullName: document.getElementById('r-name').value.trim(), phone: document.getElementById('r-phone').value.trim(), district: document.getElementById('r-dist').value, taluk: document.getElementById('r-taluk').value.trim(), email: document.getElementById('r-email').value.trim(), password: document.getElementById('r-pass').value } });
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      state.user = res.user; connectSocket(() => loadBuyerData()); await loadBuyerData();
    } catch (err) { toast(err.message); }
  });
}

function bindShellEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => el.addEventListener('click', () => { state.view = el.dataset.nav; render(); }));
  document.getElementById('btn-lang')?.addEventListener('click', () => { state.lang = state.lang === 'kn' ? 'en' : 'kn'; localStorage.setItem('krishiai_lang', state.lang); render(); });
  document.getElementById('btn-logout')?.addEventListener('click', async () => { await apiRequest('/auth/logout', { method: 'POST', body: { refreshToken: getTokens()?.refreshToken } }).catch(() => undefined); setTokens(null); disconnectSocket(); state.user = null; render(); });
  document.getElementById('btn-fab-copilot')?.addEventListener('click', () => { state.copilotOpen = !state.copilotOpen; render(); });
  document.getElementById('btn-close-copilot')?.addEventListener('click', () => { state.copilotOpen = false; render(); });

  const handleCp = async (id) => {
    const el = document.getElementById(id); const p = el?.value.trim(); if (!p) return;
    state.copilotMessages.push({ sender: 'user', content: p }); el.value = ''; render();
    try { const res = await askCopilot({ prompt: p, conversationId: state.copilotConvId, contextModule: state.view, language: state.lang }); state.copilotConvId = res.conversationId; state.copilotMessages.push({ sender: 'assistant', content: res.message.content }); } catch (err) { state.copilotMessages.push({ sender: 'assistant', content: err.message }); }
    render();
  };
  document.getElementById('form-copilot-fab')?.addEventListener('submit', (e) => { e.preventDefault(); handleCp('cp-input-fab'); });
  document.getElementById('form-copilot-page')?.addEventListener('submit', (e) => { e.preventDefault(); handleCp('cp-input-page'); });

  document.getElementById('btn-mkt-search')?.addEventListener('click', () => { state.search = document.getElementById('mkt-q').value.trim(); loadBuyerData(); });
  document.querySelectorAll('[data-req-prod]').forEach((btn) => btn.addEventListener('click', async () => {
    const p = state.marketplace.find((x) => x.id === btn.dataset.reqProd); if (!p) return;
    const qty = Number(prompt(`Quantity (${p.unit}, max ${p.quantity}):`, String(Math.min(5, Number(p.quantity)))));
    const price = Number(prompt(`Offered price (₹/${p.unit}):`, String(p.pricePerUnit)));
    if (!qty || !price) return;
    try { await apiRequest('/purchase-requests', { method: 'POST', body: { productId: p.id, quantity: qty, offeredPrice: price, idempotencyKey: `req_${p.id}_${Date.now()}` } }); toast('Purchase request sent!'); await loadBuyerData(); } catch (err) { toast(err.message); }
  }));
  document.querySelectorAll('[data-save-prod]').forEach((btn) => btn.addEventListener('click', async () => { await apiRequest(`/marketplace/saved/${btn.dataset.saveProd}`, { method: 'POST' }); toast('Wishlist updated'); await loadBuyerData(); }));
  document.querySelectorAll('[data-pay-ord]').forEach((btn) => btn.addEventListener('click', async () => {
    const method = prompt('Prototype Payment Method (Cash on Delivery / UPI / Google Pay / PhonePe / Paytm / BHIM / Debit Card / Credit Card / Net Banking / Wallet):', 'UPI');
    if (!method) return;
    const res = await apiRequest(`/orders/${btn.dataset.payOrd}/demo-payment`, { method: 'POST', body: { paymentMethod: method, paymentStatus: method.toLowerCase().includes('cash') ? 'Cash Payment Pending' : 'Demo Payment Successful' } });
    toast(res.notice);
    await loadBuyerData();
  }));
  document.querySelectorAll('[data-complete-ord]').forEach((btn) => btn.addEventListener('click', async () => { await apiRequest(`/orders/${btn.dataset.completeOrd}/stage`, { method: 'PATCH', body: { stageIndex: 7 } }); await loadBuyerData(); }));
  document.getElementById('form-buyer-demand')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const cname = document.getElementById('bd-crop').value.trim();
      await apiRequest('/demands', { method: 'POST', body: { cropId: cname.toLowerCase(), cropName: cname, quantityQtl: Number(document.getElementById('bd-qty').value), maxPricePerQtl: Number(document.getElementById('bd-price').value), district: state.user.district } });
      toast(b('Demand published to farmers!', 'ಬೇಡಿಕೆ ಪ್ರಕಟವಾಗಿದೆ!'));
    } catch (err) { toast(err.message); }
  });
  bindGeminiMandiEvents({ state, render, toast });
}

(async function init() {
  const tokens = getTokens();
  if (tokens?.accessToken) {
    try {
      const me = await apiRequest('/auth/me');
      if (me.user?.role === 'buyer') { state.user = me.user; connectSocket(() => loadBuyerData()); await loadBuyerData(); return; }
    } catch { setTokens(null); }
  }
  render();
})();
