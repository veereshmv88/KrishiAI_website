import { loadConfig, saveConfig } from './config.js';
import { KARNATAKA_DISTRICTS, getDistrictById } from './data/karnataka.js';
import { AGRI_IMAGES, icon, refreshLucideIcons } from './data/media.js';
import { getLang, setLang, applyStaticTranslations, t, b } from './i18n.js';
import {
  initDatabaseLayer,
  isFirebaseActive,
  getSessionUser,
  setSessionUser,
  loginUser,
  registerUser,
  logoutUser,
  subscribeCollection,
} from './services/db.js';
import { speakText } from './services/ai.js';
import { renderFarmerView, bindFarmerEvents } from './modules/farmer.js';
import { renderBuyerView, bindBuyerEvents } from './modules/buyer.js';
import { renderChatView, bindChatEvents, ensureChatThread, getUnreadCountForUser, flushOfflineMessages } from './modules/chat.js';
import { renderTrustView, bindTrustEvents } from './modules/trust.js';
import { renderAdminView, bindAdminEvents } from './modules/admin.js';
import { openCheckoutModal } from './modules/checkout.js';
import { renderHelpCentreView, bindHelpEvents, getContextualHelpText } from './modules/help.js';
import { renderProfileView, bindProfileEvents, renderNotificationsView, bindNotificationEvents, renderLegalView } from './modules/account.js';

const appState = {
  user: null,
  currentView: 'farmer_dashboard',
  unsubs: [],
  collections: {
    users: [],
    listings: [],
    orders: [],
    chats: [],
    messages: [],
    scans: [],
    reports: [],
    feedback: [],
    schemes: [],
    farmLogs: [],
    wishlist: [],
    notifications: [],
  },
};

const NAV_BY_ROLE = {
  farmer: [
    { section: 'nav_section_core' },
    { id: 'farmer_dashboard', key: 'nav_dashboard', ic: 'home' },
    { id: 'sell_crops', key: 'nav_sell_crops', ic: 'plus-circle' },
    { id: 'my_listings', key: 'nav_my_listings', ic: 'package' },
    { id: 'buyer_requests', key: 'nav_buyer_requests', ic: 'inbox' },
    { id: 'farmer_orders', key: 'nav_farmer_orders', ic: 'truck' },
    { section: 'nav_section_ai' },
    { id: 'mandi_prices', key: 'nav_mandi_prices', ic: 'trending-up' },
    { id: 'disease_scanner', key: 'nav_disease_scanner', ic: 'scan-line' },
    { id: 'crop_wizard', key: 'nav_crop_wizard', ic: 'sprout' },
    { id: 'voice_assistant', key: 'nav_voice_assistant', ic: 'mic' },
    { section: 'nav_section_services' },
    { id: 'schemes', key: 'nav_schemes', ic: 'landmark' },
    { id: 'agri_shops', key: 'nav_agri_shops', ic: 'map-pin' },
    { id: 'land_records', key: 'nav_land_records', ic: 'file-text' },
    { id: 'farm_mgmt', key: 'nav_farm_mgmt', ic: 'notebook-pen' },
    { section: 'nav_section_comm' },
    { id: 'chat', key: 'nav_chat', ic: 'message-square' },
    { id: 'trust', key: 'nav_trust', ic: 'shield-check' },
    { id: 'profile', key: 'nav_profile', ic: 'user-cog' },
    { id: 'help', key: 'nav_help', ic: 'help-circle' },
    { id: 'legal', key: 'nav_legal', ic: 'scale' },
  ],
  buyer: [
    { section: 'nav_section_core' },
    { id: 'buyer_dashboard', key: 'nav_dashboard', ic: 'home' },
    { id: 'marketplace', key: 'nav_marketplace', ic: 'store' },
    { id: 'best_deals', key: 'nav_best_deals', ic: 'badge-percent' },
    { id: 'orders', key: 'nav_orders', ic: 'truck' },
    { id: 'bulk_procurement', key: 'nav_bulk_procurement', ic: 'layers' },
    { id: 'wishlist', key: 'nav_wishlist', ic: 'heart' },
    { id: 'find_farmers', key: 'nav_find_farmers', ic: 'users' },
    { section: 'nav_section_ai' },
    { id: 'mandi_prices', key: 'nav_mandi_prices', ic: 'trending-up' },
    { id: 'analytics', key: 'nav_analytics', ic: 'bar-chart-3' },
    { id: 'price_forecast', key: 'nav_price_forecast', ic: 'line-chart' },
    { id: 'purchase_history', key: 'nav_farmer_orders', ic: 'history' },
    { section: 'nav_section_comm' },
    { id: 'chat', key: 'nav_chat', ic: 'message-square' },
    { id: 'trust', key: 'nav_trust', ic: 'shield-check' },
    { id: 'profile', key: 'nav_profile', ic: 'user-cog' },
    { id: 'help', key: 'nav_help', ic: 'help-circle' },
    { id: 'legal', key: 'nav_legal', ic: 'scale' },
  ],
  admin: [
    { section: 'nav_section_core' },
    { id: 'admin_dashboard', key: 'nav_dashboard', ic: 'layout-grid' },
    { id: 'admin_users', key: 'nav_admin_users', ic: 'users' },
    { id: 'admin_listings', key: 'nav_admin_listings', ic: 'package-check' },
    { id: 'admin_reports', key: 'nav_admin_reports', ic: 'flag' },
    { id: 'admin_schemes', key: 'nav_admin_schemes', ic: 'landmark' },
    { section: 'nav_section_comm' },
    { id: 'trust', key: 'nav_trust', ic: 'shield-check' },
    { id: 'profile', key: 'nav_profile', ic: 'user-cog' },
    { id: 'help', key: 'nav_help', ic: 'help-circle' },
    { id: 'legal', key: 'nav_legal', ic: 'scale' },
  ],
};

