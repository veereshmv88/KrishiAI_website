import { t, b } from '../i18n.js';
import { createDoc, updateDocItem, deleteDocItem } from '../services/db.js';
import { getDistrictById } from '../data/karnataka.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderAdminView(view, ctx) {
  const { state } = ctx;
  switch (view) {
    case 'admin_dashboard': return renderAdminOverview(state);
    case 'admin_users': return renderAdminUsers(state);
    case 'admin_listings': return renderAdminListings(state);
    case 'admin_reports': return renderAdminReportsFeedback(state);
    case 'admin_schemes': return renderAdminSchemes(state);
    default: return renderAdminOverview(state);
  }
}

function renderAdminOverview(state) {
  const farmers = state.users.filter((u) => u.role === 'farmer').length;
  const buyers = state.users.filter((u) => u.role === 'buyer').length;
  const gmv = state.orders
    .filter((o) => o.status === 'accepted' || o.status === 'completed')
    .reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const openReports = state.reports.filter((r) => r.status === 'open').length;

  return `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${b('Registered Users', 'ನೋಂದಾಯಿತ ಬಳಕೆದಾರರು')}</div><div class="stat-value">${state.users.length}</div><div class="stat-meta">${farmers} Farmers • ${buyers} Buyers</div></div>
      <div class="stat-card"><div class="stat-label">${b('Crop Listings', 'ಬೆಳೆ ಪಟ್ಟಿಗಳು')}</div><div class="stat-value">${state.listings.length}</div><div class="stat-meta">${state.listings.filter((l) => l.status === 'active').length} active</div></div>
      <div class="stat-card"><div class="stat-label">${b('Confirmed Trade GMV', 'ಒಟ್ಟು ವಹಿವಾಟು')}</div><div class="stat-value">₹${gmv.toLocaleString('en-IN')}</div><div class="stat-meta">${state.orders.length} total orders</div></div>
      <div class="stat-card"><div class="stat-label">${b('Open Reports', 'ಬಾಕಿ ದೂರುಗಳು')}</div><div class="stat-value">${openReports}</div><div class="stat-meta">${state.feedback.length} feedback items</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Administrative Controls', 'ಆಡಳಿತ ನಿಯಂತ್ರಣಗಳು')}</h3></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" data-nav="admin_users">${t('nav_admin_users')}</button>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="admin_listings">${t('nav_admin_listings')}</button>
          <button type="button" class="btn btn-outline btn-sm" data-nav="admin_reports">${t('nav_admin_reports')}</button>
          <button type="button" class="btn btn-outline btn-sm" data-nav="admin_schemes">${t('nav_admin_schemes')}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-export-snapshot">${b('Export Snapshot JSON', 'ಡೇಟಾ ರಫ್ತು ಮಾಡಿ')}</button>
          <button type="button" class="btn btn-danger btn-sm" id="btn-reset-local-db">${b('Clear Local Storage Data', 'ಸ್ಥಳೀಯ ಡೇಟಾ ಅಳಿಸಿ')}</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Recent Orders Audit', 'ಇತ್ತೀಚಿನ ಆರ್ಡರ್‌ಗಳ ಪರಿಶೀಲನೆ')}</h3></div>
        ${state.orders.slice(0, 5).map((o) => `
          <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border-hairline)">
            <div><strong>${esc(o.cropName)}</strong> (${esc(o.farmerName)} → ${esc(o.buyerName)})</div>
            <span class="badge badge-gray">${esc(o.status)} • ₹${Number(o.totalAmount).toLocaleString('en-IN')}</span>
          </div>
        `).join('') || '<p class="muted">No orders yet.</p>'}
      </div>
    </div>
  `;
}

