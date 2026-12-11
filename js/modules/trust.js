import { t, b } from '../i18n.js';
import { createDoc, updateDocItem } from '../services/db.js';
import { getDistrictById } from '../data/karnataka.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderTrustView(ctx) {
  const { user, state } = ctx;
  const farmers = state.users.filter((u) => u.role === 'farmer');
  const buyers = state.users.filter((u) => u.role === 'buyer');
  const myReports = state.reports.filter((r) => r.reporterId === user.uid);

  return `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${b('My Trust Score', 'ನನ್ನ ವಿಶ್ವಾಸಾಂಕ')}</div>
        <div class="stat-value">${user.trustScore ? `${Number(user.trustScore).toFixed(1)} ★` : b('New', 'ಹೊಸ')}</div>
        <div class="stat-meta">${user.verified ? b('Verified Account', 'ಪರಿಶೀಲಿತ ಖಾತೆ') : b('Standard Verification', 'ಸಾಮಾನ್ಯ ಖಾತೆ')}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${b('Completed Orders', 'ಪೂರ್ಣಗೊಂಡ ಆರ್ಡರ್‌ಗಳು')}</div>
        <div class="stat-value">${user.completedOrders || 0}</div>
        <div class="stat-meta">${b('Order-verified ratings only', 'ಆರ್ಡರ್ ಆಧಾರಿತ ರೇಟಿಂಗ್ ಮಾತ್ರ')}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${b('Reports Filed', 'ಸಲ್ಲಿಸಿದ ದೂರುಗಳು')}</div>
        <div class="stat-value">${myReports.length}</div>
        <div class="stat-meta">${myReports.filter((r) => r.status === 'open').length} ${b('open', 'ಬಾಕಿ')}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${b('Phone Privacy', 'ಫೋನ್ ಗೌಪ್ಯತೆ')}</div>
        <div class="stat-value">Active</div>
        <div class="stat-meta">${t('phone_masked')}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('File a Report / Trade Dispute', 'ದೂರು ಅಥವಾ ವಿವಾದ ಸಲ್ಲಿಸಿ')}</h3>
        </div>
        <form id="form-file-report">
          <div class="form-row">
            <div class="form-group">
              <label>${b('Report Category', 'ದೂರಿನ ವಿಧ')}</label>
              <select id="rep-type" required>
                <option value="dispute">Order / Trade Dispute</option>
                <option value="price">Incorrect APMC / Listing Price</option>
                <option value="user">Suspicious User Behavior</option>
                <option value="listing">Misleading Crop Listing</option>
              </select>
            </div>
            <div class="form-group">
              <label>${b('Reference (User / Order / Market)', 'ಉಲ್ಲೇಖ (ಬಳಕೆದಾರ / ಆರ್ಡರ್ / ಮಂಡಿ)')}</label>
              <input type="text" id="rep-target" required placeholder="e.g. ord_123 or Mandya APMC" />
            </div>
          </div>
          <div class="form-group">
            <label>${b('Reason Summary', 'ಕಾರಣ')}</label>
            <input type="text" id="rep-reason" required placeholder="Short summary of issue" />
          </div>
          <div class="form-group">
            <label>${b('Details', 'ವಿವರಗಳು')}</label>
            <textarea id="rep-details" rows="3" required></textarea>
          </div>
          <button type="submit" class="btn btn-primary">${b('Submit Report to Admin', 'ದೂರು ಸಲ್ಲಿಸಿ')}</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('Verified Community Directory', 'ಪರಿಶೀಲಿತ ರೈತರು ಮತ್ತು ಖರೀದಿದಾರರು')}</h3>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Role</th><th>District</th><th>Trust</th></tr></thead>
          <tbody>
            ${[...farmers, ...buyers].slice(0, 10).map((u) => `
              <tr>
                <td><strong>${esc(u.name)}</strong> ${u.verified ? '<span class="badge badge-green">✓</span>' : ''}</td>
                <td>${esc(u.role)}</td>
                <td>${esc(getDistrictById(u.district).en)}</td>
                <td class="mono">${u.trustScore ? `${Number(u.trustScore).toFixed(1)} ★` : b('New', 'ಹೊಸ')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table></div>
      </div>
    </div>

    ${myReports.length ? `
      <div class="card" style="margin-top:16px">
        <div class="card-header"><h3 class="card-title">${b('My Submitted Reports', 'ನನ್ನ ದೂರುಗಳ ಸ್ಥಿತಿ')}</h3></div>
        ${myReports.map((r) => `
          <div style="padding:10px 0;border-bottom:1px solid var(--border-hairline);display:flex;justify-content:space-between">
            <div><strong>[${esc(r.targetType)}] ${esc(r.reason)}</strong><div class="muted">${esc(r.targetId)} — ${esc(r.details)}</div>${r.adminNote ? `<div class="text-green">Admin Note: ${esc(r.adminNote)}</div>` : ''}</div>
            <span class="badge ${r.status === 'resolved' ? 'badge-green' : 'badge-amber'}">${esc(r.status)}</span>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;
}

export function bindTrustEvents(root, ctx) {
  const { user, state, toast, openModal, closeModal } = ctx;

  root.querySelector('#form-file-report')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('reports', {
      reporterId: user.uid,
      reporterName: user.name,
      targetType: root.querySelector('#rep-type').value,
      targetId: root.querySelector('#rep-target').value.trim(),
      reason: root.querySelector('#rep-reason').value.trim(),
      details: root.querySelector('#rep-details').value.trim(),
      status: 'open',
      adminNote: '',
    });
    toast(b('Report submitted to Admin moderation queue.', 'ದೂರು ನಿರ್ವಾಹಕರಿಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.'));
  });

  // Shared global triggers (Report incorrect price / Rate order)
  root.querySelectorAll('[data-action="report-price"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(b('Report Incorrect Market Price', 'ತಪ್ಪು ಮಾರುಕಟ್ಟೆ ದರ ವರದಿ ಮಾಡಿ'), `
        <form id="form-rep-price">
          <p class="muted" style="margin-bottom:10px">${esc(btn.dataset.info)}</p>
          <div class="form-group"><label>${b('Actual / Observed Reason', 'ವಿವರಣೆ')}</label><textarea id="rp-detail" rows="3" required placeholder="Specify observed APMC board price or stale data issue"></textarea></div>
          <button type="submit" class="btn btn-primary">${t('submit')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#form-rep-price').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          await createDoc('reports', {
            reporterId: user.uid,
            reporterName: user.name,
            targetType: 'price',
            targetId: btn.dataset.info,
            reason: 'Incorrect Mandi Price Reported',
            details: modalEl.querySelector('#rp-detail').value,
            status: 'open',
            adminNote: '',
          });
          closeModal();
          toast(b('Price report logged.', 'ದರ ದೂರು ದಾಖಲಾಗಿದೆ.'));
        });
      });
    });
  });

  root.querySelectorAll('[data-action="rate-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const orderId = btn.dataset.id;
      const targetId = btn.dataset.target;
      const targetUser = state.users.find((u) => u.uid === targetId);
      openModal(b('Rate Verified Trade Partner', 'ವ್ಯಾಪಾರ ರೇಟಿಂಗ್ ನೀಡಿ'), `
        <form id="form-rate-order">
          <p style="margin-bottom:10px">Partner: <strong>${esc(targetUser?.name || targetId)}</strong> (Verified Order ${esc(orderId)})</p>
          <div class="form-group"><label>${b('Star Rating', 'ರೇಟಿಂಗ್')}</label>
            <select id="rt-stars">
              <option value="5">5 ★ — Excellent Quality &amp; Reliability</option>
              <option value="4">4 ★ — Good</option>
              <option value="3">3 ★ — Satisfactory</option>
              <option value="2">2 ★ — Below Expectations</option>
              <option value="1">1 ★ — Serious Issue</option>
            </select>
          </div>
          <div class="form-group"><label>${b('Review Comment', 'ವಿಮರ್ಶೆ')}</label><textarea id="rt-note" rows="2"></textarea></div>
          <button type="submit" class="btn btn-primary">${t('submit')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#form-rate-order').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const stars = Number(modalEl.querySelector('#rt-stars').value);
          if (targetUser) {
            const count = Number(targetUser.completedOrders || 0);
            const oldScore = Number(targetUser.trustScore || 0);
            const nextScore = count > 0 ? Number(((oldScore * count + stars) / (count + 1)).toFixed(2)) : stars;
            await updateDocItem('users', targetUser.uid || targetUser.id, {
              trustScore: nextScore,
              completedOrders: count + 1,
            });
          }
          const flagPatch = user.role === 'buyer' ? { ratedByBuyer: true } : { ratedByFarmer: true };
          await updateDocItem('orders', orderId, flagPatch);
          await createDoc('feedback', {
            userId: user.uid,
            category: 'order_rating',
            targetId: orderId,
            rating: stars,
            comment: modalEl.querySelector('#rt-note').value,
          });
          closeModal();
          toast(b('Rating recorded and trust score updated!', 'ರೇಟಿಂಗ್ ಮತ್ತು ವಿಶ್ವಾಸಾಂಕ ನವೀಕರಿಸಲಾಗಿದೆ!'));
        });
      });
    });
  });
}