function defaultViewForRole(role) {
  if (role === 'buyer') return 'buyer_dashboard';
  if (role === 'admin') return 'admin_dashboard';
  return 'farmer_dashboard';
}

function toast(msg, type = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function openModal(title, bodyHtml, onReady) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-dialog">
      <div class="modal-header">
        <h3>${title}</h3>
        <button type="button" class="icon-btn" id="btn-modal-close" aria-label="Close modal">&times;</button>
      </div>
      <div>${bodyHtml}</div>
    </div>
  `;
  root.classList.remove('hidden');
  root.querySelector('#btn-modal-close').addEventListener('click', closeModal);
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  onReady?.(root.querySelector('.modal-dialog'));
  refreshLucideIcons();
}

function closeModal() {
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.innerHTML = '';
}

function openConfigModal() {
  const cfg = loadConfig();
  openModal(t('api_setup'), `
    <form id="form-api-config">
      <div class="alert alert-info" style="margin-bottom:12px">
        <span>${b('Live Mandi Prices and AI Services run securely through your KrishiAI Central Backend Server. Gemini API keys stay exclusively on the backend.', 'ಲೈವ್ ಮಂಡಿ ದರಗಳು ಮತ್ತು AI ಸೇವೆಗಳು ನಿಮ್ಮ KrishiAI ಕೇಂದ್ರ ಬ್ಯಾಕೆಂಡ್ ಸರ್ವರ್ ಮೂಲಕ ಸುರಕ್ಷಿತವಾಗಿ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ.')}</span>
      </div>
      <div class="form-group">
        <label>${b('KrishiAI Central Backend URL', 'KrishiAI ಕೇಂದ್ರ ಬ್ಯಾಕೆಂಡ್ URL')}</label>
        <input type="url" id="cfg-backend-url" value="${cfg.backendApiUrl || 'http://localhost:4000/api/v1'}" placeholder="http://localhost:4000/api/v1" required />
      </div>
      <hr style="border:none;border-top:1px solid var(--border-hairline);margin:14px 0" />
      <label>${b('Optional Firebase Sync Config', 'ಐಚ್ಛಿಕ Firebase ಸಿಂಕ್ ಸೆಟ್ಟಿಂಗ್')}</label>
      <div class="form-row">
        <div class="form-group"><label>apiKey</label><input type="text" id="fb-apiKey" value="${cfg.firebase?.apiKey || ''}" /></div>
        <div class="form-group"><label>authDomain</label><input type="text" id="fb-authDomain" value="${cfg.firebase?.authDomain || ''}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>projectId</label><input type="text" id="fb-projectId" value="${cfg.firebase?.projectId || ''}" /></div>
        <div class="form-group"><label>storageBucket</label><input type="text" id="fb-storageBucket" value="${cfg.firebase?.storageBucket || ''}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>messagingSenderId</label><input type="text" id="fb-sender" value="${cfg.firebase?.messagingSenderId || ''}" /></div>
        <div class="form-group"><label>appId</label><input type="text" id="fb-appId" value="${cfg.firebase?.appId || ''}" /></div>
      </div>
      <button type="submit" class="btn btn-primary btn-block">${t('save')}</button>
    </form>
  `, (modalEl) => {
    modalEl.querySelector('#form-api-config').addEventListener('submit', async (e) => {
      e.preventDefault();
      const backendApiUrl = modalEl.querySelector('#cfg-backend-url').value.trim().replace(/\/+$/, '');
      localStorage.setItem('krishiai_api_url', backendApiUrl);
      saveConfig({
        backendApiUrl,
        firebase: {
          apiKey: modalEl.querySelector('#fb-apiKey').value.trim(),
          authDomain: modalEl.querySelector('#fb-authDomain').value.trim(),
          projectId: modalEl.querySelector('#fb-projectId').value.trim(),
          storageBucket: modalEl.querySelector('#fb-storageBucket').value.trim(),
          messagingSenderId: modalEl.querySelector('#fb-sender').value.trim(),
          appId: modalEl.querySelector('#fb-appId').value.trim(),
        },
      });
      const res = await initDatabaseLayer();
      updateConnectionBadge();
      closeModal();
      toast(res.mode === 'firebase' ? 'Connected to Firebase + Central Backend!' : 'Central Backend URL saved (Local Storage Mode).');
      if (appState.user) startSubscriptions();
    });
  });
}

function renderLandingVisualStrip() {
  const el = document.getElementById('landing-visual-strip');
  if (!el) return;
  el.innerHTML = `
    <figure class="landing-hero-photo">
      <img src="${AGRI_IMAGES.farmer}" alt="${b('Indian farmers working in a green Karnataka paddy field', 'ಕರ್ನಾಟಕದ ಹೊಲದಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತಿರುವ ರೈತರು')}" loading="eager" onerror="this.onerror=null;this.src='./assets/images/paddy.jpg';" />
    </figure>
  `;
}

function updateConnectionBadge() {
  const dot = document.querySelector('#connection-status-badge .status-dot');
  const text = document.getElementById('connection-status-text');
  const hint = document.getElementById('auth-mode-hint');
  if (isFirebaseActive()) {
    dot?.classList.remove('local');
    if (text) text.textContent = `Firebase: ${loadConfig().firebase.projectId}`;
    if (hint) hint.textContent = b('Connected to Firebase Authentication & Cloud Firestore.', 'Firebase Authentication ಮತ್ತು Firestore ಗೆ ಸಂಪರ್ಕಗೊಂಡಿದೆ.');
  } else {
    dot?.classList.add('local');
    if (text) text.textContent = b('Local Storage Mode', 'ಸ್ಥಳೀಯ ಸಂಗ್ರಹ ವಿಧಾನ');
    if (hint) hint.textContent = b(
      'Real data mode: Register as a Farmer or Buyer using the tabs above, or connect Firebase in API & Firebase Setup.',
      'ನೈಜ ಮಾಹಿತಿ ವಿಧಾನ: ಮೇಲಿನ "ರೈತ ನೋಂದಣಿ" ಅಥವಾ "ಖರೀದಿದಾರ ನೋಂದಣಿ" ಮೂಲಕ ಖಾತೆ ತೆರೆಯಿರಿ, ಅಥವಾ Firebase ಸಂಪರ್ಕಿಸಿ.'
    );
  }
}

function updateNetworkStatus() {
  const pill = document.getElementById('network-pill');
  if (!pill) return;
  pill.textContent = navigator.onLine ? 'Online' : 'Offline';
  pill.classList.toggle('offline', !navigator.onLine);
}

function populateAuthDistricts() {
  const distSel = document.getElementById('reg-district');
  const talukSel = document.getElementById('reg-taluk');
  if (!distSel || !talukSel) return;
  distSel.innerHTML = KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}">${d.en} (${d.kn})</option>`).join('');
  const syncTaluks = () => {
    const dist = getDistrictById(distSel.value);
    talukSel.innerHTML = dist.taluks.map((tk) => `<option value="${tk}">${tk}</option>`).join('');
  };
  distSel.addEventListener('change', syncTaluks);
  syncTaluks();
}

