import { loadConfig } from './config.js';
import { KARNATAKA_DISTRICTS, getDistrictById } from './data/karnataka.js';
import { MINIMAL_ILLUSTRATIONS, AGRI_IMAGES, icon, refreshLucideIcons } from './data/media.js';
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
  createDoc,
  getOfflineOperations,
  flushOfflineOperations,
  requestPasswordReset,
  confirmPasswordReset,
  loginWithDeviceQuickLock,
} from './services/db.js';
import { speakText, fetchAiFeatureFlags } from './services/ai.js';
import { getBackendApiBaseUrl } from './services/mandi.js';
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
    ocrScans: [],
    qualityGrades: [],
    demands: [],
    demandQuotes: [],
    cart: [],
    priceAlerts: [],
    communityPosts: [],
    transportBookings: [],
    kycSubmissions: [],
    agentCallbacks: [],
    reports: [],
    feedback: [],
    schemes: [],
    farmLogs: [],
    wishlist: [],
    notifications: [],
  },
  onboardingSlide: 0,
  globalSearchQuery: '',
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
    { id: 'weather_advisory', key: 'nav_weather', ic: 'cloud-sun' },
    { id: 'disease_scanner', key: 'nav_disease_scanner', ic: 'scan-line' },
    { id: 'ocr_scanner', key: 'nav_ocr_scanner', ic: 'scan-text' },
    { id: 'quality_tools', key: 'nav_quality_tools', ic: 'badge-percent' },
    { id: 'crop_wizard', key: 'nav_crop_wizard', ic: 'sprout' },
    { id: 'voice_assistant', key: 'nav_voice_assistant', ic: 'mic' },
    { section: 'nav_section_services' },
    { id: 'buyer_demands', key: 'nav_buyer_demands', ic: 'megaphone' },
    { id: 'logistics_hub', key: 'nav_logistics', ic: 'truck' },
    { id: 'schemes', key: 'nav_schemes', ic: 'landmark' },
    { id: 'agri_shops', key: 'nav_agri_shops', ic: 'map-pin' },
    { id: 'land_records', key: 'nav_land_records', ic: 'file-text' },
    { id: 'farm_mgmt', key: 'nav_farm_mgmt', ic: 'notebook-pen' },
    { id: 'community_hub', key: 'nav_community', ic: 'users' },
    { id: 'demo_wallet', key: 'nav_demo_wallet', ic: 'wallet' },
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
    { id: 'buyer_map', key: 'nav_buyer_map', ic: 'map-pin' },
    { id: 'cart', key: 'nav_cart', ic: 'shopping-cart' },
    { id: 'buyer_demands', key: 'nav_buyer_demands', ic: 'megaphone' },
    { id: 'best_deals', key: 'nav_best_deals', ic: 'badge-percent' },
    { id: 'orders', key: 'nav_orders', ic: 'truck' },
    { id: 'bulk_procurement', key: 'nav_bulk_procurement', ic: 'layers' },
    { id: 'wishlist', key: 'nav_wishlist', ic: 'heart' },
    { id: 'find_farmers', key: 'nav_find_farmers', ic: 'users' },
    { section: 'nav_section_ai' },
    { id: 'mandi_prices', key: 'nav_mandi_prices', ic: 'trending-up' },
    { id: 'weather_advisory', key: 'nav_weather', ic: 'cloud-sun' },
    { id: 'quality_tools', key: 'nav_quality_tools', ic: 'badge-percent' },
    { id: 'analytics', key: 'nav_analytics', ic: 'bar-chart-3' },
    { id: 'price_forecast', key: 'nav_price_forecast', ic: 'line-chart' },
    { id: 'purchase_history', key: 'nav_farmer_orders', ic: 'history' },
    { id: 'logistics_hub', key: 'nav_logistics', ic: 'truck' },
    { id: 'community_hub', key: 'nav_community', ic: 'users' },
    { id: 'demo_wallet', key: 'nav_demo_wallet', ic: 'wallet' },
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

