import { ENV } from '../config/env.js';

const TOKEN_KEY = 'krishiai_admin_tokens';
const state = { user: null, tab: 'overview', overview: {}, users: [], listings: [], orders: [], tickets: [], aiMonitor: {}, logs: [], callbacks: [], kyc: [], demands: [], flags: {} };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getTokens() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { return null; } }
function setTokens(t) { if (!t) localStorage.removeItem(TOKEN_KEY); else localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); }

async function api(path, opts = {}) {
  const base = (localStorage.getItem('krishiai_admin_api_url') || ENV.API_BASE_URL).replace(/\/$/, '');
  const t = getTokens();
  const res = await fetch(`${base}${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(t?.accessToken ? { Authorization: `Bearer ${t.accessToken}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function loadAll() {
  const [ov, us, li, or, tk, ai, lg, cb, ky, dm, fl] = await Promise.all([
    api('/admin/overview'), api('/admin/users'), api('/admin/listings'),
    api('/admin/orders'), api('/support/tickets'), api('/admin/ai-monitor'), api('/admin/logs'),
    api('/admin/callbacks').catch(() => ({ callbacks: [] })),
    api('/admin/kyc').catch(() => ({ submissions: [] })),
    api('/admin/demands').catch(() => ({ demands: [] })),
    api('/admin/feature-flags').catch(() => ({ flags: {} })),
  ]);
  state.overview = ov.stats || {};
  state.users = us.users || [];
  state.listings = li.listings || [];
  state.orders = or.orders || [];
  state.tickets = tk.tickets || [];
  state.aiMonitor = ai || {};
  state.logs = lg.logs || [];
  state.callbacks = cb.callbacks || [];
  state.kyc = ky.submissions || [];
  state.demands = dm.demands || [];
  state.flags = fl.flags || {};
  render();
}

function render() {
  const root = document.getElementById('root');
  if (!state.user) {
    root.innerHTML = `
      <div class="card" style="max-width:440px;margin:60px auto">
        <h2>KrishiAI Admin Console</h2>
        <p style="color:#5C675F;margin-bottom:14px">Authorized administrators only. Admin roles cannot be self-registered from the frontend.</p>
        <form id="f-login">
          <input type="email" id="a-email" placeholder="Admin email" required />
          <input type="password" id="a-pass" placeholder="Password" required />
          <button class="btn btn-primary" style="width:100%">Sign In</button>
        </form>
        <button class="btn btn-outline" id="btn-cfg" style="width:100%;margin-top:8px">Configure API Server URL</button>
      </div>`;
    document.getElementById('btn-cfg').onclick = () => {
      const u = prompt('Central API Base URL:', localStorage.getItem('krishiai_admin_api_url') || ENV.API_BASE_URL);
      if (u) localStorage.setItem('krishiai_admin_api_url', u.trim());
    };
    document.getElementById('f-login').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api('/auth/login', { method: 'POST', body: { email: document.getElementById('a-email').value, password: document.getElementById('a-pass').value } });
        if (res.user.role !== 'admin') return alert('Admin role required');
        setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
        state.user = res.user;
        await loadAll();
      } catch (err) { alert(err.message); }
    };
    return;
  }

  const s = state.overview;
  root.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;flex-wrap:wrap;gap:10px">
      <div><h1 style="margin:0">KrishiAI Admin Governance</h1><span style="color:#5C675F">${esc(state.user.email)}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${['overview', 'users', 'listings', 'demands', 'kyc', 'callbacks', 'orders', 'tickets', 'ai', 'flags', 'logs'].map((tb) => `<button class="btn ${state.tab === tb ? 'btn-primary' : 'btn-outline'}" data-tab="${tb}">${tb.toUpperCase()}</button>`).join('')}
        <button class="btn btn-danger" id="btn-out">Logout</button>
      </div>
    </div>
    <div class="grid-4">
      <div class="card"><div>Users</div><strong>${s.users || 0}</strong></div>
      <div class="card"><div>Listings</div><strong>${s.products || 0}</strong></div>
      <div class="card"><div>Orders</div><strong>${s.orders || 0}</strong></div>
      <div class="card"><div>AI Messages</div><strong>${s.aiMessages || 0}</strong></div>
    </div>
    <div class="card">
      ${state.tab === 'users' ? `<table><thead><tr><th>Name</th><th>Role</th><th>District</th><th>Status</th><th>Action</th></tr></thead><tbody>${state.users.map((u) => `<tr><td>${esc(u.fullName)}<div>${esc(u.email)}</div></td><td>${esc(u.role)}</td><td>${esc(u.district)}</td><td>${u.suspended ? 'Suspended' : u.verified ? 'Verified' : 'Pending'}</td><td><button class="btn btn-outline" data-verify="${u.id}" data-val="${!u.verified}">${u.verified ? 'Unverify' : 'Verify'}</button> <button class="btn btn-danger" data-suspend="${u.id}" data-val="${!u.suspended}">${u.suspended ? 'Restore' : 'Suspend'}</button></td></tr>`).join('')}</tbody></table>` : ''}
      ${state.tab === 'listings' ? `<table><thead><tr><th>Title</th><th>Farmer</th><th>Qty</th><th>Status</th><th>Moderate</th></tr></thead><tbody>${state.listings.map((l) => `<tr><td>${esc(l.title)}</td><td>${esc(l.farmer?.fullName)}</td><td>${l.quantity} ${l.unit}</td><td>${esc(l.status)}</td><td><button class="btn btn-outline" data-mod="${l.id}" data-st="active">Approve</button> <button class="btn btn-danger" data-mod="${l.id}" data-st="flagged">Flag</button></td></tr>`).join('')}</tbody></table>` : ''}
      ${state.tab === 'logs' ? `<table><thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th></tr></thead><tbody>${state.logs.map((lg) => `<tr><td>${new Date(lg.createdAt).toLocaleString()}</td><td>${esc(lg.admin?.email)}</td><td>${esc(lg.action)}</td><td>${esc(lg.targetId || '')}</td></tr>`).join('')}</tbody></table>` : ''}
      ${state.tab === 'overview' ? `<p>Select any tab above to verify farmers/buyers, moderate listings, monitor orders, review AI Copilot usage, or audit admin logs.</p>` : ''}
      ${state.tab === 'orders' ? `<p>Total Orders Monitored: <strong>${state.orders.length}</strong></p>` : ''}
      ${state.tab === 'tickets' ? `<p>Support Tickets: <strong>${state.tickets.length}</strong></p>` : ''}
      ${state.tab === 'ai' ? `<p>Recent Copilot Messages: <strong>${state.aiMonitor.recentMessages?.length || 0}</strong> | Feedback: <strong>${state.aiMonitor.feedback?.length || 0}</strong></p>` : ''}
      ${state.tab === 'callbacks' ? `<table><thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>District</th><th>Status</th><th>Action</th></tr></thead><tbody>${state.callbacks.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.role)}</td><td>${esc(c.district)}</td><td>${esc(c.status)}</td><td><button class="btn btn-outline" data-cb-done="${c.id}">Mark Completed</button></td></tr>`).join('') || '<tr><td colspan="6">No callback requests</td></tr>'}</tbody></table>` : ''}
      ${state.tab === 'kyc' ? `<table><thead><tr><th>Holder</th><th>Doc Type</th><th>Ref</th><th>District</th><th>Status</th><th>Review</th></tr></thead><tbody>${state.kyc.map((k) => `<tr><td>${esc(k.holderName)}</td><td>${esc(k.docType)}</td><td>${esc(k.docLast4)}</td><td>${esc(k.district)}</td><td>${esc(k.status)}</td><td><button class="btn btn-outline" data-kyc-id="${k.id}" data-kyc-st="approved">Approve</button> <button class="btn btn-danger" data-kyc-id="${k.id}" data-kyc-st="rejected">Reject</button></td></tr>`).join('') || '<tr><td colspan="6">No KYC submissions</td></tr>'}</tbody></table>` : ''}
      ${state.tab === 'demands' ? `<table><thead><tr><th>Crop</th><th>Qty</th><th>Max Price</th><th>District</th><th>Status</th></tr></thead><tbody>${state.demands.map((d) => `<tr><td>${esc(d.cropName)}</td><td>${d.quantityQtl} qtl</td><td>₹${d.maxPricePerQtl}</td><td>${esc(d.district)}</td><td>${esc(d.status)}</td></tr>`).join('') || '<tr><td colspan="5">No buyer demands</td></tr>'}</tbody></table>` : ''}
      ${state.tab === 'flags' ? `<h3>AI Kill Switches</h3><div style="display:flex;gap:8px;flex-wrap:wrap">${Object.entries(state.flags).map(([k, v]) => `<button class="btn ${v ? 'btn-primary' : 'btn-danger'}" data-flag-key="${esc(k)}" data-flag-val="${!v}">${esc(k)}: ${v ? 'ON' : 'PAUSED'}</button>`).join('')}</div>` : ''}
    </div>
  `;

  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; render(); }; });
  document.getElementById('btn-out').onclick = () => { setTokens(null); state.user = null; render(); };
  document.querySelectorAll('[data-verify]').forEach((b) => { b.onclick = async () => { await api(`/admin/users/${b.dataset.verify}/verify`, { method: 'PATCH', body: { verified: b.dataset.val === 'true' } }); await loadAll(); }; });
  document.querySelectorAll('[data-suspend]').forEach((b) => { b.onclick = async () => { await api(`/admin/users/${b.dataset.suspend}/suspend`, { method: 'PATCH', body: { suspended: b.dataset.val === 'true' } }); await loadAll(); }; });
  document.querySelectorAll('[data-mod]').forEach((b) => { b.onclick = async () => { await api(`/admin/listings/${b.dataset.mod}/status`, { method: 'PATCH', body: { status: b.dataset.st } }); await loadAll(); }; });
  document.querySelectorAll('[data-cb-done]').forEach((b) => { b.onclick = async () => { await api(`/admin/callbacks/${b.dataset.cbDone}`, { method: 'PATCH', body: { status: 'completed' } }); await loadAll(); }; });
  document.querySelectorAll('[data-kyc-id]').forEach((b) => { b.onclick = async () => { await api(`/admin/kyc/${b.dataset.kycId}`, { method: 'PATCH', body: { status: b.dataset.kycSt } }); await loadAll(); }; });
  document.querySelectorAll('[data-flag-key]').forEach((b) => { b.onclick = async () => { await api('/admin/feature-flags', { method: 'PATCH', body: { [b.dataset.flagKey]: b.dataset.flagVal === 'true' } }); await loadAll(); }; });
}

(async function init() {
  const t = getTokens();
  if (t?.accessToken) {
    try {
      const me = await api('/auth/me');
      if (me.user?.role === 'admin') { state.user = me.user; await loadAll(); return; }
    } catch { setTokens(null); }
  }
  render();
})();