function applyTextSize(sz) {
  document.body.classList.remove('senior-large', 'senior-xlarge');
  if (sz === 'large') document.body.classList.add('senior-large');
  if (sz === 'xlarge') document.body.classList.add('senior-xlarge');
  localStorage.setItem('krishiai_text_size', sz);
  document.querySelectorAll('.size-btn').forEach((x) => x.classList.toggle('active', x.dataset.size === sz));
}

function toggleContrast(forceVal = null) {
  const next = forceVal !== null ? forceVal : !document.body.classList.contains('high-contrast');
  document.body.classList.toggle('high-contrast', next);
  localStorage.setItem('krishiai_high_contrast', next ? '1' : '0');
}

function stopSubscriptions() {
  appState.unsubs.forEach((fn) => fn?.());
  appState.unsubs = [];
}

function startSubscriptions() {
  stopSubscriptions();
  Object.keys(appState.collections).forEach((col) => {
    const unsub = subscribeCollection(col, (items) => {
      appState.collections[col] = items;
      if (col === 'users' && appState.user) {
        const fresh = items.find((u) => u.uid === appState.user.uid || u.id === appState.user.uid);
        if (fresh) {
          const merged = { ...fresh };
          delete merged.password;
          appState.user = merged;
          setSessionUser(merged);
        }
      }
      renderShellContent();
    });
    appState.unsubs.push(unsub);
  });
}