function renderOnboardingCarousel() {
  const el = document.getElementById('onboarding-carousel');
  if (!el) return;
  const slides = [
    {
      title: b('1. Direct Farm-to-Buyer Trade', '1. ಮಧ್ಯವರ್ತಿಗಳಿಲ್ಲದೆ ನೇರ ಮಾರಾಟ'),
      desc: b('Publish your harvest in 7 guided Kannada/English steps with real photos, or browse verified farmer lots across 31 Karnataka districts.', 'ಚಿತ್ರ ಮತ್ತು ದರದೊಂದಿಗೆ 7 ಸುಲಭ ಹಂತಗಳಲ್ಲಿ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಿ ಅಥವಾ 31 ಜಿಲ್ಲೆಗಳಿಂದ ಖರೀದಿಸಿ.'),
    },
    {
      title: b('2. Gemini AI Grounded APMC Prices', '2. Gemini AI ದೃಢೀಕೃತ ಮಂಡಿ ದರಗಳು'),
      desc: b('Real-time Karnataka APMC rates backed by Google Search grounding & source URLs — never fabricated sample quotes.', 'Google Search ಮೂಲಗಳೊಂದಿಗೆ ನಿಖರವಾದ APMC ಮಂಡಿ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.'),
    },
    {
      title: b('3. AI Crop Doctor, OCR & Weather Safety', '3. AI ಬೆಳೆ ವೈದ್ಯರು, OCR ಮತ್ತು ಹವಾಮಾನ'),
      desc: b('Check 24h spray windows, screen leaf spots, read pesticide labels via OCR, and track past 7d + 7-day weather & topsoil moisture.', 'ಸಿಂಪರಣೆ ಸುರಕ್ಷತೆ, ಎಲೆ ತಪಾಸಣೆ, ಲೇಬಲ್ OCR ಮತ್ತು 7 ದಿನದ ಹವಾಮಾನ ಪಡೆಯಿರಿ.'),
    },
    {
      title: b('4. Senior-Friendly Voice, Chat & Privacy', '4. ಧ್ವನಿ ಸಹಾಯ, ಚಾಟ್ ಮತ್ತು ಫೋನ್ ಗೌಪ್ಯತೆ'),
      desc: b('A+/A++ large text, high contrast, Kannada read-aloud, and phone numbers shared only after the farmer accepts your order.', 'ದೊಡ್ಡ ಅಕ್ಷರಗಳು, ಕನ್ನಡ ಧ್ವನಿ ಮತ್ತು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಮಾತ್ರ ಫೋನ್ ಹಂಚಿಕೆ.'),
    },
  ];
  const idx = appState.onboardingSlide % slides.length;
  const s = slides[idx];
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <strong style="color:var(--green-900)">${escHtml(s.title)}</strong>
      <div class="carousel-dots">
        ${slides.map((_, i) => `<button type="button" class="carousel-dot ${i === idx ? 'active' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}
      </div>
    </div>
    <p class="muted" style="margin:0 0 10px">${escHtml(s.desc)}</p>
    <div style="display:flex;justify-content:space-between;align-items:center">
      <button type="button" class="btn btn-ghost btn-xs" id="btn-onb-prev">&larr; ${b('Prev', 'ಹಿಂದೆ')}</button>
      <span class="muted mono" style="font-size:0.78rem">${idx + 1} / ${slides.length}</span>
      <button type="button" class="btn btn-outline btn-xs" id="btn-onb-next">${b('Next', 'ಮುಂದೆ')} &rarr;</button>
    </div>
  `;
  el.querySelectorAll('[data-slide]').forEach((d) => d.addEventListener('click', () => { appState.onboardingSlide = Number(d.dataset.slide); renderOnboardingCarousel(); }));
  el.querySelector('#btn-onb-prev')?.addEventListener('click', () => { appState.onboardingSlide = (idx - 1 + slides.length) % slides.length; renderOnboardingCarousel(); });
  el.querySelector('#btn-onb-next')?.addEventListener('click', () => { appState.onboardingSlide = (idx + 1) % slides.length; renderOnboardingCarousel(); });
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderLandingVisualStrip() {
  renderOnboardingCarousel();
  const el = document.getElementById('landing-visual-strip');
  if (!el) return;
  el.innerHTML = `
    <figure class="landing-hero-photo">
      <img src="${MINIMAL_ILLUSTRATIONS.hero}" alt="${b('Minimalist line illustration of a Karnataka farmer holding harvested paddy', 'ಬೆಳೆ ಹಿಡಿದಿರುವ ಕರ್ನಾಟಕದ ರೈತನ ರೇಖಾಚಿತ್ರ')}" loading="eager" onerror="this.onerror=null;this.src='${AGRI_IMAGES.farmer}';" />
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
      'Real data mode: Sign in or register as a Farmer or Buyer using the tabs above.',
      'ನೈಜ ಮಾಹಿತಿ ವಿಧಾನ: ಮೇಲಿನ "ರೈತ ನೋಂದಣಿ" ಅಥವಾ "ಖರೀದಿದಾರ ನೋಂದಣಿ" ಮೂಲಕ ಖಾತೆ ತೆರೆಯಿರಿ.'
    );
  }
}

function updateNetworkStatus() {
  const pill = document.getElementById('network-pill');
  if (pill) {
    pill.textContent = navigator.onLine ? 'Online' : 'Offline';
    pill.classList.toggle('offline', !navigator.onLine);
  }
  const banner = document.getElementById('offline-sync-banner');
  if (!banner) return;
  const queuedMsgs = JSON.parse(localStorage.getItem('krishiai_offline_msg_queue') || '[]').length;
  const queuedOps = getOfflineOperations().length;
  const totalQueued = queuedMsgs + queuedOps;
  if (!navigator.onLine || totalQueued > 0) {
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <span>${!navigator.onLine
        ? b('Offline Mode — Listings, farm diary entries, and messages are queued safely and will sync when internet returns.', 'ಆಫ್‌ಲೈನ್ ವಿಧಾನ — ಪಟ್ಟಿಗಳು ಮತ್ತು ಸಂದೇಶಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಲಾಗಿದೆ.')
        : b(`${totalQueued} queued offline item(s) ready to sync.`, `${totalQueued} ಆಫ್‌ಲೈನ್ ದಾಖಲೆಗಳು ಸಿಂಕ್ ಮಾಡಲು ಸಿದ್ಧವಾಗಿವೆ.`)}</span>
      ${navigator.onLine && totalQueued > 0 ? `<button type="button" class="btn btn-primary btn-xs" id="btn-sync-now">${b('Sync Now', 'ಈಗಲೇ ಸಿಂಕ್ ಮಾಡಿ')}</button>` : ''}
    `;
    banner.querySelector('#btn-sync-now')?.addEventListener('click', async () => {
      const m = await flushOfflineMessages();
      const o = await flushOfflineOperations();
      updateNetworkStatus();
      toast(b(`Synced ${m + o} queued item(s)!`, `${m + o} ದಾಖಲೆಗಳನ್ನು ಸಿಂಕ್ ಮಾಡಲಾಗಿದೆ!`));
    });
  } else {
    banner.classList.add('hidden');
  }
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
  renderMobilePillDock();
}

function renderMobilePillDock() {
  const dock = document.getElementById('mobile-pill-dock');
  const bar = document.getElementById('mobile-dashboard-bar');
  if (!appState.user) return;
  const role = appState.user.role;

  if (dock) {
    const dockItems = role === 'buyer'
      ? [
          { id: 'buyer_dashboard', ic: 'home', label: b('Home', 'ಮುಖಪುಟ') },
          { id: 'marketplace', ic: 'store', label: b('Market', 'ಮಾರುಕಟ್ಟೆ') },
          { id: 'mandi_prices', ic: 'trending-up', label: b('Mandi', 'ಮಂಡಿ') },
          { id: 'orders', ic: 'truck', label: b('Orders', 'ಆರ್ಡರ್') },
          { id: 'chat', ic: 'message-circle', label: b('Chat', 'ಚಾಟ್') },
        ]
      : role === 'admin'
        ? [
            { id: 'admin_dashboard', ic: 'layout-grid', label: b('Admin', 'ಆಡಳಿತ') },
            { id: 'admin_users', ic: 'users', label: b('Users', 'ಬಳಕೆದಾರ') },
            { id: 'admin_listings', ic: 'package', label: b('Lots', 'ಪಟ್ಟಿ') },
            { id: 'mandi_prices', ic: 'trending-up', label: b('Mandi', 'ಮಂಡಿ') },
            { id: 'profile', ic: 'user', label: b('Account', 'ಖಾತೆ') },
          ]
        : [
            { id: 'farmer_dashboard', ic: 'home', label: b('Home', 'ಮುಖಪುಟ') },
            { id: 'sell_crops', ic: 'plus-circle', label: b('Sell', 'ಮಾರಾಟ') },
            { id: 'mandi_prices', ic: 'trending-up', label: b('Mandi', 'ಮಂಡಿ') },
            { id: 'farmer_orders', ic: 'truck', label: b('Orders', 'ಆರ್ಡರ್') },
            { id: 'chat', ic: 'message-circle', label: b('Chat', 'ಚಾಟ್') },
          ];
    dock.innerHTML = dockItems.map((d) => `
      <button type="button" class="pill-dock-btn ${appState.currentView === d.id ? 'active' : ''}" data-dock="${d.id}" aria-label="${escHtml(d.label)}" title="${escHtml(d.label)}">
        ${icon(d.ic)}
        <span>${escHtml(d.label)}</span>
      </button>
    `).join('');
    dock.querySelectorAll('[data-dock]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.dock));
    });
  }

  if (bar) {
    const stripItems = role === 'buyer'
      ? [
          { nav: 'buyer_dashboard', ic: 'home', label: b('Dashboard', 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್') },
          { nav: 'marketplace', ic: 'store', label: b('Explore Crops', 'ಬೆಳೆಗಳು') },
          { nav: 'best_deals', ic: 'badge-percent', label: b('Best Deals', 'ಉತ್ತಮ ದರ') },
          { nav: 'cart', ic: 'shopping-cart', label: b('Cart', 'ಬುಟ್ಟಿ') },
          { nav: 'weather_advisory', ic: 'cloud-sun', label: b('Weather', 'ಹವಾಮಾನ') },
          { nav: 'help', ic: 'help-circle', label: b('Help', 'ಸಹಾಯ') },
        ]
      : role === 'admin'
        ? [
            { nav: 'admin_dashboard', ic: 'layout-grid', label: b('Overview', 'ಸಾರಾಂಶ') },
            { nav: 'admin_reports', ic: 'flag', label: b('Reports', 'ವರದಿ') },
            { nav: 'admin_schemes', ic: 'landmark', label: b('Schemes', 'ಯೋಜನೆ') },
            { nav: 'help', ic: 'help-circle', label: b('Help', 'ಸಹಾಯ') },
          ]
        : [
            { nav: 'farmer_dashboard', ic: 'home', label: b('Dashboard', 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್') },
            { nav: 'my_listings', ic: 'package', label: b('My Crops', 'ನನ್ನ ಬೆಳೆ') },
            { nav: 'disease_scanner', ic: 'scan-line', label: b('Crop Doctor', 'ಬೆಳೆ ವೈದ್ಯ') },
            { nav: 'weather_advisory', ic: 'cloud-sun', label: b('Weather', 'ಹವಾಮಾನ') },
            { nav: 'schemes', ic: 'landmark', label: b('Schemes', 'ಯೋಜನೆ') },
            { nav: 'help', ic: 'help-circle', label: b('Help', 'ಸಹಾಯ') },
          ];
    bar.innerHTML = [
      ...stripItems.map((s) => `
        <button type="button" class="mob-dash-chip ${appState.currentView === s.nav ? 'active' : ''}" data-mob-nav="${s.nav}">
          ${icon(s.ic)}<span>${escHtml(s.label)}</span>
        </button>
      `),
      `<button type="button" class="mob-dash-chip" id="btn-mob-read">${icon('volume-2')}<span>${b('Listen', 'ಕೇಳಿ')}</span></button>`,
      `<button type="button" class="mob-dash-chip" id="btn-mob-logout">${icon('log-out')}<span>${b('Sign Out', 'ನಿರ್ಗಮಿಸಿ')}</span></button>`,
    ].join('');
    bar.querySelectorAll('[data-mob-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.mobNav));
    });
    bar.querySelector('#btn-mob-read')?.addEventListener('click', () => {
      document.getElementById('btn-read-page')?.click();
    });
    bar.querySelector('#btn-mob-logout')?.addEventListener('click', () => {
      document.getElementById('btn-logout')?.click();
    });
  }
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
  } else if (v === 'global_search') {
    const q = (appState.globalSearchQuery || '').trim().toLowerCase();
    const hitListings = (appState.collections.listings || []).filter((l) => `${l.cropName} ${l.farmerName} ${l.district} ${l.taluk}`.toLowerCase().includes(q));
    const hitSchemes = (appState.collections.schemes || []).filter((s) => `${s.en} ${s.kn} ${s.summary}`.toLowerCase().includes(q));
    const hitPosts = (appState.collections.communityPosts || []).filter((p) => `${p.title} ${p.body}`.toLowerCase().includes(q));
    const hitDemands = (appState.collections.demands || []).filter((d) => `${d.cropName} ${d.buyerName} ${d.district}`.toLowerCase().includes(q));
    main.innerHTML = `
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Global Search Results', 'ಹುಡುಕಾಟ ಫಲಿತಾಂಶಗಳು')}: "${escHtml(appState.globalSearchQuery)}"</h3></div>
        <div class="grid-2">
          <div><h4>${b('Crop Listings', 'ಬೆಳೆ ಪಟ್ಟಿಗಳು')} (${hitListings.length})</h4>${hitListings.slice(0, 8).map((l) => `<div style="padding:6px 0;border-bottom:1px solid var(--border-hairline)"><strong>${escHtml(l.cropName)}</strong> — ₹${l.pricePerQuintal}/qtl (${escHtml(l.farmerName)})</div>`).join('') || '<p class="muted">—</p>'}</div>
          <div><h4>${b('Schemes & Community', 'ಯೋಜನೆಗಳು ಮತ್ತು ವೇದಿಕೆ')} (${hitSchemes.length + hitPosts.length})</h4>${[...hitSchemes.map((s) => `<div><strong>${escHtml(b(s.en, s.kn))}</strong></div>`), ...hitPosts.map((p) => `<div><strong>${escHtml(p.title)}</strong></div>`)].slice(0, 8).join('') || '<p class="muted">—</p>'}</div>
        </div>
        ${hitDemands.length ? `<h4 style="margin-top:12px">${b('Buyer Demands', 'ಬೇಡಿಕೆಗಳು')} (${hitDemands.length})</h4>` + hitDemands.slice(0, 5).map((d) => `<div>${escHtml(d.cropName)} — ${d.quantityQtl} qtl @ ₹${d.maxPricePerQtl}/qtl</div>`).join('') : ''}
      </div>
    `;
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

  document.getElementById('global-search-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && appState.user) {
      e.preventDefault();
      appState.globalSearchQuery = e.target.value.trim();
      navigate('global_search');
    }
  });

  // Forgot Password (#4)
  document.getElementById('btn-forgot-pwd')?.addEventListener('click', () => {
    openModal(t('forgot_pwd'), `
      <form id="form-forgot-req">
        <div class="form-group"><label>${t('email_label')}</label><input type="email" id="fp-email" required /></div>
        <button type="submit" class="btn btn-primary btn-sm">${b('Send / Generate Reset Code', 'ಕೋಡ್ ಪಡೆಯಿರಿ')}</button>
      </form>
      <div id="fp-code-box" style="margin-top:10px"></div>
      <hr style="border:none;border-top:1px solid var(--border-hairline);margin:12px 0" />
      <form id="form-forgot-confirm">
        <div class="form-group"><label>${b('Reset Code', 'ರೀಸೆಟ್ ಕೋಡ್')}</label><input type="text" id="fp-code" required /></div>
        <div class="form-group"><label>${b('New Password (min 6)', 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್')}</label><input type="password" id="fp-new-pass" minlength="6" required /></div>
        <button type="submit" class="btn btn-secondary btn-sm">${b('Reset Password', 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಿ')}</button>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#form-forgot-req').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          const email = modalEl.querySelector('#fp-email').value.trim();
          const res = await requestPasswordReset(email);
          modalEl.querySelector('#fp-code-box').innerHTML = res.code
            ? `<div class="alert alert-info"><span>Reset Code (valid 15m): <strong class="mono">${escHtml(res.code)}</strong></span></div>`
            : `<div class="alert alert-info"><span>${escHtml(res.message)}</span></div>`;
        } catch (err) { toast(err.message, 'error'); }
      });
      modalEl.querySelector('#form-forgot-confirm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          await confirmPasswordReset(modalEl.querySelector('#fp-email').value, modalEl.querySelector('#fp-code').value, modalEl.querySelector('#fp-new-pass').value);
          closeModal();
          toast(b('Password updated! Please sign in.', 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಲಾಗಿದೆ!'));
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  });

  // Agent Callback Assisted Signup (#6)
  document.getElementById('btn-agent-callback')?.addEventListener('click', () => {
    openModal(t('agent_callback_btn'), `
      <form id="form-cb-req">
        <p class="muted" style="margin-bottom:10px">${b('Need help signing up or listing your crop? Our KrishiAI agent will call you in Kannada or English.', 'ಖಾತೆ ತೆರೆಯಲು ಅಥವಾ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಲು ಸಹಾಯ ಬೇಕೇ? ನಮ್ಮ ಏಜೆಂಟ್ ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ.')}</p>
        <div class="form-row">
          <div class="form-group"><label>${t('full_name')}</label><input type="text" id="cb-name" required /></div>
          <div class="form-group"><label>${t('phone_label')}</label><input type="tel" id="cb-phone" required placeholder="+91 98450 12345" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>${t('account_role')}</label><select id="cb-role"><option value="farmer">Farmer / ರೈತ</option><option value="buyer">Buyer / ಖರೀದಿದಾರ</option></select></div>
          <div class="form-group"><label>${t('district_label')}</label><select id="cb-dist">${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}">${escHtml(d.en)}</option>`).join('')}</select></div>
        </div>
        <div class="form-group"><label>${b('Preferred Time Slot', 'ಕರೆ ಮಾಡಲು ಸೂಕ್ತ ಸಮಯ')}</label><input type="text" id="cb-slot" value="Morning 9 AM – 12 PM" /></div>
        <button type="submit" class="btn btn-primary btn-block">${b('Request Agent Callback', 'ಏಜೆಂಟ್ ಕರೆ ವಿನಂತಿಸಿ')}</button>
      </form>
    `, (modalEl) => {
      modalEl.querySelector('#form-cb-req').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const payload = {
          name: modalEl.querySelector('#cb-name').value.trim(),
          phone: modalEl.querySelector('#cb-phone').value.trim(),
          role: modalEl.querySelector('#cb-role').value,
          district: modalEl.querySelector('#cb-dist').value,
          preferredLanguage: getLang(),
          preferredSlot: modalEl.querySelector('#cb-slot').value.trim(),
          status: 'pending',
        };
        await createDoc('agentCallbacks', payload);
        await fetch(`${getBackendApiBaseUrl()}/auth/agent-callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => undefined);
        closeModal();
        toast(b('Callback scheduled! Admin/Agent queue updated.', 'ಏಜೆಂಟ್ ಕರೆ ವಿನಂತಿ ದಾಖಲಾಗಿದೆ!'));
      });
    });
  });

  // Mobile + Pattern / WebAuthn Biometric Quick Login (#7)
  document.getElementById('btn-quick-lock-login')?.addEventListener('click', () => {
    const seq = [];
    openModal(t('quick_unlock_btn'), `
      <div class="form-group"><label>${t('phone_label')}</label><input type="tel" id="ql-phone" required placeholder="+91 98450 12345" /></div>
      <div class="pattern-pad" id="ql-pattern-pad">
        ${[1,2,3,4,5,6,7,8,9].map((n) => `<button type="button" class="pattern-node" data-node="${n}">${n}</button>`).join('')}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn btn-primary" style="flex:1" id="btn-ql-pattern">${b('Unlock with Pattern PIN', 'ಪ್ಯಾಟರ್ನ್ ಮೂಲಕ ಲಾಗಿನ್')}</button>
        <button type="button" class="btn btn-outline" id="btn-ql-biometric">${b('Biometric Passkey', 'ಬಯೋಮೆಟ್ರಿಕ್')}</button>
      </div>
    `, (modalEl) => {
      modalEl.querySelectorAll('.pattern-node').forEach((nd) => {
        nd.addEventListener('click', () => {
          if (!seq.includes(nd.dataset.node)) { seq.push(nd.dataset.node); nd.classList.add('selected'); }
        });
      });
      modalEl.querySelector('#btn-ql-pattern').addEventListener('click', async () => {
        try {
          const u = await loginWithDeviceQuickLock({ phone: modalEl.querySelector('#ql-phone').value, type: 'pattern', secret: seq.join('-') });
          closeModal();
          enterApp(u);
        } catch (err) { toast(err.message, 'error'); }
      });
      modalEl.querySelector('#btn-ql-biometric').addEventListener('click', async () => {
        if (!window.PublicKeyCredential) return toast('WebAuthn unavailable here — use Pattern PIN.', 'warn');
        try {
          const phone = modalEl.querySelector('#ql-phone').value.replace(/\s+/g, '');
          const locks = JSON.parse(localStorage.getItem('krishiai_device_locks_v1') || '{}');
          const credId = locks[phone]?.credentialId;
          if (!credId) throw new Error('No biometric passkey stored on this browser for this number.');
          const challenge = crypto.getRandomValues(new Uint8Array(32));
          const assertion = await navigator.credentials.get({ publicKey: { challenge, userVerification: 'preferred' } });
          const u = await loginWithDeviceQuickLock({ phone, type: 'webauthn', secret: assertion.id || credId });
          closeModal();
          enterApp(u);
        } catch (err) { toast(err.message, 'warn'); }
      });
    });
  });

  fetchAiFeatureFlags().catch(() => undefined);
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

  // Mobile bottom quick bar on landing/auth screen
  document.querySelectorAll('[data-mob-auth]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-mob-auth]').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.mobAuth;
      if (target === 'overview') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      document.querySelector(`[data-auth-tab="${target}"]`)?.click();
      document.querySelector('.auth-card-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  window.addEventListener('online', async () => {
    const sent = await flushOfflineMessages();
    const ops = await flushOfflineOperations();
    updateNetworkStatus();
    if (sent + ops > 0) toast(`Synced ${sent + ops} queued offline item(s).`);
  });
  window.addEventListener('offline', updateNetworkStatus);

  applyStaticTranslations();
  refreshLucideIcons();
  const savedUser = getSessionUser();
  if (savedUser) enterApp(savedUser);
}

bootstrap();
