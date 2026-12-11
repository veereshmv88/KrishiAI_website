import { KARNATAKA_DISTRICTS, getDistrictById } from '../data/karnataka.js';
import { b, t, getLang, setLang } from '../i18n.js';
import { updateDocItem, setSessionUser, registerDeviceQuickLock } from '../services/db.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderProfileView(ctx) {
  const { user } = ctx;
  const dist = getDistrictById(user.district);
  const textSz = localStorage.getItem('krishiai_text_size') || 'large';
  const highContrast = localStorage.getItem('krishiai_high_contrast') === '1';

  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${t('nav_profile')}</h3>
          <span class="role-pill role-${esc(user.role)}">${esc(t(`role_${user.role}`))}</span>
        </div>
        <form id="form-profile-update">
          <div class="form-row">
            <div class="form-group"><label>${t('full_name')}</label><input type="text" id="prof-name" value="${esc(user.name)}" required /></div>
            <div class="form-group"><label>${t('farm_village_label')}</label><input type="text" id="prof-org" value="${esc(user.orgName || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>${t('district_label')}</label>
              <select id="prof-district">${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${d.id === user.district ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}</select>
            </div>
            <div class="form-group"><label>${t('taluk_label')}</label>
              <select id="prof-taluk">${dist.taluks.map((tk) => `<option value="${esc(tk)}" ${tk === user.taluk ? 'selected' : ''}>${esc(tk)}</option>`).join('')}</select>
            </div>
          </div>
          <div class="form-group"><label>${t('phone_label')}</label><input type="tel" id="prof-phone" value="${esc(user.phone || '')}" required /></div>
          <button type="submit" class="btn btn-primary">${b('Save Profile Changes', 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ')}</button>
        </form>
      </div>

      <div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">${b('Language & Accessibility Preferences', 'ಭಾಷೆ ಮತ್ತು ಸುಲಭ ಓದುವಿಕೆ')}</h3></div>
          <div class="form-group">
            <label>${b('Preferred Language', 'ಆದ್ಯತೆಯ ಭಾಷೆ')}</label>
            <div style="display:flex;gap:10px">
              <button type="button" class="btn ${getLang() === 'kn' ? 'btn-primary' : 'btn-outline'} btn-sm" data-pref-lang="kn">ಕನ್ನಡ (Kannada)</button>
              <button type="button" class="btn ${getLang() === 'en' ? 'btn-primary' : 'btn-outline'} btn-sm" data-pref-lang="en">English</button>
            </div>
          </div>
          <div class="form-group">
            <label>${b('Text Size', 'ಅಕ್ಷರ ಗಾತ್ರ')}</label>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="button" class="btn ${textSz === 'normal' ? 'btn-primary' : 'btn-outline'} btn-sm" data-pref-size="normal">${b('Normal (A)', 'ಸಾಮಾನ್ಯ (A)')}</button>
              <button type="button" class="btn ${textSz === 'large' ? 'btn-primary' : 'btn-outline'} btn-sm" data-pref-size="large">${b('Large (A+)', 'ದೊಡ್ಡದು (A+)')}</button>
              <button type="button" class="btn ${textSz === 'xlarge' ? 'btn-primary' : 'btn-outline'} btn-sm" data-pref-size="xlarge">${b('Extra Large (A++)', 'ಅತಿ ದೊಡ್ಡದು (A++)')}</button>
            </div>
          </div>
          <div class="form-group">
            <label>${b('Display Contrast', 'ಸ್ಪಷ್ಟ ಬಣ್ಣದ ವಿಧಾನ')}</label>
            <button type="button" class="btn ${highContrast ? 'btn-primary' : 'btn-outline'} btn-sm" id="btn-pref-contrast">
              ${highContrast ? b('High Contrast: ON', 'ಹೈ ಕಾಂಟ್ರಾಸ್ಟ್: ಆನ್') : b('High Contrast: OFF', 'ಹೈ ಕಾಂಟ್ರಾಸ್ಟ್: ಆಫ್')}
            </button>
          </div>
        </div>

        <div class="card" style="margin-top:16px">
          <div class="card-header">
            <h3 class="card-title">${b('Quick Unlock: Mobile + Pattern / Biometric', 'ತ್ವರಿತ ಲಾಗಿನ್: ಮೊಬೈಲ್ + ಪ್ಯಾಟರ್ನ್ / ಬಯೋಮೆಟ್ರಿಕ್')}</h3>
          </div>
          <p class="muted" style="margin-bottom:10px">${b('Set a 4+ node pattern PIN or device WebAuthn biometric passkey linked to your mobile number for quick passwordless unlock on this browser.', 'ತ್ವರಿತ ಲಾಗಿನ್‌ಗಾಗಿ ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ ಪ್ಯಾಟರ್ನ್ ಅಥವಾ ಬಯೋಮೆಟ್ರಿಕ್ ಲಾಕ್ ಸೇರಿಸಿ.')}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-primary btn-sm" id="btn-setup-pattern-lock">${b('Configure Pattern PIN', 'ಪ್ಯಾಟರ್ನ್ ಪಿನ್ ಸೇರಿಸಿ')}</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-setup-webauthn">${b('Register Biometric / Passkey', 'ಬಯೋಮೆಟ್ರಿಕ್ ಸೇರಿಸಿ')}</button>
          </div>
        </div>

        <div class="card" style="margin-top:16px">
          <div class="card-header">
            <h3 class="card-title">${b('Account Plan (Subscription-Ready)', 'ಖಾತೆಯ ಸ್ಥಿತಿ')}</h3>
            <span class="badge badge-green">${b('Active — Free Access', 'ಸಕ್ರಿಯ — ಉಚಿತ ಬಳಕೆ')}</span>
          </div>
          <p class="muted">${b('All KrishiAI marketplace, APMC market price, messaging, and AI assistance tools are currently open for farmers and buyers with no subscription fees required.', 'ರೈತರು ಮತ್ತು ಖರೀದಿದಾರರಿಗೆ ಎಲ್ಲಾ KrishiAI ಸೇವೆಗಳು ಪ್ರಸ್ತುತ ಉಚಿತವಾಗಿ ಲಭ್ಯವಿವೆ.')}</p>
        </div>
      </div>
    </div>
  `;
}

export function bindProfileEvents(root, ctx) {
  const { user, refresh, toast, applyTextSize, toggleContrast, syncLangUi } = ctx;

  const distSel = root.querySelector('#prof-district');
  const talukSel = root.querySelector('#prof-taluk');
  distSel?.addEventListener('change', () => {
    const dist = getDistrictById(distSel.value);
    talukSel.innerHTML = dist.taluks.map((tk) => `<option value="${esc(tk)}">${esc(tk)}</option>`).join('');
  });

  root.querySelector('#form-profile-update')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const patch = {
      name: root.querySelector('#prof-name').value.trim(),
      orgName: root.querySelector('#prof-org').value.trim(),
      district: distSel.value,
      taluk: talukSel.value,
      phone: root.querySelector('#prof-phone').value.trim(),
    };
    await updateDocItem('users', user.uid || user.id, patch);
    setSessionUser({ ...user, ...patch });
    toast(b('Profile updated!', 'ಖಾತೆ ವಿವರಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ!'));
    refresh();
  });

  root.querySelectorAll('[data-pref-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.prefLang);
      syncLangUi();
      refresh();
    });
  });

  root.querySelectorAll('[data-pref-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTextSize(btn.dataset.prefSize);
      refresh();
    });
  });

  root.querySelector('#btn-pref-contrast')?.addEventListener('click', () => {
    toggleContrast();
    refresh();
  });

  root.querySelector('#btn-setup-pattern-lock')?.addEventListener('click', () => {
    const seq = [];
    ctx.openModal(b('Set Pattern PIN (Tap 4+ Dots)', 'ಪ್ಯಾಟರ್ನ್ ಪಿನ್ ರಚಿಸಿ (ಕನಿಷ್ಠ 4 ಚುಕ್ಕೆಗಳು)'), `
      <p class="muted">${b(`Mobile: ${user.phone || 'Not set'}`, `ಮೊಬೈಲ್: ${user.phone || 'ಇಲ್ಲ'}`)}</p>
      <div class="pattern-pad" id="setup-pattern-pad">
        ${[1,2,3,4,5,6,7,8,9].map((n) => `<button type="button" class="pattern-node" data-node="${n}">${n}</button>`).join('')}
      </div>
      <div class="muted mono" id="setup-pattern-seq" style="text-align:center;margin-bottom:10px">Selected: —</div>
      <button type="button" class="btn btn-primary btn-block" id="btn-save-pattern">${b('Save Pattern Quick Lock', 'ಪ್ಯಾಟರ್ನ್ ಉಳಿಸಿ')}</button>
    `, (modalEl) => {
      modalEl.querySelectorAll('.pattern-node').forEach((nd) => {
        nd.addEventListener('click', () => {
          if (!seq.includes(nd.dataset.node)) {
            seq.push(nd.dataset.node);
            nd.classList.add('selected');
            modalEl.querySelector('#setup-pattern-seq').textContent = `Selected: ${seq.join('-')}`;
          }
        });
      });
      modalEl.querySelector('#btn-save-pattern').addEventListener('click', async () => {
        if (seq.length < 4) return toast(b('Tap at least 4 nodes.', 'ಕನಿಷ್ಠ 4 ಚುಕ್ಕೆಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ.'), 'warn');
        try {
          await registerDeviceQuickLock(user, { type: 'pattern', secret: seq.join('-') });
          ctx.closeModal();
          toast(b('Pattern Quick Lock enabled for your mobile number!', 'ಪ್ಯಾಟರ್ನ್ ಲಾಕ್ ಸಕ್ರಿಯಗೊಂಡಿದೆ!'));
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  });

  root.querySelector('#btn-setup-webauthn')?.addEventListener('click', async () => {
    if (!window.PublicKeyCredential) {
      return toast(b('WebAuthn Biometric Passkey is not supported by this browser. Use Pattern PIN instead.', 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಬಯೋಮೆಟ್ರಿಕ್ ಲಭ್ಯವಿಲ್ಲ — ಪ್ಯಾಟರ್ನ್ ಪಿನ್ ಬಳಸಿ.'), 'warn');
    }
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'KrishiAI Platform' },
          user: { id: new TextEncoder().encode(user.uid), name: user.email || user.phone, displayName: user.name },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
          authenticatorSelection: { userVerification: 'preferred' },
          timeout: 60000,
        },
      });
      await registerDeviceQuickLock(user, { type: 'webauthn', secret: cred.id, credentialId: cred.id });
      toast(b('Device Biometric Passkey registered!', 'ಬಯೋಮೆಟ್ರಿಕ್ ಪಾಸ್‌ಕೀ ನೋಂದಾಯಿಸಲಾಗಿದೆ!'));
    } catch (err) {
      toast(`Biometric setup skipped/unavailable: ${err.message}. You can use Pattern PIN instead.`, 'warn');
    }
  });
}

export function renderNotificationsView(ctx) {
  const { user, state } = ctx;
  const mine = (state.notifications || [])
    .filter((n) => n.userId === user.uid)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Notification Centre', 'ಸೂಚನೆಗಳ ಕೇಂದ್ರ')} (${mine.length})</h3>
        ${mine.some((n) => !n.read) ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-mark-all-read">${b('Mark All Read', 'ಎಲ್ಲ ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ')}</button>` : ''}
      </div>
      ${mine.length ? mine.map((n) => `
        <div style="padding:12px;margin-bottom:10px;border-radius:10px;border:1px solid var(--border-hairline);background:${n.read ? 'var(--bg-surface)' : 'var(--bg-tint)'};display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <strong>${esc(n.title)}</strong>
            <div class="muted">${esc(n.body)}</div>
            <div class="muted mono" style="font-size:0.75rem">${new Date(n.createdAt).toLocaleString()}</div>
          </div>
          ${n.linkView ? `<button class="btn btn-outline btn-sm" data-open-notif="${esc(n.linkView)}" data-notif-id="${esc(n.id)}">${b('Open', 'ತೆರೆಯಿರಿ')} &rarr;</button>` : ''}
        </div>
      `).join('') : `<p class="muted">${b('No notifications yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಸೂಚನೆಗಳಿಲ್ಲ.')}</p>`}
    </div>
  `;
}

export function bindNotificationEvents(root, ctx) {
  const { user, state, navigate } = ctx;
  root.querySelector('#btn-mark-all-read')?.addEventListener('click', async () => {
    const unread = (state.notifications || []).filter((n) => n.userId === user.uid && !n.read);
    for (const n of unread) {
      await updateDocItem('notifications', n.id, { read: true });
    }
  });
  root.querySelectorAll('[data-open-notif]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await updateDocItem('notifications', btn.dataset.notifId, { read: true });
      navigate(btn.dataset.openNotif);
    });
  });
}

export function renderLegalView() {
  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${t('terms_privacy')}</h3></div>
      <h4>1. ${b('Phone Privacy & Safety', 'ಫೋನ್ ಸಂಖ್ಯೆ ಗೌಪ್ಯತೆ')}</h4>
      <p class="muted" style="margin-bottom:14px">${b('Farmer and buyer mobile numbers are masked across marketplace and chat screens until a farmer explicitly accepts an order request.', 'ರೈತರು ಖರೀದಿ ಬೇಡಿಕೆಯನ್ನು ಸ್ವೀಕರಿಸುವವರೆಗೆ ರೈತ ಮತ್ತು ಖರೀದಿದಾರರ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗಳನ್ನು ಮರೆಮಾಡಲಾಗುತ್ತದೆ.')}</p>
      <h4>2. ${b('Real Market Data & Responsible AI', 'ನೈಜ ಮಾರುಕಟ್ಟೆ ದರ ಮತ್ತು ಜವಾಬ್ದಾರಿಯುತ AI')}</h4>
      <p class="muted" style="margin-bottom:14px">${b('APMC prices are retrieved via our central backend Gemini Google Search grounding service with source links and zero fabrication. AI Crop Doctor, OCR Scanner, and Quality Grader outputs are preliminary guidance only.', 'APMC ದರಗಳನ್ನು Gemini Google Search ಮೂಲಕ ಮೂಲ ಲಿಂಕ್‌ಗಳೊಂದಿಗೆ ತೋರಿಸಲಾಗುತ್ತದೆ. AI ಸಲಹೆಗಳು ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ.')}</p>
      <h4>3. ${b('Payment Prototype Policy', 'ಪಾವತಿ ಪ್ರೋಟೋಟೈಪ್ ನೀತಿ')}</h4>
      <p class="muted">${b('The checkout experience is a demonstration prototype. No real money is transferred, and real card numbers, CVV, UPI PINs, or banking passwords are never collected or stored.', 'ಪಾವತಿ ಪರದೆಯು ಕೇವಲ ಪ್ರೋಟೋಟೈಪ್ ಮಾತ್ರ. ಯಾವುದೇ ನಿಜವಾದ ಹಣ ವರ್ಗಾವಣೆಯಾಗುವುದಿಲ್ಲ.')}</p>
    </div>
  `;
}