function navigate(viewId) {
  appState.currentView = viewId;
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.add('hidden');
  renderSidebar();
  renderShellContent();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderSidebar() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav || !appState.user) return;
  const items = NAV_BY_ROLE[appState.user.role] || NAV_BY_ROLE.farmer;
  const unread = getUnreadCountForUser(appState.user, appState.collections.chats);
  const reqCount = appState.user.role === 'farmer'
    ? appState.collections.orders.filter((o) => o.farmerId === appState.user.uid && (o.status === 'pending' || o.status === 'negotiating')).length
    : 0;

  nav.innerHTML = items.map((item) => {
    if (item.section) return `<div class="nav-section-label">${t(item.section)}</div>`;
    const active = appState.currentView === item.id ? 'active' : '';
    let badge = '';
    if (item.id === 'chat' && unread > 0) badge = `<span class="nav-badge">${unread}</span>`;
    if (item.id === 'buyer_requests' && reqCount > 0) badge = `<span class="nav-badge">${reqCount}</span>`;
    return `<button type="button" class="nav-item ${active}" data-nav="${item.id}">${icon(item.ic || 'circle')} <span>${t(item.key)}</span>${badge}</button>`;
  }).join('');

  nav.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
}

function renderShellContent() {
  if (!appState.user) return;
  const user = appState.user;

  document.getElementById('user-display-name').textContent = user.name;
  document.getElementById('user-role-badge').textContent = t(`role_${user.role}`);
  document.getElementById('user-avatar').textContent = (user.name || 'ಕ')[0].toUpperCase();
  document.getElementById('sidebar-role-subtitle').textContent = `${t(`role_${user.role}`)} • ${getDistrictById(user.district).en}`;

  const unreadChat = getUnreadCountForUser(user, appState.collections.chats);
  const chatBadge = document.getElementById('unread-chat-badge');
  chatBadge.textContent = unreadChat;
  chatBadge.classList.toggle('hidden', unreadChat === 0);

  const unreadNotifs = (appState.collections.notifications || []).filter((n) => n.userId === user.uid && !n.read).length;
  const notifBadge = document.getElementById('notif-badge');
  notifBadge.textContent = unreadNotifs;
  notifBadge.classList.toggle('hidden', unreadNotifs === 0);

  const navMeta = (NAV_BY_ROLE[user.role] || []).find((i) => i.id === appState.currentView);
  const specialTitle = appState.currentView === 'notifications' ? b('Notifications', 'ಸೂಚನೆಗಳು') : null;
  document.getElementById('page-title').textContent = specialTitle || (navMeta ? t(navMeta.key) : 'KrishiAI');
  document.getElementById('page-subtitle').textContent = `${b(getDistrictById(user.district).en, getDistrictById(user.district).kn)} • ${user.taluk || ''}`;

  renderSidebar();

  const ctx = {
    user,
    state: appState.collections,
    refresh: renderShellContent,
    toast,
    openModal,
    closeModal,
    navigate,
    applyTextSize,
    toggleContrast,
    syncLangUi: () => { renderLandingVisualStrip(); updateConnectionBadge(); },
    openChatForListing: async (listing) => {
      const farmer = appState.collections.users.find((u) => u.uid === listing.farmerId) || { uid: listing.farmerId, name: listing.farmerName };
      await ensureChatThread({ listing, buyer: user, farmer });
      navigate('chat');
    },
  };

  const main = document.getElementById('main-content');
  const v = appState.currentView;

  if (v === 'chat') {
    main.innerHTML = renderChatView(ctx);
    bindChatEvents(main, ctx);
  } else if (v === 'trust') {
    main.innerHTML = renderTrustView(ctx);
    bindTrustEvents(main, ctx);
  } else if (v === 'help') {
    main.innerHTML = renderHelpCentreView();
    bindHelpEvents(main);
  } else if (v === 'legal') {
    main.innerHTML = renderLegalView();
  } else if (v === 'profile') {
    main.innerHTML = renderProfileView(ctx);
    bindProfileEvents(main, ctx);
  } else if (v === 'notifications') {
    main.innerHTML = renderNotificationsView(ctx);
    bindNotificationEvents(main, ctx);
  } else if (v === 'mandi_prices') {
    main.innerHTML = renderFarmerView('mandi_prices', ctx);
    bindFarmerEvents(main, ctx);
    bindTrustEvents(main, ctx);
  } else if (user.role === 'admin' && v.startsWith('admin')) {
    main.innerHTML = renderAdminView(v, ctx);
    bindAdminEvents(main, ctx);
  } else if (user.role === 'buyer') {
    main.innerHTML = renderBuyerView(v, ctx);
    bindBuyerEvents(main, ctx);
    bindTrustEvents(main, ctx);
  } else {
    main.innerHTML = renderFarmerView(v, ctx);
    bindFarmerEvents(main, ctx);
    bindTrustEvents(main, ctx);
  }

  // Contextual ? help tooltips
  main.querySelectorAll('[data-help-tip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(t('help_btn'), `<p>${getContextualHelpText(btn.dataset.helpTip)}</p>`);
    });
  });

  // Global cross-module actions
  main.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  main.querySelectorAll('[data-action="open-listing-chat"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const listing = appState.collections.listings.find((l) => l.id === btn.dataset.id);
      if (listing) await ctx.openChatForListing(listing);
    });
  });
  main.querySelectorAll('[data-action="open-order-chat"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const listing = appState.collections.listings.find((l) => l.id === btn.dataset.listing) || { id: btn.dataset.listing, cropId: 'ragi', cropName: 'Order Chat', district: user.district };
      const farmer = appState.collections.users.find((u) => u.uid === btn.dataset.farmer) || { uid: btn.dataset.farmer, name: 'Farmer' };
      const buyer = appState.collections.users.find((u) => u.uid === btn.dataset.buyer) || { uid: btn.dataset.buyer, name: 'Buyer' };
      await ensureChatThread({ listing, buyer, farmer });
      navigate('chat');
    });
  });
  main.querySelectorAll('[data-action="checkout-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = appState.collections.orders.find((o) => o.id === btn.dataset.id);
      if (order) openCheckoutModal(order, ctx);
    });
  });

  refreshLucideIcons();
}