function renderAdminUsers(state) {
  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${t('nav_admin_users')} (${state.users.length})</h3></div>
      <div class="table-wrap"><table>
        <thead><tr><th>User</th><th>Role</th><th>District</th><th>Trust</th><th>Status</th><th>Controls</th></tr></thead>
        <tbody>
          ${state.users.map((u) => {
            const id = u.uid || u.id;
            return `<tr>
              <td><strong>${esc(u.name)}</strong><div class="muted">${esc(u.email)}</div></td>
              <td><span class="role-pill role-${esc(u.role)}">${esc(u.role)}</span></td>
              <td>${esc(getDistrictById(u.district).en)}</td>
              <td class="mono">${u.trustScore ? `${Number(u.trustScore).toFixed(1)} ★` : b('New', 'ಹೊಸ')}</td>
              <td>${u.suspended ? '<span class="badge badge-red">Suspended</span>' : u.verified ? '<span class="badge badge-green">Verified</span>' : '<span class="badge badge-amber">Unverified</span>'}</td>
              <td>
                <button class="btn btn-outline btn-xs" data-action="admin-verify-user" data-id="${id}">${u.verified ? 'Unverify' : 'Verify'}</button>
                ${u.role !== 'admin' ? `<button class="btn ${u.suspended ? 'btn-secondary' : 'btn-danger'} btn-xs" data-action="admin-suspend-user" data-id="${id}">${u.suspended ? 'Restore' : 'Suspend'}</button>` : ''}
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>
    </div>
  `;
}

function renderAdminListings(state) {
  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${t('nav_admin_listings')} (${state.listings.length})</h3></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Crop &amp; Quality</th><th>Farmer</th><th>District</th><th>Qty / Price</th><th>Status</th><th>Moderation</th></tr></thead>
        <tbody>
          ${state.listings.map((l) => `
            <tr>
              <td><strong>${esc(l.cropName)}</strong><div class="muted">${esc(l.quality)}</div></td>
              <td>${esc(l.farmerName)}</td>
              <td>${esc(getDistrictById(l.district).en)}</td>
              <td class="mono">${l.quantityQuintal} qtl @ ₹${l.pricePerQuintal}</td>
              <td><span class="badge ${l.status === 'active' ? 'badge-green' : l.status === 'flagged' ? 'badge-red' : 'badge-gray'}">${esc(l.status)}</span></td>
              <td>
                <button class="btn btn-outline btn-xs" data-action="admin-listing-status" data-id="${l.id}" data-status="active">Approve</button>
                <button class="btn btn-outline btn-xs" data-action="admin-listing-status" data-id="${l.id}" data-status="flagged">Flag</button>
                <button class="btn btn-danger btn-xs" data-action="admin-del-listing" data-id="${l.id}">${t('delete')}</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table></div>
    </div>
  `;
}

function renderAdminReportsFeedback(state) {
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Reports & Complaints Queue', 'ದೂರುಗಳು ಮತ್ತು ವಿವಾದಗಳು')} (${state.reports.length})</h3></div>
        ${state.reports.map((r) => `
          <div class="card" style="background:var(--bg-canvas);margin-bottom:10px">
            <div style="display:flex;justify-content:space-between">
              <strong>[${esc(r.targetType)}] ${esc(r.reason)}</strong>
              <span class="badge ${r.status === 'resolved' ? 'badge-green' : r.status === 'dismissed' ? 'badge-gray' : 'badge-amber'}">${esc(r.status)}</span>
            </div>
            <div class="muted">By ${esc(r.reporterName)} • Target: ${esc(r.targetId)}</div>
            <p style="margin:6px 0">${esc(r.details)}</p>
            ${r.status === 'open' ? `
              <div style="display:flex;gap:8px">
                <button class="btn btn-primary btn-xs" data-action="resolve-report" data-id="${r.id}" data-status="resolved">Resolve</button>
                <button class="btn btn-outline btn-xs" data-action="resolve-report" data-id="${r.id}" data-status="dismissed">Dismiss</button>
              </div>
            ` : ''}
          </div>
        `).join('') || '<p class="muted">No reports filed.</p>'}
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('AI & Platform Feedback Monitor', 'AI ಮತ್ತು ಚಾಟ್ ಪ್ರತಿಕ್ರಿಯೆ')} (${state.feedback.length})</h3></div>
        ${state.feedback.map((f) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline)">
            <div style="display:flex;justify-content:space-between">
              <span class="badge badge-blue">${esc(f.category)}</span>
              <span class="mono">${f.rating} ★</span>
            </div>
            <div class="muted" style="margin-top:4px">${esc(f.comment)}</div>
          </div>
        `).join('') || '<p class="muted">No feedback entries recorded yet.</p>'}
      </div>
    </div>
  `;
}

function renderAdminSchemes(state) {
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Add Government Scheme', 'ಹೊಸ ಸರ್ಕಾರಿ ಯೋಜನೆ ಸೇರಿಸಿ')}</h3></div>
        <form id="form-admin-scheme">
          <div class="form-group"><label>Scheme Name (English)</label><input type="text" id="sch-en" required /></div>
          <div class="form-group"><label>Scheme Name (Kannada)</label><input type="text" id="sch-kn" required /></div>
          <div class="form-row">
            <div class="form-group"><label>Authority</label><input type="text" id="sch-auth" value="Govt. of Karnataka" required /></div>
            <div class="form-group"><label>Max Land (Acres)</label><input type="number" id="sch-acres" value="10" required /></div>
          </div>
          <div class="form-group"><label>Benefit Summary</label><input type="text" id="sch-benefit" required /></div>
          <div class="form-group"><label>Official URL</label><input type="url" id="sch-url" value="https://raitamitra.karnataka.gov.in/" required /></div>
          <div class="form-group"><label>Description</label><textarea id="sch-sum" rows="2" required></textarea></div>
          <button type="submit" class="btn btn-primary">${b('Publish Scheme', 'ಯೋಜನೆ ಪ್ರಕಟಿಸಿ')}</button>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Published Schemes', 'ಪ್ರಕಟಿತ ಯೋಜನೆಗಳು')} (${state.schemes.length})</h3></div>
        ${state.schemes.map((s) => `
          <div style="padding:10px 0;border-bottom:1px solid var(--border-hairline);display:flex;justify-content:space-between;gap:8px;align-items:center">
            <div><strong>${esc(s.en)}</strong><div class="muted">${esc(s.kn)} • ${esc(s.authority)}</div></div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-xs" data-action="toggle-scheme" data-id="${s.id}">${s.active === false ? 'Enable' : 'Disable'}</button>
              <button class="btn btn-danger btn-xs" data-action="del-scheme" data-id="${s.id}">&times;</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function bindAdminEvents(root, ctx) {
  const { state, toast } = ctx;

  root.querySelector('#btn-export-snapshot')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `krishiai_snapshot_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  root.querySelector('#btn-reset-local-db')?.addEventListener('click', () => {
    localStorage.removeItem('krishiai_real_db_v2');
    location.reload();
  });

  root.querySelectorAll('[data-action="admin-verify-user"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const u = state.users.find((x) => (x.uid || x.id) === btn.dataset.id);
      if (!u) return;
      await updateDocItem('users', btn.dataset.id, { verified: !u.verified });
      toast('User verification status updated.');
    });
  });

  root.querySelectorAll('[data-action="admin-suspend-user"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const u = state.users.find((x) => (x.uid || x.id) === btn.dataset.id);
      if (!u) return;
      await updateDocItem('users', btn.dataset.id, { suspended: !u.suspended });
      toast('User suspension status updated.', 'warn');
    });
  });

  root.querySelectorAll('[data-action="admin-listing-status"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await updateDocItem('listings', btn.dataset.id, { status: btn.dataset.status });
      toast(`Listing marked ${btn.dataset.status}.`);
    });
  });

  root.querySelectorAll('[data-action="admin-del-listing"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteDocItem('listings', btn.dataset.id);
      toast('Listing removed by admin.');
    });
  });

  root.querySelectorAll('[data-action="resolve-report"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await updateDocItem('reports', btn.dataset.id, {
        status: btn.dataset.status,
        adminNote: `Reviewed by Admin on ${new Date().toLocaleDateString()}`,
      });
      toast(`Report ${btn.dataset.status}.`);
    });
  });

  root.querySelector('#form-admin-scheme')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('schemes', {
      en: root.querySelector('#sch-en').value.trim(),
      kn: root.querySelector('#sch-kn').value.trim(),
      authority: root.querySelector('#sch-auth').value.trim(),
      maxLandAcres: Number(root.querySelector('#sch-acres').value),
      benefit: root.querySelector('#sch-benefit').value.trim(),
      url: root.querySelector('#sch-url').value.trim(),
      summary: root.querySelector('#sch-sum').value.trim(),
      eligibleRoles: ['farmer'],
      eligibleCrops: ['all'],
      active: true,
    });
    toast('Government scheme published.');
  });

  root.querySelectorAll('[data-action="toggle-scheme"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const s = state.schemes.find((x) => x.id === btn.dataset.id);
      if (!s) return;
      await updateDocItem('schemes', s.id, { active: s.active === false });
    });
  });

  root.querySelectorAll('[data-action="del-scheme"]').forEach((btn) => {
    btn.addEventListener('click', () => deleteDocItem('schemes', btn.dataset.id));
  });
}