function enterApp(user) {
  appState.user = user;
  appState.currentView = defaultViewForRole(user.role);
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  startSubscriptions();
  renderShellContent();
}

function exitApp() {
  stopSubscriptions();
  appState.user = null;
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
  refreshLucideIcons();
}

async function bootstrap() {
  setLang(getLang());
  applyTextSize(localStorage.getItem('krishiai_text_size') || 'large');
  toggleContrast(localStorage.getItem('krishiai_high_contrast') === '1');
  populateAuthDistricts();
  renderLandingVisualStrip();
  updateNetworkStatus();
  await initDatabaseLayer();
  updateConnectionBadge();

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.lang);
      renderLandingVisualStrip();
      updateConnectionBadge();
      if (appState.user) renderShellContent();
    });
  });

  document.querySelectorAll('.size-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyTextSize(btn.dataset.size));
  });
  document.getElementById('btn-auth-contrast')?.addEventListener('click', () => toggleContrast());
  document.getElementById('btn-toggle-contrast')?.addEventListener('click', () => toggleContrast());

  // Separate Farmer & Buyer Registration Tabs
  const updateRegBanner = (role) => {
    const banner = document.getElementById('reg-role-banner');
    const orgLbl = document.getElementById('reg-org-label');
    document.getElementById('reg-role').value = role;
    if (role === 'buyer') {
      banner.textContent = b('Buyer Account Registration — Buy crops directly from Karnataka farmers', 'ಖರೀದಿದಾರರ ನೋಂದಣಿ — ರೈತರಿಂದ ನೇರವಾಗಿ ಬೆಳೆ ಖರೀದಿಸಿ');
      orgLbl.textContent = b('Business / Mandi / Trader Name', 'ವ್ಯಾಪಾರ / ಸಂಸ್ಥೆಯ ಹೆಸರು');
    } else {
      banner.textContent = b('Farmer Account Registration — Sell crops & access AI tools', 'ರೈತರ ನೋಂದಣಿ — ಬೆಳೆ ಮಾರಾಟ ಮತ್ತು ಕೃಷಿ ಸೇವೆಗಳು');
      orgLbl.textContent = b('Village / Farm Name', 'ಗ್ರಾಮ / ತೋಟದ ಹೆಸರು');
    }
  };

  document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-tab]').forEach((x) => x.classList.remove('active'));
      tab.classList.add('active');
      const mode = tab.dataset.authTab;
      const isLogin = mode === 'login';
      document.getElementById('login-form').classList.toggle('hidden', !isLogin);
      document.getElementById('register-form').classList.toggle('hidden', isLogin);
      if (!isLogin) updateRegBanner(mode === 'register_buyer' ? 'buyer' : 'farmer');
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const user = await loginUser(document.getElementById('login-email').value, document.getElementById('login-password').value);
      enterApp(user);
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const isAdmin = document.getElementById('reg-is-admin')?.checked;
    try {
      const user = await registerUser({
        name: document.getElementById('reg-name').value.trim(),
        orgName: document.getElementById('reg-org').value.trim(),
        role: isAdmin ? 'admin' : document.getElementById('reg-role').value,
        district: document.getElementById('reg-district').value,
        taluk: document.getElementById('reg-taluk').value,
        phone: document.getElementById('reg-phone').value.trim(),
        email: document.getElementById('reg-email').value.trim(),
        password: document.getElementById('reg-password').value,
      });
      enterApp(user);
      toast(b('Account created!', 'ಖಾತೆ ರಚಿಸಲಾಗಿದೆ!'));
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('btn-logout').addEventListener('click', async () => { await logoutUser(); exitApp(); });
  document.getElementById('btn-go-home').addEventListener('click', () => { if (appState.user) navigate(defaultViewForRole(appState.user.role)); });
  document.getElementById('btn-help-shortcut').addEventListener('click', () => navigate('help'));
  document.getElementById('btn-notifications').addEventListener('click', () => navigate('notifications'));
  document.getElementById('btn-open-profile').addEventListener('click', () => navigate('profile'));
  document.getElementById('btn-chat-shortcut').addEventListener('click', () => { if (appState.user && appState.user.role !== 'admin') navigate('chat'); });

  document.getElementById('btn-read-page').addEventListener('click', () => {
    const title = document.getElementById('page-title')?.textContent || '';
    const mainTxt = document.getElementById('main-content')?.innerText?.slice(0, 320) || '';
    if (!speakText(`${title}. ${mainTxt}`.replace(/\s+/g, ' ').trim(), getLang())) {
      toast(b('Speech synthesis unavailable.', 'ಧ್ವನಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.'), 'warn');
    }
  });

  document.getElementById('btn-auth-config').addEventListener('click', openConfigModal);
  document.getElementById('btn-open-config').addEventListener('click', openConfigModal);
  document.getElementById('btn-auth-help').addEventListener('click', () => {
    openModal(t('nav_help'), renderHelpCentreView(), (modalEl) => bindHelpEvents(modalEl));
  });
  document.getElementById('btn-auth-terms').addEventListener('click', () => {
    openModal(t('terms_privacy'), renderLegalView());
  });

  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('btn-open-sidebar').addEventListener('click', () => { sidebar.classList.add('open'); backdrop.classList.remove('hidden'); });
  document.getElementById('btn-close-sidebar').addEventListener('click', () => { sidebar.classList.remove('open'); backdrop.classList.add('hidden'); });
  backdrop.addEventListener('click', () => { sidebar.classList.remove('open'); backdrop.classList.add('hidden'); });

  window.addEventListener('online', async () => {
    updateNetworkStatus();
    const sent = await flushOfflineMessages();
    if (sent) toast(`Synced ${sent} offline message(s).`);
  });
  window.addEventListener('offline', updateNetworkStatus);

  applyStaticTranslations();
  refreshLucideIcons();
  const savedUser = getSessionUser();
  if (savedUser) enterApp(savedUser);
}

bootstrap();
