import { KARNATAKA_DISTRICTS, KARNATAKA_CROPS, AGRI_CENTERS, haversineKm, getDistrictById, getCropById } from '../data/karnataka.js';
import { MINIMAL_ILLUSTRATIONS, AGRI_IMAGES, getCropImage, icon } from '../data/media.js';
import { t, b, getLang } from '../i18n.js';
import {
  createDoc,
  updateDocItem,
  deleteDocItem,
  compressAndUploadImage,
  getVisiblePhone,
  acceptOrderWithInventoryUpdate,
  advanceOrderStage,
  pushNotification,
  queueOfflineOperation,
  evaluatePriceDropAlerts,
} from '../services/db.js';
import { fetchGeminiMandiPrices, resolveTargetMandiForDistrict, getCachedGeminiMandi } from '../services/mandi.js';
import { analyzeLeafImage, recommendCrops, askGemini, getNegotiationSuggestion, estimateProfit, gradeCropQuality, startVoiceRecognition, speakText } from '../services/ai.js';
import { downloadDiseaseHealthPdf, downloadOrderInvoicePdf } from '../services/pdf.js';
import { renderOrderTimeline, resolveStageIndex, ORDER_STAGES } from '../components/orderTracker.js';
import { fetchNearbyOsmFacilities, ensureLeaflet, renderTraceabilityMatrixSvg } from '../services/logistics.js';
import { extrasUi, ensureWeatherLoaded, renderExtrasView, bindExtrasEvents } from './extras.js';

let localUiState = {
  sellStep: 1,
  sellDraft: {
    cropId: 'ragi',
    quality: 'Grade A',
    imageUrl: '',
    quantityQuintal: '',
    pricePerQuintal: '',
    district: 'mandya',
    taluk: 'Maddur',
    description: '',
  },
  wizardStep: 1,
  wizardData: {
    districtId: 'mandya',
    soilType: 'Red Loamy',
    season: 'Kharif',
    waterAvailability: 'Medium',
    farmSizeAcres: 3,
    goal: 'balanced',
  },
  lastScan: null,
  lastImageUrl: '',
  cameraStream: null,
  mandiResult: getCachedGeminiMandi(),
  mandiLoading: false,
  mandiFilterCrop: 'cotton',
  mandiFilterDistrict: '',
  mandiFilterMarket: '',
  mandiFilterVariety: '',
  mandiFilterDate: '',
  mandiLanguage: '',
  userCoords: null,
  voiceMessages: [],
  farmTab: 'diary',
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderFarmerView(view, ctx) {
  const { user, state } = ctx;
  if (!localUiState.sellDraft.district && user.district) {
    localUiState.sellDraft.district = user.district;
    localUiState.sellDraft.taluk = user.taluk || getDistrictById(user.district).taluks[0];
  }
  switch (view) {
    case 'farmer_dashboard': return renderDashboard(user, state);
    case 'sell_crops': return renderSellCrops(user);
    case 'my_listings': return renderMyListings(user, state);
    case 'buyer_requests': return renderBuyerRequests(user, state);
    case 'farmer_orders': return renderFarmerOrders(user, state);
    case 'disease_scanner': return renderDiseaseScanner(user, state);
    case 'crop_wizard': return renderCropWizard(user);
    case 'mandi_prices': return renderMandiPrices(user, state);
    case 'agri_shops': return renderAgriShops(user);
    case 'land_records': return renderLandRecords(user);
    case 'schemes': return renderSchemes(user, state);
    case 'voice_assistant': return renderVoiceAssistant(user);
    case 'farm_mgmt': return renderFarmManagement(user, state);
    case 'weather_advisory':
    case 'ocr_scanner':
    case 'quality_tools':
    case 'buyer_demands':
    case 'community_hub':
    case 'logistics_hub':
    case 'demo_wallet':
      return renderExtrasView(view, ctx);
    default: return renderDashboard(user, state);
  }
}

function renderDashboard(user, state) {
  const myListings = state.listings.filter((l) => l.farmerId === user.uid);
  const myOrders = state.orders.filter((o) => o.farmerId === user.uid);
  const pendingReqs = myOrders.filter((o) => o.status === 'pending' || o.status === 'negotiating');
  const activeOrders = myOrders.filter((o) => o.status === 'accepted' || o.status === 'completed');
  const dist = getDistrictById(user.district);

  const cards = [
    {
      nav: 'sell_crops', img: MINIMAL_ILLUSTRATIONS.harvest, ic: 'plus-circle',
      title: b('1. Sell Your Crops', '1. ನಿಮ್ಮ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಿ'),
      desc: b('Step-by-step easy form to post your harvest with photos and price.', 'ಚಿತ್ರ ಮತ್ತು ದರದೊಂದಿಗೆ 7 ಸುಲಭ ಹಂತಗಳಲ್ಲಿ ಬೆಳೆ ಮಾರಾಟಕ್ಕೆ ಹಾಕಿ.'),
      cta: b('Sell Crop Now', 'ಬೆಳೆ ಮಾರಾಟ ಪ್ರಾರಂಭಿಸಿ'),
    },
    {
      nav: 'my_listings', img: MINIMAL_ILLUSTRATIONS.hero, ic: 'package',
      title: b('2. My Available Crops', '2. ನನ್ನ ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು'),
      desc: b(`View, update price, or manage your ${myListings.length} posted crop lot(s).`, `ನೀವು ಪ್ರಕಟಿಸಿದ ${myListings.length} ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ನೋಡಿ ಮತ್ತು ಬದಲಾಯಿಸಿ.`),
      cta: b('View My Crops', 'ನನ್ನ ಬೆಳೆ ನೋಡಿ'),
    },
    {
      nav: 'mandi_prices', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'trending-up',
      title: b('3. Live Mandi Prices', '3. ಲೈವ್ ಮಂಡಿ ದರಗಳು'),
      desc: b('Real-time APMC market prices verified via Gemini AI Google Search.', 'Gemini AI ಮೂಲಕ ಕರ್ನಾಟಕದ APMC ಮಂಡಿಗಳ ನೈಜ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.'),
      cta: b('Check Mandi Rates', 'ಮಂಡಿ ದರ ನೋಡಿ'),
    },
    {
      nav: 'buyer_requests', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'inbox',
      title: b('4. Buyer Requests', '4. ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು'),
      desc: b(`You have ${pendingReqs.length} request(s). Accept, negotiate price, or reject.`, `${pendingReqs.length} ಬೇಡಿಕೆಗಳಿವೆ. ಸ್ವೀಕರಿಸಿ ಅಥವಾ ದರ ಮಾತುಕತೆ ನಡೆಸಿ.`),
      cta: b('Open Requests', 'ಬೇಡಿಕೆಗಳನ್ನು ನೋಡಿ'),
    },
    {
      nav: 'farmer_orders', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'truck',
      title: b('5. My Orders & Tracking', '5. ನನ್ನ ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಟ್ರ್ಯಾಕಿಂಗ್'),
      desc: b(`Track ${activeOrders.length} confirmed order(s) step-by-step from pickup to completion.`, `ದೃಢೀಕೃತ ${activeOrders.length} ಆರ್ಡರ್‌ಗಳ ಹಂತ ಹಂತದ ಸ್ಥಿತಿಯನ್ನು ನೋಡಿ.`),
      cta: b('Track Orders', 'ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ'),
    },
    {
      nav: 'disease_scanner', img: MINIMAL_ILLUSTRATIONS.botanical, ic: 'scan-line',
      title: b('6. AI Crop Doctor', '6. AI ಬೆಳೆ ವೈದ್ಯರು'),
      desc: b('Take a leaf photo to screen possible crop diseases and download PDF advice.', 'ಎಲೆಯ ಫೋಟೋ ತೆಗೆದು ರೋಗ ಲಕ್ಷಣ ತಪಾಸಣೆ ಮತ್ತು PDF ಸಲಹೆ ಪಡೆಯಿರಿ.'),
      cta: b('Scan Crop Leaf', 'ಎಲೆ ತಪಾಸಣೆ ಮಾಡಿ'),
    },
    {
      nav: 'crop_wizard', img: MINIMAL_ILLUSTRATIONS.botanical, ic: 'sprout',
      title: b('7. Crop Recommendations', '7. ಬೆಳೆ ಸಲಹೆ (5 ಹಂತ)'),
      desc: b('Answer 5 easy questions on soil, season & water to find suitable crops.', 'ಮಣ್ಣು, ಹಂಗಾಮು ಮತ್ತು ನೀರಿನ ಆಧಾರದ ಮೇಲೆ ಸೂಕ್ತ ಬೆಳೆ ತಿಳಿಯಿರಿ.'),
      cta: b('Get Crop Advice', 'ಬೆಳೆ ಸಲಹೆ ಪಡೆಯಿರಿ'),
    },
    {
      nav: 'schemes', img: MINIMAL_ILLUSTRATIONS.hero, ic: 'landmark',
      title: b('8. Government Schemes', '8. ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು'),
      desc: b('Explore PM-KISAN, Krishi Bhagya, Raitha Siri & check your eligibility.', 'ರೈತ ಸಿರಿ, ಕೃಷಿ ಭಾಗ್ಯ, PM-KISAN ಅರ್ಹತೆ ಮತ್ತು ಲಿಂಕ್‌ಗಳನ್ನು ನೋಡಿ.'),
      cta: b('Check Schemes', 'ಯೋಜನೆಗಳನ್ನು ನೋಡಿ'),
    },
    {
      nav: 'agri_shops', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'map-pin',
      title: b('9. Nearby Agricultural Shops', '9. ಹತ್ತಿರದ ಕೃಷಿ ಅಂಗಡಿ ಮತ್ತು RSK'),
      desc: b('Find nearby Raitha Samparka Kendras (RSK), KVKs & seed stores.', 'ನಿಮ್ಮ ಹತ್ತಿರದ RSK ಕೇಂದ್ರಗಳು ಮತ್ತು ಬೀಜ-ಗೊಬ್ಬರ ಅಂಗಡಿಗಳನ್ನು ಹುಡುಕಿ.'),
      cta: b('Find Nearby Centres', 'ಹತ್ತಿರದ ಕೇಂದ್ರ ನೋಡಿ'),
    },
    {
      nav: 'farm_mgmt', img: MINIMAL_ILLUSTRATIONS.harvest, ic: 'notebook-pen',
      title: b('10. Farm Management', '10. ಕೃಷಿ ನಿರ್ವಹಣೆ'),
      desc: b('Keep your farm diary, soil card, harvest dates, KCC loan & insurance info.', 'ಕೃಷಿ ದಿನಚರಿ, ಮಣ್ಣಿನ ಆರೋಗ್ಯ, ಕೊಯ್ಲು ಯೋಜನೆ ಮತ್ತು ವಿಮೆ ಮಾಹಿತಿ.'),
      cta: b('Open Farm Tools', 'ಕೃಷಿ ಸಾಧನ ತೆರೆಯಿರಿ'),
    },
    {
      nav: 'voice_assistant', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'mic',
      title: b('11. AI Assistant (Voice)', '11. AI ಧ್ವನಿ ಸಹಾಯಕ'),
      desc: b('Speak or type any farming question in Kannada or English.', 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಮಾತನಾಡಿ ಕೃಷಿ ಪ್ರಶ್ನೆ ಕೇಳಿ.'),
      cta: b('Talk to Assistant', 'ಸಹಾಯಕನೊಂದಿಗೆ ಮಾತನಾಡಿ'),
    },
    {
      nav: 'land_records', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'file-text',
      title: b('12. Land Records (Bhoomi)', '12. ಭೂಮಿ ದಾಖಲೆಗಳು (RTC)'),
      desc: b('Open official Karnataka Bhoomi RTC / Pahani & UTAR services safely.', 'ಕರ್ನಾಟಕ ಭೂಮಿ RTC / ಪಹಣಿ ಮತ್ತು ಉತಾರ್ ಅಧಿಕೃತ ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ.'),
      cta: b('Open Land Records', 'ಭೂಮಿ ದಾಖಲೆ ನೋಡಿ'),
    },
    {
      nav: 'weather_advisory', img: MINIMAL_ILLUSTRATIONS.botanical, ic: 'cloud-sun',
      title: b('13. Weather & Spray Safety', '13. ಹವಾಮಾನ ಮತ್ತು ಸಿಂಪರಣೆ ಸಲಹೆ'),
      desc: b('Live past 7d, 24h spray window, 7-day forecast & satellite soil moisture.', 'ಹಿಂದಿನ 7 ದಿನ, 24 ಗಂಟೆ ಸಿಂಪರಣೆ ಸುರಕ್ಷತೆ, 7 ದಿನದ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ.'),
      cta: b('Check Weather', 'ಹವಾಮಾನ ನೋಡಿ'),
    },
    {
      nav: 'ocr_scanner', img: MINIMAL_ILLUSTRATIONS.botanical, ic: 'scan-text',
      title: b('14. Label & Receipt OCR', '14. ಲೇಬಲ್ / ರಶೀದಿ OCR'),
      desc: b('Scan pesticide labels or input bills and add receipts directly to farm expenses.', 'ಔಷಧಿ ಲೇಬಲ್ ಅಥವಾ ಬಿಲ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಖರ್ಚು ದಾಖಲಿಸಿ.'),
      cta: b('Scan Label / Bill', 'OCR ತೆರೆಯಿರಿ'),
    },
    {
      nav: 'quality_tools', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'badge-percent',
      title: b('15. Quality Grader & Profit Tools', '15. ಗುಣಮಟ್ಟ ಪರೀಕ್ಷಕ ಮತ್ತು ಲಾಭ ಸಾಧನ'),
      desc: b('AI visual crop lot grading, price estimator & detailed itemized profit calculator.', 'AI ಬೆಳೆ ಗುಣಮಟ್ಟ ಪರೀಕ್ಷೆ ಮತ್ತು ವಿವರವಾದ ಲಾಭ ಲೆಕ್ಕಾಚಾರ.'),
      cta: b('Open Tools', 'ಸಾಧನ ತೆರೆಯಿರಿ'),
    },
    {
      nav: 'buyer_demands', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'megaphone',
      title: b('16. Buyer Crop Demands', '16. ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು'),
      desc: b(`View ${(state.demands || []).filter((dm) => dm.status === 'open').length} open buyer requirement(s) and send farmer quotes.`, 'ಖರೀದಿದಾರರು ಪೋಸ್ಟ್ ಮಾಡಿದ ನೇರ ಬೇಡಿಕೆಗಳಿಗೆ ದರ ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ.'),
      cta: b('View Demands', 'ಬೇಡಿಕೆ ನೋಡಿ'),
    },
    {
      nav: 'logistics_hub', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'truck',
      title: b('17. Transport, Storage & QR', '17. ಸಾಗಾಟ, ಗೋದಾಮು ಮತ್ತು QR'),
      desc: b('Book farm pickup transport, locate OSM cold storages & generate batch traceability QR.', 'ಸಾಗಾಟ ವಾಹನ ಬುಕ್ ಮಾಡಿ, ಶೀತಲ ಗೃಹ ಹುಡುಕಿ ಮತ್ತು QR ಪತ್ತೆ ಕೋಡ್ ರಚಿಸಿ.'),
      cta: b('Open Logistics', 'ಲಾಜಿಸ್ಟಿಕ್ಸ್ ತೆರೆಯಿರಿ'),
    },
    {
      nav: 'community_hub', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'users',
      title: b('18. Farmer Forum & Helpline', '18. ಸಮುದಾಯ ವೇದಿಕೆ ಮತ್ತು ಸಹಾಯವಾಣಿ'),
      desc: b('Connect with fellow farmers & reach toll-free Kisan Call Centre 1800-180-1551.', 'ಇತರ ರೈತರೊಂದಿಗೆ ಚರ್ಚಿಸಿ ಮತ್ತು ತಜ್ಞರ ಸಹಾಯವಾಣಿ ಸಂಪರ್ಕಿಸಿ.'),
      cta: b('Join Forum', 'ವೇದಿಕೆ ತೆರೆಯಿರಿ'),
    },
  ];

  const wx = extrasUi.weatherData;
  const cachedMandi = getCachedGeminiMandi();
  const realListingsSample = state.listings.filter((l) => l.status === 'active').slice(0, 3);
  const totalAvailableQtl = myListings
    .filter((l) => l.status === 'active')
    .reduce((sum, l) => sum + Number(l.availableQtl ?? l.quantityQtl ?? 0), 0);

  return `
    <section class="app-welcome-banner">
      <div>
        <h2>${b(`Namaskara, ${user.name}!`, `ನಮಸ್ಕಾರ, ${user.name} ಅವರೇ!`)}</h2>
        <p>${b(`Your ${dist.en} farm workspace — minimal, calm, and powered by real market data.`, `ನಿಮ್ಮ ${dist.kn} ಕೃಷಿ ಸೇವಾ ಕೇಂದ್ರ — ಸರಳ ಮತ್ತು ನೈಜ ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ.`)}
        ${wx?.current ? ` • <strong class="mono">${wx.current.tempC}°C</strong> (${esc(wx.current.summary)}, ${wx.sprayAdvisory?.safeToSprayNow ? b('Safe to spray', 'ಸಿಂಪರಣೆಗೆ ಸುರಕ್ಷಿತ') : b('Hold spray', 'ಸಿಂಪರಣೆ ಬೇಡ')})` : ''}</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-lg" data-nav="sell_crops">${icon('plus-circle')} ${b('Sell Crop', 'ಬೆಳೆ ಮಾರಾಟ')}</button>
        <button type="button" class="btn btn-secondary btn-lg" data-nav="help">${icon('help-circle')} ${t('help_btn')}</button>
      </div>
    </section>

    <section class="stats-grid" aria-label="${b('Farm Overview Metrics', 'ಕೃಷಿ ಸಾರಾಂಶ')}">
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Listed Stock', 'ಮಾರಾಟದ ಬೆಳೆ')}</span>
          <span class="stat-badge stat-badge-green">${icon('sprout')}</span>
        </div>
        <div class="stat-value">${totalAvailableQtl > 0 ? `${totalAvailableQtl.toFixed(1)} qtl` : '0 qtl'}</div>
        <div class="stat-meta">${myListings.length} ${b('active lot(s)', 'ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳು')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Buyer Requests', 'ಖರೀದಿ ವಿನಂತಿ')}</span>
          <span class="stat-badge stat-badge-amber">${icon('inbox')}</span>
        </div>
        <div class="stat-value">${pendingReqs.length}</div>
        <div class="stat-meta">${b('Pending response', 'ಉತ್ತರಕ್ಕೆ ಕಾಯುತ್ತಿದೆ')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Active Orders', 'ಪ್ರಗತಿ ಆರ್ಡರ್')}</span>
          <span class="stat-badge stat-badge-blue">${icon('truck')}</span>
        </div>
        <div class="stat-value">${activeOrders.length}</div>
        <div class="stat-meta">${b('Confirmed & fulfilled', 'ದೃಢೀಕೃತ ಆರ್ಡರ್')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Mandi & Weather', 'ಮಂಡಿ ಮತ್ತು ಹವಾಮಾನ')}</span>
          <span class="stat-badge stat-badge-ink">${icon('trending-up')}</span>
        </div>
        <div class="stat-value">${cachedMandi?.summary?.modalPrice ? `₹${cachedMandi.summary.modalPrice}` : (wx?.current ? `${wx.current.tempC}°C` : '—')}</div>
        <div class="stat-meta">${cachedMandi?.summary?.modalPrice ? `${esc(cachedMandi.query?.commodity || '')} / qtl` : b('Tap Mandi or Weather', 'ಲೈವ್ ದರ ಪರಿಶೀಲಿಸಿ')}</div>
      </article>
    </section>

    <section class="card" style="margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px">
      <div>
        <strong>${b('Live Mandi Price Snapshot (Real Data Only)', 'ಇಂದಿನ ಮಂಡಿ ದರ ಸಾರಾಂಶ (ನೈಜ ಮಾಹಿತಿ ಮಾತ್ರ)')}</strong>
        <div class="muted">
          ${cachedMandi?.priceRecords?.length
            ? `${esc(cachedMandi.query?.commodity || '')} @ ${esc(cachedMandi.nearestMandi?.name || '')}: <strong class="mono">₹${cachedMandi.summary?.modalPrice}/qtl</strong> (${esc(cachedMandi.reportedDate || '')})`
            : realListingsSample.length
              ? `${b('Latest active listings:', 'ಇತ್ತೀಚಿನ ರೈತ ಪಟ್ಟಿಗಳು:')} ${realListingsSample.map((l) => `${esc(l.cropName)} ₹${l.pricePerQuintal}/qtl`).join(' • ')}`
              : b('No cached mandi quote loaded yet — fetch live verified rates via Gemini AI.', 'ಇನ್ನೂ ಯಾವುದೇ ಮಂಡಿ ದರ ಲೋಡ್ ಆಗಿಲ್ಲ — Gemini AI ಮೂಲಕ ಲೈವ್ ದರ ಪಡೆಯಿರಿ.')}
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-outline btn-sm" data-nav="weather_advisory">${icon('cloud-sun')} ${b('Weather & Spray', 'ಹವಾಮಾನ')}</button>
        <button type="button" class="btn btn-primary btn-sm" data-nav="mandi_prices">${icon('trending-up')} ${b('Fetch Live Mandi Prices', 'ಲೈವ್ ಮಂಡಿ ದರ ನೋಡಿ')}</button>
      </div>
    </section>

    <section class="feature-box-grid">
      ${cards.map((c) => `
        <article class="feature-box">
          <div class="feature-box-media">
            <img src="${c.img}" alt="${esc(c.title)}" loading="lazy" />
            <div class="feature-box-icon">${icon(c.ic)}</div>
          </div>
          <div class="feature-box-body">
            <h3 class="feature-box-title">${esc(c.title)}</h3>
            <p class="feature-box-desc">${esc(c.desc)}</p>
            <button type="button" class="btn btn-primary btn-block" data-nav="${c.nav}">${esc(c.cta)} &rarr;</button>
          </div>
        </article>
      `).join('')}
    </section>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Simple Farm Profit Calculator', 'ಸರಳ ಬೆಳೆ ಲಾಭದ ಲೆಕ್ಕಾಚಾರ')}</h3>
        <button type="button" class="help-tip-btn" data-help-tip="profit" aria-label="Help about profit calculator">?</button>
      </div>
      <div class="form-row-3">
        <div class="form-group"><label>${b('Area (Acres)', 'ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)')}</label><input type="number" id="calc-acres" value="2" min="0.5" step="0.5" /></div>
        <div class="form-group"><label>${b('Expected Yield (Qtl / Acre)', 'ಇಳುವರಿ (ಕ್ವಿಂಟಾಲ್/ಎಕರೆ)')}</label><input type="number" id="calc-yield" value="12" min="1" /></div>
        <div class="form-group"><label>${b('Expected Price (₹ / Qtl)', 'ನಿರೀಕ್ಷಿತ ದರ (₹/ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="calc-price" value="3600" min="100" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>${b('Total Cost per Acre (₹)', 'ಪ್ರತಿ ಎಕರೆ ವೆಚ್ಚ (₹)')}</label><input type="number" id="calc-cost" value="18000" min="0" /></div>
        <div class="form-group" style="display:flex;align-items:flex-end"><button type="button" class="btn btn-secondary btn-block" id="btn-calc-profit">${b('Calculate Net Profit', 'ನಿವ್ವಳ ಲಾಭ ನೋಡಿ')}</button></div>
      </div>
      <div id="profit-output"></div>
    </div>
  `;
}

function renderSellCrops(user) {
  const step = localUiState.sellStep;
  const d = localUiState.sellDraft;
  const crop = getCropById(d.cropId);
  const dist = getDistrictById(d.district || user.district);
  const steps = [
    b('1. Crop', '1. ಬೆಳೆ'),
    b('2. Photos', '2. ಫೋಟೋ'),
    b('3. Quantity', '3. ಪ್ರಮಾಣ'),
    b('4. Price', '4. ದರ'),
    b('5. Location', '5. ಸ್ಥಳ'),
    b('6. Review', '6. ಪರಿಶೀಲನೆ'),
    b('7. Publish', '7. ಪ್ರಕಟಿಸಿ'),
  ];

  return `
    <div class="card" style="max-width:860px;margin:0 auto">
      <div class="card-header">
        <div>
          <h3 class="card-title">${t('nav_sell_crops')} — ${b(`Step ${step} of 7`, `ಹಂತ ${step} / 7`)}</h3>
          <p class="muted">${b('Follow one easy step at a time.', 'ಒಮ್ಮೆಗೆ ಒಂದು ಸುಲಭ ಹಂತವನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.')}</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="btn-sell-voice-guide">${icon('volume-2')} ${b('Voice Help', 'ಧ್ವನಿ ಮಾರ್ಗದರ್ಶನ')}</button>
      </div>

      <div class="stepper">
        ${steps.map((lbl, idx) => `<div class="step-pill ${idx + 1 === step ? 'active' : idx + 1 < step ? 'done' : ''}">${lbl}</div>`).join('')}
      </div>

      ${step === 1 ? `
        <h4 style="margin-bottom:10px">${b('Step 1: Choose the crop you want to sell', 'ಹಂತ 1: ನೀವು ಮಾರಾಟ ಮಾಡಲು ಬಯಸುವ ಬೆಳೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ')}</h4>
        <div class="category-strip">
          ${KARNATAKA_CROPS.map((c) => `
            <button type="button" class="category-card ${d.cropId === c.id ? 'active' : ''}" data-pick-crop="${c.id}">
              <img src="${getCropImage(c.id)}" alt="${esc(c.en)}" />
              <span>${esc(b(c.en, c.kn))}</span>
            </button>
          `).join('')}
        </div>
        <div class="form-group" style="max-width:360px">
          <label>${b('Crop Quality', 'ಬೆಳೆಯ ಗುಣಮಟ್ಟ')}</label>
          <select id="sd-quality">
            <option value="Grade A" ${d.quality === 'Grade A' ? 'selected' : ''}>Grade A (${b('Best Clean Quality', 'ಉತ್ತಮ ದರ್ಜೆ')})</option>
            <option value="Grade B" ${d.quality === 'Grade B' ? 'selected' : ''}>Grade B (${b('Standard Market', 'ಸಾಮಾನ್ಯ ದರ್ಜೆ')})</option>
            <option value="Organic" ${d.quality === 'Organic' ? 'selected' : ''}>Organic (${b('Natural Farming', 'ಸಾವಯವ ಕೃಷಿ')})</option>
          </select>
        </div>
      ` : ''}

      ${step === 2 ? `
        <h4 style="margin-bottom:10px">${b('Step 2: Upload clear photographs of your harvested crop', 'ಹಂತ 2: ನಿಮ್ಮ ಬೆಳೆಯ ಸ್ಪಷ್ಟ ಫೋಟೋಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ')}</h4>
        <p class="muted" style="margin-bottom:12px">${b('Tip: Take photos in bright daylight showing clean grain or produce.', 'ಸಲಹೆ: ಹಗಲು ಬೆಳಕಿನಲ್ಲಿ ಧಾನ್ಯ ಅಥವಾ ಬೆಳೆ ಸ್ಪಷ್ಟವಾಗಿ ಕಾಣುವಂತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ.')}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input type="file" id="sd-image-file" accept="image/*" style="width:auto" />
          ${d.imageUrl ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-sell-grade-photo">${icon('sparkles')} ${b('AI Quality Check', 'AI ಗುಣಮಟ್ಟ ಪರೀಕ್ಷೆ')}</button>` : ''}
        </div>
        <div id="sell-grade-output" style="margin-top:10px">${d.aiGradeNote ? `<div class="alert alert-info"><span>${esc(d.aiGradeNote)}</span></div>` : ''}</div>
        <div class="preview-box" style="margin-top:12px">
          <img src="${d.imageUrl || getCropImage(d.cropId)}" alt="Crop preview" />
        </div>
      ` : ''}

      ${step === 3 ? `
        <h4 style="margin-bottom:10px">${b('Step 3: Enter available quantity', 'ಹಂತ 3: ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣವನ್ನು ನಮೂದಿಸಿ')}</h4>
        <p class="muted" style="margin-bottom:12px">${b('Example: 1 Quintal = 100 kg (approx. two 50 kg gunny bags).', 'ಉದಾಹರಣೆ: 1 ಕ್ವಿಂಟಾಲ್ = 100 ಕೆ.ಜಿ (50 ಕೆ.ಜಿಯ ಎರಡು ಚೀಲಗಳು).')}</p>
        <div class="form-group" style="max-width:380px">
          <label>${b('Available Quantity (in Quintals)', 'ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್‌ಗಳಲ್ಲಿ)')}</label>
          <input type="number" id="sd-qty" min="1" step="0.5" value="${esc(d.quantityQuintal)}" placeholder="e.g. 25" />
          <div id="sd-qty-kg" class="muted" style="margin-top:6px"></div>
        </div>
      ` : ''}

      ${step === 4 ? `
        <h4 style="margin-bottom:10px">${b('Step 4: Enter your expected selling price', 'ಹಂತ 4: ನಿರೀಕ್ಷಿತ ಮಾರಾಟ ದರವನ್ನು ನಮೂದಿಸಿ')}
          <button type="button" class="help-tip-btn" data-help-tip="price">?</button>
        </h4>
        <p class="muted" style="margin-bottom:12px">${b('Example: If you expect ₹36 per kg, enter ₹3,600 per Quintal.', 'ಉದಾಹರಣೆ: ಕೆ.ಜಿಗೆ ₹36 ಬೇಕಿದ್ದರೆ ಕ್ವಿಂಟಾಲ್‌ಗೆ 3600 ಎಂದು ಬರೆಯಿರಿ.')}</p>
        <div class="form-group" style="max-width:380px">
          <label>${b('Expected Price (₹ per Quintal)', 'ನಿರೀಕ್ಷಿತ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)')}</label>
          <input type="number" id="sd-price" min="100" value="${esc(d.pricePerQuintal)}" placeholder="e.g. 3600" />
          <div id="sd-price-kg" class="muted" style="margin-top:6px"></div>
        </div>
      ` : ''}

      ${step === 5 ? `
        <h4 style="margin-bottom:10px">${b('Step 5: Confirm your Karnataka District & Taluk', 'ಹಂತ 5: ನಿಮ್ಮ ಜಿಲ್ಲೆ ಮತ್ತು ತಾಲೂಕು ಆಯ್ಕೆಮಾಡಿ')}</h4>
        <div class="form-row">
          <div class="form-group">
            <label>${t('district_label')}</label>
            <select id="sd-district">
              ${KARNATAKA_DISTRICTS.map((dt) => `<option value="${dt.id}" ${dt.id === d.district ? 'selected' : ''}>${esc(b(dt.en, dt.kn))}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>${t('taluk_label')}</label>
            <select id="sd-taluk">
              ${dist.taluks.map((tk) => `<option value="${esc(tk)}" ${tk === d.taluk ? 'selected' : ''}>${esc(tk)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>${b('Short Notes (Optional — Variety / Moisture / Bagging)', 'ಹೆಚ್ಚುವರಿ ಮಾಹಿತಿ (ಐಚ್ಛಿಕ — ತಳಿ / ತೇವಾಂಶ)')}</label>
          <textarea id="sd-desc" rows="2" placeholder="e.g. Sun-dried GPU-28 Ragi packed in 50kg bags">${esc(d.description)}</textarea>
        </div>
      ` : ''}

      ${step === 6 || step === 7 ? `
        <h4 style="margin-bottom:12px">${b('Step 6 & 7: Review Everything & Publish', 'ಹಂತ 6 & 7: ಎಲ್ಲ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಪ್ರಕಟಿಸಿ')}</h4>
        <div class="card" style="background:var(--bg-canvas)">
          <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center">
            <img src="${d.imageUrl || getCropImage(d.cropId)}" alt="${esc(crop.en)}" style="width:140px;height:105px;object-fit:cover;border-radius:12px" />
            <div>
              <h3>${esc(b(crop.en, crop.kn))} (${esc(d.quality)})</h3>
              <p class="mono" style="font-size:1.1rem;font-weight:700;color:var(--green-900);margin:4px 0">
                ${esc(d.quantityQuintal || 0)} ${t('quintal')} • ₹${Number(d.pricePerQuintal || 0).toLocaleString('en-IN')} / ${t('quintal')}
              </p>
              <p class="muted">${esc(b(dist.en, dist.kn))}, ${esc(d.taluk)}</p>
              ${d.description ? `<p class="muted">${esc(d.description)}</p>` : ''}
            </div>
          </div>
        </div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;gap:12px;margin-top:22px;flex-wrap:wrap">
        <button type="button" class="btn btn-outline btn-lg" id="btn-sell-prev" ${step === 1 ? 'disabled' : ''}>&larr; ${b('Previous Step', 'ಹಿಂದಿನ ಹಂತ')}</button>
        ${step < 6
          ? `<button type="button" class="btn btn-primary btn-lg" id="btn-sell-next">${b('Next Step', 'ಮುಂದಿನ ಹಂತ')} &rarr;</button>`
          : `<button type="button" class="btn btn-primary btn-lg" id="btn-sell-publish">${icon('check-circle')} ${b('Publish Crop Listing Now', 'ಈಗಲೇ ಮಾರಾಟ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಿ')}</button>`
        }
      </div>
    </div>
  `;
}

function renderMyListings(user, state) {
  const mine = state.listings.filter((l) => l.farmerId === user.uid);
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_my_listings')} (${mine.length})</h3>
        <button class="btn btn-primary btn-sm" data-nav="sell_crops">+ ${t('nav_sell_crops')}</button>
      </div>
      ${
        mine.length
          ? `<div class="listings-grid">
              ${mine.map((l) => {
                const d = getDistrictById(l.district);
                return `
                  <article class="listing-card">
                    <div class="listing-media">
                      <img src="${esc(l.imageUrl)}" alt="${esc(l.cropName)}" />
                      <span class="listing-grade-pill">${esc(l.quality)}</span>
                    </div>
                    <div class="listing-body">
                      <div style="display:flex;justify-content:space-between;align-items:center">
                        <h4>${esc(l.cropName)}</h4>
                        <span class="badge ${l.status === 'active' ? 'badge-green' : l.status === 'flagged' ? 'badge-red' : 'badge-gray'}">${esc(l.status)}</span>
                      </div>
                      <div class="muted">${esc(b(d.en, d.kn))}, ${esc(l.taluk)}</div>
                      <div class="listing-price">₹${Number(l.pricePerQuintal).toLocaleString('en-IN')}/qtl <span class="muted">(${l.quantityQuintal} qtl)</span></div>
                      <div class="listing-actions">
                        <button class="btn btn-outline btn-sm" data-action="edit-listing" data-id="${l.id}">${t('edit')}</button>
                        <button class="btn btn-secondary btn-sm" data-action="toggle-listing" data-id="${l.id}">${l.status === 'active' ? b('Mark Sold', 'ಮಾರಾಟವಾಗಿದೆ') : b('Make Active', 'ಸಕ್ರಿಯಗೊಳಿಸಿ')}</button>
                        <button class="btn btn-danger btn-sm" data-action="delete-listing" data-id="${l.id}">${t('delete')}</button>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>`
          : `<div style="text-align:center;padding:32px">
              <img src="${MINIMAL_ILLUSTRATIONS.hero}" alt="Start selling" style="width:192px;height:192px;object-fit:contain;margin:0 auto 16px;display:block" />
              <p class="muted" style="margin-bottom:16px">${b('You have not published any crops yet. Post your first crop lot in 7 easy steps!', 'ನೀವು ಇನ್ನೂ ಯಾವುದೇ ಬೆಳೆ ಪಟ್ಟಿ ಹಾಕಿಲ್ಲ. 7 ಸುಲಭ ಹಂತಗಳಲ್ಲಿ ಬೆಳೆ ಮಾರಾಟಕ್ಕೆ ಹಾಕಿ!')}</p>
              <button class="btn btn-primary btn-lg" data-nav="sell_crops">+ ${t('nav_sell_crops')}</button>
            </div>`
      }
    </div>
  `;
}

function renderBuyerRequests(user, state) {
  const orders = state.orders.filter((o) => o.farmerId === user.uid && (o.status === 'pending' || o.status === 'negotiating' || o.status === 'rejected'));
  const mandiMedian = summarizeMandiPrices(localUiState.mandiResult?.records || []).median;

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_buyer_requests')} (${orders.length})</h3>
        <span class="badge badge-blue">${b('Phone number shared only after you Accept', 'ನೀವು ಸ್ವೀಕರಿಸಿದ ನಂತರ ಮಾತ್ರ ಫೋನ್ ಹಂಚಿಕೆ')}</span>
      </div>
      ${
        orders.length
          ? orders.map((o) => {
              const listing = state.listings.find((l) => l.id === o.listingId);
              const sug = getNegotiationSuggestion({
                askingPrice: listing?.pricePerQuintal || o.offeredPricePerQuintal,
                offerPrice: o.offeredPricePerQuintal,
                mandiMedian,
                role: 'farmer',
              });
              return `
                <div class="card" style="margin-bottom:14px;background:var(--bg-canvas)">
                  <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:10px">
                    <div>
                      <h4 style="font-size:1.1rem">${esc(o.cropName)} — <span class="mono">${o.quantityQuintal} qtl @ ₹${o.offeredPricePerQuintal}/qtl</span></h4>
                      <div class="muted">${b('Buyer:', 'ಖರೀದಿದಾರ:')} <strong>${esc(o.buyerName)}</strong> • ${b('Total Value:', 'ಒಟ್ಟು ಮೌಲ್ಯ:')} <strong class="mono">₹${Number(o.totalAmount).toLocaleString('en-IN')}</strong></div>
                      ${o.buyerMessage ? `<div style="margin-top:6px;padding:8px 12px;background:#fff;border-radius:8px;border:1px solid var(--border-hairline)">💬 "${esc(o.buyerMessage)}"</div>` : ''}
                    </div>
                    <span class="badge ${o.status === 'rejected' ? 'badge-red' : 'badge-amber'}">${esc(o.status)}</span>
                  </div>
                  ${sug && o.status !== 'rejected' ? `<div class="muted" style="margin-bottom:10px">💡 ${esc(sug.rationale)}</div>` : ''}
                  ${o.status !== 'rejected' ? `
                    <div style="display:flex;gap:10px;flex-wrap:wrap">
                      <button class="btn btn-primary" data-action="accept-order" data-id="${o.id}">${icon('check')} ${t('accept')}</button>
                      <button class="btn btn-secondary" data-action="counter-order" data-id="${o.id}">${icon('repeat')} ${t('negotiate')}</button>
                      <button class="btn btn-danger" data-action="reject-order" data-id="${o.id}">${icon('x')} ${t('reject')}</button>
                      <button class="btn btn-outline" data-action="open-order-chat" data-listing="${o.listingId}" data-buyer="${o.buyerId}" data-farmer="${o.farmerId}">${icon('message-square')} ${b('Chat', 'ಚಾಟ್')}</button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')
          : `<p class="muted">${b('No pending buyer requests right now.', 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಬಾಕಿ ಬೇಡಿಕೆಗಳಿಲ್ಲ.')}</p>`
      }
    </div>
  `;
}

function renderFarmerOrders(user, state) {
  const orders = state.orders.filter((o) => o.farmerId === user.uid && (o.status === 'accepted' || o.status === 'completed'));
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_farmer_orders')} (${orders.length})</h3>
        <span class="badge badge-green">${b('Live Synchronized 8-Stage Tracking', '8-ಹಂತದ ನೈಜ ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್')}</span>
      </div>
      ${orders.length ? orders.map((o) => {
        const buyerPhone = getVisiblePhone(o.buyerId, user, state.users, state.orders);
        const stIdx = resolveStageIndex(o);
        const nextStage = stIdx < 6 ? ORDER_STAGES[stIdx + 1] : null;
        return `
          <div class="card" style="margin-bottom:16px;background:var(--bg-canvas)">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
              <div>
                <h4>${esc(o.cropName)} — <span class="mono">${o.quantityQuintal} qtl @ ₹${o.offeredPricePerQuintal}/qtl</span></h4>
                <div class="muted">${b('Buyer:', 'ಖರೀದಿದಾರ:')} <strong>${esc(o.buyerName)}</strong> • ${b('Total:', 'ಒಟ್ಟು:')} <strong class="mono">₹${Number(o.totalAmount).toLocaleString('en-IN')}</strong></div>
                <div class="muted">${b('Buyer Phone:', 'ಖರೀದಿದಾರರ ಫೋನ್:')} ${buyerPhone ? `<span class="mono text-green">${esc(buyerPhone)}</span>` : t('phone_masked')}</div>
                ${o.paymentStatus ? `<div class="muted">${b('Payment Status:', 'ಪಾವತಿ ಸ್ಥಿತಿ:')} <strong>${esc(o.paymentStatus)}</strong> ${o.transactionId ? `(${esc(o.transactionId)})` : ''}</div>` : ''}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start">
                <button class="btn btn-outline btn-sm" data-action="open-order-chat" data-listing="${o.listingId}" data-buyer="${o.buyerId}" data-farmer="${o.farmerId}">${b('Chat', 'ಚಾಟ್')}</button>
                <button class="btn btn-secondary btn-sm" data-action="download-invoice" data-id="${o.id}">${t('download_pdf')}</button>
                ${!o.ratedByFarmer ? `<button class="btn btn-outline btn-sm" data-action="rate-order" data-id="${o.id}" data-target="${o.buyerId}">${b('Rate Buyer', 'ರೇಟಿಂಗ್ ನೀಡಿ')}</button>` : ''}
              </div>
            </div>
            ${renderOrderTimeline(o)}
            ${nextStage && o.status !== 'completed' ? `
              <button type="button" class="btn btn-primary btn-sm" data-action="advance-stage" data-id="${o.id}" data-next="${stIdx + 1}" data-key="${nextStage.key}">
                ${b(`Mark Stage: ${nextStage.en}`, `ಮುಂದಿನ ಹಂತ: ${nextStage.kn}`)} &rarr;
              </button>
            ` : ''}
          </div>
        `;
      }).join('') : `<p class="muted">${b('No confirmed orders yet. Accept a buyer request first.', 'ಇನ್ನೂ ಯಾವುದೇ ದೃಢೀಕೃತ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ.')}</p>`}
    </div>
  `;
}

function renderDiseaseScanner(user, state) {
  const scan = localUiState.lastScan;
  const myScans = state.scans.filter((s) => s.userId === user.uid).slice(0, 5);
  return `
    <div class="alert alert-warn">
      <div><strong>${b('Important Medical/Crop Notice:', 'ಪ್ರಮುಖ ಸೂಚನೆ:')}</strong> ${t('ai_disclaimer')}</div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <h4 style="margin-bottom:8px">${b('How to take a clear leaf photo (6 Simple Steps):', 'ಸ್ಪಷ್ಟ ಎಲೆಯ ಫೋಟೋ ತೆಗೆಯುವ ವಿಧಾನ (6 ಸರಳ ಹಂತಗಳು):')}</h4>
      <p class="muted">${b('1. Select your crop • 2. Hold a single leaf in bright daylight • 3. Capture or upload photo • 4. Tap Analyse Crop • 5. Read recommendations • 6. Download PDF report for RSK.', '1. ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ • 2. ಹಗಲು ಬೆಳಕಿನಲ್ಲಿ ಒಂದೇ ಎಲೆಯ ಫೋಟೋ ತೆಗೆಯಿರಿ • 3. ವಿಶ್ಲೇಷಿಸಿ ಒತ್ತಿರಿ • 4. ಸಲಹೆ ಓದಿ ಮತ್ತು PDF ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.')}</p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${t('nav_disease_scanner')}</h3>
          <span class="badge badge-green">Gemini Vision AI</span>
        </div>
        <div class="form-group">
          <label>${b('1. Select Crop', '1. ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ')}</label>
          <select id="scan-crop">
            ${KARNATAKA_CROPS.map((c) => `<option value="${esc(c.en)}">${esc(b(c.en, c.kn))}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${b('Notes (Optional — spots, curling, insects)', 'ಗಮನಿಸಿದ ಲಕ್ಷಣಗಳು (ಐಚ್ಛಿಕ)')}</label>
          <input type="text" id="scan-notes" placeholder="e.g. Brown spots after rain" />
        </div>
        <div class="dropzone" id="scan-dropzone">
          <p><strong>${b('2. Tap here to upload leaf photo', '2. ಎಲೆಯ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಲು ಇಲ್ಲಿ ಒತ್ತಿರಿ')}</strong></p>
          <input type="file" id="scan-file" accept="image/*" class="hidden" />
        </div>
        <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">
          <button type="button" class="btn btn-outline" id="btn-start-camera">${icon('camera')} ${b('Open Camera', 'ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ')}</button>
          <button type="button" class="btn btn-secondary hidden" id="btn-capture-camera">${b('Capture Photo', 'ಫೋಟೋ ತೆಗೆಯಿರಿ')}</button>
          <button type="button" class="btn btn-primary" id="btn-run-scan" ${localUiState.lastImageUrl ? '' : 'disabled'}>${icon('scan-line')} ${b('3. Analyse Crop', '3. ಬೆಳೆ ವಿಶ್ಲೇಷಿಸಿ')}</button>
        </div>
        <div class="preview-box" style="margin-top:14px">
          <video id="scan-video" class="hidden" autoplay playsinline></video>
          ${localUiState.lastImageUrl ? `<img id="scan-preview-img" src="${localUiState.lastImageUrl}" alt="Leaf preview" />` : `<span class="muted">${b('No leaf photo selected yet', 'ಇನ್ನೂ ಎಲೆಯ ಚಿತ್ರ ಆಯ್ಕೆಯಾಗಿಲ್ಲ')}</span>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${b('4–6. Screening Result & PDF Report', '4–6. ತಪಾಸಣೆ ವರದಿ ಮತ್ತು PDF')}</h3>
          ${scan ? `<button class="btn btn-secondary btn-sm" id="btn-download-scan-pdf">${t('download_pdf')}</button>` : ''}
        </div>
        ${
          scan
            ? `
              <div class="alert ${scan.uncertain ? 'alert-warn' : 'alert-info'}">
                <div>
                  <strong>${esc(scan.possibleCondition)}</strong>
                  <div class="muted">${scan.confidencePct !== null && scan.confidencePct !== undefined ? `${b('Confidence:', 'ಅಂದಾಜು:')} <span class="mono">${scan.confidencePct}%</span> • ` : ''}${esc(scan.source)}</div>
                </div>
              </div>
              <p style="margin-bottom:10px"><strong>${b('Explanation:', 'ವಿವರಣೆ:')}</strong> ${esc(scan.explanation)}</p>
              ${(scan.symptoms || []).length ? `<p><strong>${b('Symptoms:', 'ಲಕ್ಷಣಗಳು:')}</strong></p><ul>${scan.symptoms.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
              <p><strong>${b('Recommendations:', 'ಸಲಹೆಗಳು:')}</strong></p>
              <ul>${(scan.prevention || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
              <div style="margin-top:12px;display:flex;gap:8px">
                <button class="btn btn-outline btn-xs" id="btn-scan-feedback-good">👍 ${b('Helpful', 'ಉಪಯುಕ್ತ')}</button>
                <button class="btn btn-outline btn-xs" id="btn-scan-feedback-bad">👎 ${b('Inaccurate', 'ಸರಿಯಿಲ್ಲ')}</button>
              </div>
            `
            : `<p class="muted">${b('Select a crop and upload a leaf photo on the left to view recommendations and download a PDF health report.', 'ವರದಿ ಮತ್ತು PDF ಪಡೆಯಲು ಎಡಭಾಗದಲ್ಲಿ ಎಲೆಯ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.')}</p>`
        }
        ${myScans.length ? `<hr style="border:none;border-top:1px solid var(--border-hairline);margin:16px 0"/><h4>${b('Recent Scans', 'ಇತ್ತೀಚಿನ ತಪಾಸಣೆಗಳು')}</h4>${myScans.map((s) => `<div class="muted" style="padding:4px 0">${esc(s.cropName)}: <strong>${esc(s.possibleCondition)}</strong></div>`).join('')}` : ''}
      </div>
    </div>
  `;
}

function renderCropWizard() {
  const step = localUiState.wizardStep;
  const d = localUiState.wizardData;
  const steps = [b('1. Location', '1. ಸ್ಥಳ'), b('2. Soil', '2. ಮಣ್ಣು'), b('3. Season', '3. ಹಂಗಾಮು'), b('4. Water & Area', '4. ನೀರು'), b('5. Advice', '5. ಸಲಹೆ')];
  const dist = getDistrictById(d.districtId);
  const rec = step === 5 ? recommendCrops(d) : null;

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_crop_wizard')}</h3>
        <span class="badge badge-amber">${b('Verify with Local RSK', 'RSK ಅಧಿಕಾರಿಯೊಂದಿಗೆ ದೃಢೀಕರಿಸಿ')}</span>
      </div>
      <div class="stepper">${steps.map((lbl, idx) => `<div class="step-pill ${idx + 1 === step ? 'active' : idx + 1 < step ? 'done' : ''}">${lbl}</div>`).join('')}</div>
      ${step === 1 ? `<div class="form-group" style="max-width:440px"><label>${t('district_label')}</label><select id="wiz-district">${KARNATAKA_DISTRICTS.map((dt) => `<option value="${dt.id}" ${dt.id === d.districtId ? 'selected' : ''}>${esc(b(dt.en, dt.kn))} (${esc(dt.zone)})</option>`).join('')}</select></div>` : ''}
      ${step === 2 ? `<div class="form-group" style="max-width:440px"><label>${b('Soil Type', 'ಮಣ್ಣಿನ ವಿಧ')}</label><select id="wiz-soil">${['Red Loamy', 'Black Cotton', 'Sandy Loam', 'Clay Loam', 'Laterite', 'Alluvial', 'Forest Loam'].map((s) => `<option value="${s}" ${s === d.soilType ? 'selected' : ''}>${s}</option>`).join('')}</select></div>` : ''}
      ${step === 3 ? `<div class="form-group" style="max-width:440px"><label>${b('Season', 'ಹಂಗಾಮು')}</label><select id="wiz-season"><option value="Kharif" ${d.season === 'Kharif' ? 'selected' : ''}>Kharif / Mungaru (June–Oct)</option><option value="Rabi" ${d.season === 'Rabi' ? 'selected' : ''}>Rabi / Hingaru (Oct–Feb)</option><option value="Summer" ${d.season === 'Summer' ? 'selected' : ''}>Summer / Besige (Feb–May)</option><option value="Perennial" ${d.season === 'Perennial' ? 'selected' : ''}>Perennial</option></select></div>` : ''}
      ${step === 4 ? `
        <div class="form-row" style="max-width:640px">
          <div class="form-group"><label>${b('Water Availability', 'ನೀರಿನ ಲಭ್ಯತೆ')}</label><select id="wiz-water"><option value="Low" ${d.waterAvailability === 'Low' ? 'selected' : ''}>Low (Rainfed)</option><option value="Medium" ${d.waterAvailability === 'Medium' ? 'selected' : ''}>Medium (Borewell / Drip)</option><option value="High" ${d.waterAvailability === 'High' ? 'selected' : ''}>High (Canal / Assured)</option></select></div>
          <div class="form-group"><label>${b('Farm Size (Acres)', 'ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)')}</label><input type="number" id="wiz-acres" value="${d.farmSizeAcres}" min="0.5" step="0.5" /></div>
        </div>
        <div class="form-group" style="max-width:440px"><label>${b('Goal', 'ಗುರಿ')}</label><select id="wiz-goal"><option value="balanced" ${d.goal === 'balanced' ? 'selected' : ''}>Balanced Yield</option><option value="quick_cash" ${d.goal === 'quick_cash' ? 'selected' : ''}>Short Cycle (≤115d)</option><option value="high_value" ${d.goal === 'high_value' ? 'selected' : ''}>High Value Crop</option></select></div>
      ` : ''}
      ${step === 5 && rec ? `
        <div class="grid-3">
          ${rec.recommendations.map((item, i) => `
            <div class="card" style="background:var(--bg-canvas)">
              <span class="badge badge-green">#${i + 1} ${item.score}% Match</span>
              <h4 style="margin-top:8px">${esc(b(item.crop.en, item.crop.kn))}</h4>
              <p class="muted" style="margin:6px 0">${item.reasons.map(esc).join(' • ')}</p>
            </div>
          `).join('')}
        </div>
      ` : ''}
      <div style="display:flex;justify-content:space-between;margin-top:20px">
        <button type="button" class="btn btn-outline" id="btn-wiz-prev" ${step === 1 ? 'disabled' : ''}>${b('Previous', 'ಹಿಂದಿನ')}</button>
        ${step < 5 ? `<button type="button" class="btn btn-primary" id="btn-wiz-next">${b('Next Step', 'ಮುಂದಿನ ಹಂತ')}</button>` : `<button type="button" class="btn btn-secondary" id="btn-wiz-reset">${b('Start Over', 'ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ')}</button>`}
      </div>
    </div>
  `;
}

function renderMandiPrices(user) {
  const activeDistId = localUiState.mandiFilterDistrict || user.district || 'belagavi';
  const targetMandi = resolveTargetMandiForDistrict(
    activeDistId,
    localUiState.mandiFilterMarket,
    localUiState.userCoords
  );
  const explanationLang = localUiState.mandiLanguage || getLang() || 'kn';
  const res = localUiState.mandiResult;
  const records = res?.priceRecords || [];
  const summary = res?.summary || { minPrice: null, maxPrice: null, modalPrice: null, recordCount: 0 };
  const displayedNearest = res?.nearestMandi?.name
    ? { market: res.nearestMandi.name, district: res.nearestMandi.district }
    : targetMandi;

  const statusBadgeMap = {
    verified: { cls: 'badge-green', label: b('Verified Live Sources', 'ದೃಢೀಕೃತ ನೈಜ ದರ') },
    partially_verified: { cls: 'badge-amber', label: b('Partially Verified', 'ಭಾಗಶಃ ದೃಢೀಕೃತ') },
    unavailable: { cls: 'badge-gray', label: b('No Verified Current Price', 'ದರ ಲಭ್ಯವಿಲ್ಲ') },
    search_failed: { cls: 'badge-red', label: b('Search Unavailable', 'ಹುಡುಕಾಟ ವಿಫಲವಾಗಿದೆ') },
  };
  const statusInfo = res ? statusBadgeMap[res.verificationStatus] || statusBadgeMap.unavailable : null;
  const searchedTimeStr = res?.searchedAt
    ? new Date(res.searchedAt).toLocaleString(getLang() === 'kn' ? 'kn-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">${b('Live Mandi Prices – Gemini AI Intelligence', 'ಲೈವ್ ಮಂಡಿ ದರಗಳು – Gemini AI ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ')}</h3>
          <p class="muted">${b('Grounded real-time Karnataka APMC price lookup powered securely by the KrishiAI Central Backend.', 'ಕರ್ನಾಟಕದ APMC ಮಂಡಿ ದರಗಳನ್ನು Gemini Google Search ಮೂಲಕ ಸುರಕ್ಷಿತವಾಗಿ ಪರಿಶೀಲಿಸಿ.')}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-outline btn-sm" id="btn-mandi-gps">${icon('map-pin')} ${b('Detect My District GPS', 'GPS ಬಳಸಿ')}</button>
          <button type="button" class="btn btn-primary" id="btn-fetch-mandi" ${localUiState.mandiLoading ? 'disabled' : ''}>
            ${icon('sparkles')} ${localUiState.mandiLoading ? b('Searching Live Prices...', 'ನೈಜ ದರ ಹುಡುಕಲಾಗುತ್ತಿದೆ...') : b('Fetch Prices with Gemini AI', 'Gemini AI ಮೂಲಕ ದರ ಪಡೆಯಿರಿ')}
          </button>
          ${res ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-retry-mandi" ${localUiState.mandiLoading ? 'disabled' : ''}>${icon('refresh-cw')} ${b('Fresh Search', 'ಮತ್ತೆ ಹುಡುಕಿ')}</button>` : ''}
        </div>
      </div>

      <div class="form-row-3" style="margin-bottom:12px">
        <div class="form-group">
          <label>${b('Commodity', 'ಬೆಳೆ')}</label>
          <select id="mandi-crop-filter">
            ${KARNATAKA_CROPS.map((c) => `<option value="${c.id}" ${localUiState.mandiFilterCrop === c.id ? 'selected' : ''}>${esc(b(c.en, c.kn))}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${b('District (Karnataka)', 'ಜಿಲ್ಲೆ (ಕರ್ನಾಟಕ)')}</label>
          <select id="mandi-dist-filter">
            ${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${activeDistId === d.id ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${b('Nearest Mandi (Auto from District)', 'ಹತ್ತಿರದ ಮಂಡಿ')}</label>
          <div style="padding:10px 12px;background:var(--bg-canvas);border:1px solid var(--border-hairline);border-radius:10px">
            <strong>${esc(targetMandi.market)}</strong> (${esc(targetMandi.district)})
            ${targetMandi.distanceKm !== null && targetMandi.distanceKm !== undefined ? `<span class="muted mono"> • ${targetMandi.distanceKm} km</span>` : ''}
          </div>
        </div>
      </div>

      <div class="form-row-3" style="margin-bottom:16px">
        <div class="form-group">
          <label>${b('Market / APMC (Optional Override)', 'ಮಂಡಿ / APMC ಹೆಸರು (ಐಚ್ಛಿಕ)')}</label>
          <input type="text" id="mandi-market-filter" value="${esc(localUiState.mandiFilterMarket)}" placeholder="${esc(targetMandi.market)}" />
        </div>
        <div class="form-group">
          <label>${b('Variety (Optional)', 'ತಳಿ / ವಿಧ (ಐಚ್ಛಿಕ)')}</label>
          <input type="text" id="mandi-variety-filter" value="${esc(localUiState.mandiFilterVariety)}" placeholder="${b('e.g. Bunny, DCH-32, FAQ', 'ಉದಾ: ಬನ್ನಿ, ಸ್ಥಳೀಯ, FAQ')}" />
        </div>
        <div class="form-row" style="gap:10px;margin-bottom:0">
          <div class="form-group">
            <label>${b('Date (Optional)', 'ದಿನಾಂಕ (ಐಚ್ಛಿಕ)')}</label>
            <input type="date" id="mandi-date-filter" value="${esc(localUiState.mandiFilterDate)}" />
          </div>
          <div class="form-group">
            <label>${b('Summary Language', 'ವಿವರಣೆಯ ಭಾಷೆ')}</label>
            <select id="mandi-lang-filter">
              <option value="kn" ${explanationLang === 'kn' ? 'selected' : ''}>ಕನ್ನಡ (Kannada)</option>
              <option value="en" ${explanationLang === 'en' ? 'selected' : ''}>English</option>
              <option value="hi" ${explanationLang === 'hi' ? 'selected' : ''}>हिन्दी (Hindi)</option>
              <option value="ta" ${explanationLang === 'ta' ? 'selected' : ''}>தமிழ் (Tamil)</option>
              <option value="te" ${explanationLang === 'te' ? 'selected' : ''}>తెలుగు (Telugu)</option>
              <option value="mr" ${explanationLang === 'mr' ? 'selected' : ''}>मराठी (Marathi)</option>
            </select>
          </div>
        </div>
      </div>

      ${localUiState.mandiLoading ? `
        <div class="alert alert-info" style="margin-bottom:16px">
          <span><strong>${b('Searching verified public mandi prices...', 'ದೃಢೀಕೃತ ಸಾರ್ವಜನಿಕ ಮಂಡಿ ದರಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ...')}</strong> ${b('Gemini AI is checking APMC / eNAM / Agmarknet reports via Google Search.', 'Gemini AI Google Search ಮೂಲಕ ಇತ್ತೀಚಿನ ವರದಿಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದೆ.')}</span>
        </div>
      ` : ''}

      ${res ? `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;padding:10px 14px;background:var(--bg-canvas);border:1px solid var(--border-hairline);border-radius:10px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <span class="badge ${statusInfo.cls}">${esc(statusInfo.label)}</span>
            ${res.cacheHit ? `<span class="badge badge-blue">${b('Cached (Recent)', 'ಇತ್ತೀಚಿನ ಕ್ಯಾಶ್')}</span>` : ''}
            ${res.reportedDate ? `<span class="muted">${b('Reported Date:', 'ವರದಿ ದಿನಾಂಕ:')} <strong class="mono">${esc(res.reportedDate)}</strong></span>` : ''}
          </div>
          <div class="muted">${b('Last Searched:', 'ಕೊನೆಯ ಹುಡುಕಾಟ:')} <span class="mono">${esc(searchedTimeStr)}</span></div>
        </div>
      ` : ''}

      ${res?.error ? `
        <div class="alert alert-warn" style="margin-bottom:14px">
          <span>${esc(res.error)}</span>
          <button type="button" class="btn btn-outline btn-xs" id="btn-inline-retry-mandi">${b('Retry Search', 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ')}</button>
        </div>
      ` : ''}

      ${res?.discrepancyNote ? `
        <div class="alert alert-warn" style="margin-bottom:14px">
          <span><strong>${b('Source Discrepancy Note:', 'ಮೂಲಗಳ ದರ ವ್ಯತ್ಯಾಸ ಸೂಚನೆ:')}</strong> ${esc(res.discrepancyNote)}</span>
        </div>
      ` : ''}

      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card">
          <div class="stat-label">${b('Min Price', 'ಕನಿಷ್ಠ ದರ')}</div>
          <div class="stat-value">${summary.minPrice ? `₹${summary.minPrice.toLocaleString('en-IN')}` : '—'}</div>
          <div class="muted" style="font-size:0.8rem">per quintal</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${b('Max Price', 'ಗರಿಷ್ಠ ದರ')}</div>
          <div class="stat-value">${summary.maxPrice ? `₹${summary.maxPrice.toLocaleString('en-IN')}` : '—'}</div>
          <div class="muted" style="font-size:0.8rem">per quintal</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${b('Modal Price', 'ಮಾದರಿ ದರ')}</div>
          <div class="stat-value">${summary.modalPrice ? `₹${summary.modalPrice.toLocaleString('en-IN')}` : '—'}</div>
          <div class="muted" style="font-size:0.8rem">per quintal</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${b('Nearest Mandi', 'ಹತ್ತಿರದ ಮಂಡಿ')}</div>
          <div class="stat-value" style="font-size:1.1rem;line-height:1.35">${esc(displayedNearest.market)}</div>
          <div class="muted" style="font-size:0.8rem">${esc(displayedNearest.district)}</div>
        </div>
      </div>

      ${res?.summaryText ? `
        <div class="card" style="background:var(--bg-canvas);margin-bottom:16px">
          <strong style="display:block;margin-bottom:4px">${b('AI Market Summary', 'AI ಮಾರುಕಟ್ಟೆ ಸಾರಾಂಶ')}</strong>
          <p style="margin:0">${esc(res.summaryText)}</p>
        </div>
      ` : ''}

      ${records.length ? `
        <div class="table-wrap" style="margin-bottom:16px">
          <table>
            <thead>
              <tr>
                <th>${b('Mandi', 'ಮಂಡಿ')}</th>
                <th>${b('Variety', 'ತಳಿ')}</th>
                <th>${b('Min Price', 'ಕನಿಷ್ಠ ದರ')}</th>
                <th>${b('Max Price', 'ಗರಿಷ್ಠ ದರ')}</th>
                <th>${b('Modal Price', 'ಮಾದರಿ ದರ')}</th>
                <th>${b('Date', 'ದಿನಾಂಕ')}</th>
              </tr>
            </thead>
            <tbody>
              ${records.map((r) => `
                <tr>
                  <td><strong>${esc(r.mandi)}</strong><div class="muted" style="font-size:0.8rem">${esc(r.district)}</div></td>
                  <td>${esc(r.variety || 'Standard')}${r.arrivalNote ? `<div class="muted" style="font-size:0.78rem">${esc(r.arrivalNote)}</div>` : ''}</td>
                  <td class="mono">₹${Number(r.minPrice).toLocaleString('en-IN')} / ${esc(r.unit || 'quintal')}</td>
                  <td class="mono">₹${Number(r.maxPrice).toLocaleString('en-IN')} / ${esc(r.unit || 'quintal')}</td>
                  <td class="mono"><strong>₹${Number(r.modalPrice).toLocaleString('en-IN')} / ${esc(r.unit || 'quintal')}</strong></td>
                  <td class="mono">${esc(r.reportedDate || 'Recent')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="card" style="background:var(--bg-canvas);text-align:center;padding:24px;margin-bottom:16px">
          <p class="muted" style="margin:0">
            ${res
              ? b('No verified live price records were returned for this selection. KrishiAI never fabricates missing prices.', 'ಈ ಆಯ್ಕೆಗೆ ಯಾವುದೇ ದೃಢೀಕೃತ ಲೈವ್ ದರ ದಾಖಲೆಗಳು ಲಭ್ಯವಾಗಿಲ್ಲ. KrishiAI ನಕಲಿ ದರಗಳನ್ನು ತೋರಿಸುವುದಿಲ್ಲ.')
              : b('Choose your crop and district above, then click "Fetch Prices with Gemini AI" to retrieve grounded live mandi rates.', 'ಮೇಲೆ ಬೆಳೆ ಮತ್ತು ಜಿಲ್ಲೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ, ನಂತರ ಲೈವ್ ಮಂಡಿ ದರಗಳನ್ನು ಪಡೆಯಲು "Gemini AI ಮೂಲಕ ದರ ಪಡೆಯಿರಿ" ಬಟನ್ ಒತ್ತಿರಿ.')}
          </p>
        </div>
      `}

      ${(res?.sources || []).length ? `
        <div style="border-top:1px solid var(--border-hairline);padding-top:14px">
          <h4 style="margin-bottom:8px">${b('Verified Grounding Sources', 'ದೃಢೀಕೃತ ಮಾಹಿತಿ ಮೂಲಗಳು')} (${res.sources.length})</h4>
          <ul style="margin:0;padding-left:18px;display:grid;gap:6px">
            ${res.sources.map((src) => {
              let host = '';
              try { host = new URL(src.url).hostname; } catch { host = src.url; }
              return `
                <li>
                  <a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--green-700);font-weight:500;text-decoration:underline">${esc(src.title)}</a>
                  <span class="muted" style="font-size:0.85rem"> (${esc(host)}${src.publishedDate ? ` • ${esc(src.publishedDate)}` : ''})</span>
                </li>
              `;
            }).join('')}
          </ul>
        </div>
      ` : ''}

      <div style="border-top:1px solid var(--border-hairline);padding-top:14px;margin-top:14px">
        <h4 style="margin-bottom:8px">${b('Historical Mandi & Listing Price Log (Real Observed Data Only)', 'ಐತಿಹಾಸಿಕ ಮಂಡಿ ಮತ್ತು ಬೆಳೆ ದರ ದಾಖಲೆ')}</h4>
        ${(() => {
          const hist = JSON.parse(localStorage.getItem('krishiai_mandi_hist_v1') || '[]')
            .filter((h) => !localUiState.mandiFilterCrop || h.commodityId === localUiState.mandiFilterCrop);
          if (!hist.length) {
            return `<p class="muted">${b('Not enough historical APMC dates collected yet for this crop. Each live Gemini search automatically logs real observed dates here.', 'ಈ ಬೆಳೆಗೆ ಇನ್ನೂ ಸಾಕಷ್ಟು ಐತಿಹಾಸಿಕ ದಿನಾಂಕಗಳು ಸಂಗ್ರಹವಾಗಿಲ್ಲ. ಪ್ರತಿ ಲೈವ್ ಹುಡುಕಾಟವೂ ಇಲ್ಲಿ ದಾಖಲಾಗುತ್ತದೆ.')}</p>`;
          }
          return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Commodity</th><th>APMC</th><th>Modal Price</th></tr></thead><tbody>${hist.slice(0, 10).map((h) => `<tr><td class="mono">${esc(h.date)}</td><td>${esc(h.commodity)}</td><td>${esc(h.mandi)}</td><td class="mono">₹${Number(h.modalPrice).toLocaleString('en-IN')}/qtl</td></tr>`).join('')}</tbody></table></div>`;
        })()}
      </div>
    </div>
  `;
}

function renderAgriShops(user) {
  const dist = getDistrictById(user.district);
  const origin = localUiState.userCoords || { lat: dist.lat, lng: dist.lng };
  const rskSorted = AGRI_CENTERS.map((c) => ({ ...c, source: 'Verified RSK / KVK', distanceKm: Math.round(haversineKm(origin.lat, origin.lng, c.lat, c.lng)) })).sort((a, b2) => a.distanceKm - b2.distanceKm);
  const osmShops = localUiState.osmAgriShops || [];
  const combined = [...osmShops, ...rskSorted];

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_agri_shops')}</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" id="btn-load-osm-shops">${icon('search')} ${b('Search Live OpenStreetMap Shops', 'ಲೈವ್ OSM ಅಂಗಡಿ ಹುಡುಕಿ')}</button>
          <button class="btn btn-outline btn-sm" id="btn-detect-gps">${icon('map-pin')} ${b('Use My Live GPS', 'ನನ್ನ GPS ಸ್ಥಳ ಬಳಸಿ')}</button>
        </div>
      </div>
      <div id="shops-leaflet-map" class="leaflet-map-box" style="height:290px;margin-bottom:16px"></div>
      <div class="grid-2">
        ${combined.map((c) => `
          <div class="card" style="background:var(--bg-canvas)">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span class="badge badge-green">${esc(c.type || c.category || 'Agri')}</span><strong class="mono">${c.distanceKm} km</strong></div>
            <h4>${esc(c.name)}</h4>
            <p class="muted" style="margin:6px 0">${c.services ? c.services.map(esc).join(' • ') : esc(c.address || c.source || '')}</p>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="mono muted">${esc(c.phone || c.source || '')}</span>
              <a class="btn btn-outline btn-xs" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}">${b('Directions', 'ದಾರಿ ನಕ್ಷೆ')}</a>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderLandRecords(user) {
  const dist = getDistrictById(user.district);
  const saved = JSON.parse(localStorage.getItem(`krishiai_land_${user.uid}`) || '[]');
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('Karnataka Bhoomi RTC / Pahani & UTAR', 'ಕರ್ನಾಟಕ ಭೂಮಿ RTC / ಪಹಣಿ ಮತ್ತು ಉತಾರ್')}</h3></div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <a class="btn btn-primary" target="_blank" rel="noopener" href="https://landrecords.karnataka.gov.in/Service2/">${b('View Bhoomi RTC / Pahani (Service 2)', 'ಭೂಮಿ RTC / ಪಹಣಿ ನೋಡಿ')}</a>
          <a class="btn btn-outline" target="_blank" rel="noopener" href="https://landrecords.karnataka.gov.in/Service84/">${b('View i-RTC (Digitally Signed)', 'ಡಿಜಿಟಲ್ ಸಹಿ i-RTC')}</a>
          <a class="btn btn-outline" target="_blank" rel="noopener" href="https://landrecords.karnataka.gov.in/">${b('Bhoomi Mutation & Revenue Portal', 'ಮ್ಯುಟೇಶನ್ ಮತ್ತು ಭೂಮಿ ಪೋರ್ಟಲ್')}</a>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">${b('My Land Reference Notebook', 'ನನ್ನ ಜಮೀನು ಸರ್ವೆ ದಾಖಲೆಗಳು')}</h3></div>
        <form id="form-land-note">
          <div class="form-row">
            <div class="form-group"><label>${b('Survey / Hissa No.', 'ಸರ್ವೆ ಸಂಖ್ಯೆ')}</label><input type="text" id="land-survey" required placeholder="42/2A" /></div>
            <div class="form-group"><label>${b('Extent (Acres)', 'ವಿಸ್ತೀರ್ಣ')}</label><input type="text" id="land-extent" required placeholder="2 Acres 15 Guntas" /></div>
          </div>
          <div class="form-group"><label>${b('Village / Taluk', 'ಗ್ರಾಮ / ತಾಲೂಕು')}</label><input type="text" id="land-place" required value="${esc(`${dist.en} - ${user.taluk}`)}" /></div>
          <button type="submit" class="btn btn-secondary btn-sm">${t('save')}</button>
        </form>
        <div style="margin-top:12px">
          ${saved.map((r, i) => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-hairline)"><div><strong>Sy. ${esc(r.survey)}</strong> (${esc(r.extent)})<div class="muted">${esc(r.place)}</div></div><button class="btn btn-ghost btn-xs" data-action="del-land" data-idx="${i}">&times;</button></div>`).join('') || `<p class="muted">${b('No saved survey notes yet.', 'ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆ ಉಳಿಸಿಲ್ಲ.')}</p>`}
        </div>
      </div>
    </div>
  `;
}

function renderSchemes(user, state) {
  const schemes = (state.schemes || []).filter((s) => s.active !== false);
  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${b('Government Scheme Eligibility Checker', 'ಸರ್ಕಾರಿ ಯೋಜನೆ ಅರ್ಹತೆ ಪರಿಶೀಲನೆ')}</h3></div>
      <div class="form-row-3">
        <div class="form-group"><label>${b('Primary Crop', 'ಪ್ರಮುಖ ಬೆಳೆ')}</label><select id="elig-crop">${KARNATAKA_CROPS.map((c) => `<option value="${c.id}">${esc(b(c.en, c.kn))}</option>`).join('')}</select></div>
        <div class="form-group"><label>${b('Land Holding (Acres)', 'ಜಮೀನು (ಎಕರೆ)')}</label><input type="number" id="elig-acres" value="2.5" min="0.5" step="0.5" /></div>
        <div class="form-group" style="display:flex;align-items:flex-end"><button type="button" class="btn btn-primary btn-block" id="btn-check-elig">${b('Check Eligibility', 'ಅರ್ಹತೆ ನೋಡಿ')}</button></div>
      </div>
    </div>
    <div class="grid-2" style="margin-top:16px">
      ${schemes.map((s) => `
        <div class="card scheme-card" data-crops="${esc((s.eligibleCrops || ['all']).join(','))}" data-max-acres="${s.maxLandAcres || 100}">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span class="badge badge-green">${esc(s.authority)}</span><span class="badge badge-gray elig-status">${b('Check', 'ಪರಿಶೀಲಿಸಿ')}</span></div>
          <h4>${esc(b(s.en, s.kn))}</h4>
          <p style="margin:8px 0;font-weight:700;color:var(--green-900)">${esc(s.benefit)}</p>
          <p class="muted" style="margin-bottom:12px">${esc(s.summary)}</p>
          <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${esc(s.url)}">${b('Official Website', 'ಅಧಿಕೃತ ವೆಬ್‌ಸೈಟ್')} &rarr;</a>
        </div>
      `).join('')}
    </div>
  `;
}

function renderVoiceAssistant() {
  const lang = getLang();
  return `
    <div class="alert alert-info"><span>${t('ai_disclaimer')}</span></div>
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_voice_assistant')}</h3>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-voice-mic">${icon('mic')} ${b('Speak Question', 'ಮಾತನಾಡಿ ಕೇಳಿ')}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-voice-clear">${b('Clear', 'ಅಳಿಸಿ')}</button>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="quick-chip voice-prompt-chip">${lang === 'kn' ? 'ಮಂಡ್ಯದಲ್ಲಿ ರಾಗಿ ಬೆಳೆಗೆ ಉತ್ತಮ ಗೊಬ್ಬರ ಯಾವುದು?' : 'Best fertilizer schedule for Ragi in Mandya?'}</button>
        <button class="quick-chip voice-prompt-chip">${lang === 'kn' ? 'ಟೊಮ್ಯಾಟೊ ಎಲೆ ಚುಕ್ಕೆ ರೋಗ ತಡೆಗಟ್ಟುವುದು ಹೇಗೆ?' : 'How to prevent leaf spot in Tomato safely?'}</button>
      </div>
      <div id="voice-history" style="min-height:220px;max-height:360px;overflow-y:auto;padding:12px;background:var(--bg-canvas);border:1px solid var(--border-hairline);border-radius:10px;margin-bottom:12px">
        ${localUiState.voiceMessages.map((m, i) => `
          <div class="msg-bubble ${m.role === 'user' ? 'mine' : ''}" style="margin-bottom:10px">
            <div>${esc(m.text)}</div>
            ${m.role === 'ai' ? `<button class="btn btn-ghost btn-xs" data-action="speak-msg" data-idx="${i}">🔊 ${b('Read Aloud', 'ಓದಿ ಹೇಳಿ')}</button>` : ''}
          </div>
        `).join('') || `<p class="muted">${b('Tap Speak Question or type below in Kannada or English.', 'ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ.')}</p>`}
      </div>
      <form id="form-voice-ask" style="display:flex;gap:8px">
        <input type="text" id="voice-input" required placeholder="${b('Ask your farming question...', 'ನಿಮ್ಮ ಕೃಷಿ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ...')}" />
        <button type="submit" class="btn btn-primary">${b('Ask', 'ಕೇಳಿ')}</button>
      </form>
    </div>
  `;
}

function renderFarmManagement(user, state) {
  const tab = localUiState.farmTab;
  const logs = (state.farmLogs || []).filter((l) => l.farmerId === user.uid);
  const tabs = [
    ['diary', b('Farm Diary', 'ಕೃಷಿ ದಿನಚರಿ')],
    ['soil', b('Soil Health', 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ')],
    ['harvest', b('Harvest Planner', 'ಕೊಯ್ಲು ಯೋಜಕ')],
    ['equipment', b('Equipment & Labour', 'ಯಂತ್ರ ಮತ್ತು ಕೂಲಿ')],
    ['kcc', b('KCC & Loans', 'KCC ಮತ್ತು ಸಾಲ')],
    ['insurance', b('Crop Insurance', 'ಬೆಳೆ ವಿಮೆ')],
  ];
  return `
    <div class="tabs-bar">${tabs.map(([id, lbl]) => `<button type="button" class="tab-btn ${tab === id ? 'active' : ''}" data-farm-tab="${id}">${lbl}</button>`).join('')}</div>
    ${tab === 'soil' ? (() => {
      const wx = extrasUi.weatherData;
      return `
        <div class="card" style="margin-bottom:16px">
          <div class="card-header">
            <h3 class="card-title">${b('Satellite Topsoil Moisture, ET₀ & Bhuvan Explorer', 'ಉಪಗ್ರಹ ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು ET₀ ಮಾಹಿತಿ')}</h3>
            <button type="button" class="btn btn-outline btn-sm" data-nav="weather_advisory">${b('Full Satellite & Weather View', 'ಸಂಪೂರ್ಣ ಉಪಗ್ರಹ/ಹವಾಮಾನ')}</button>
          </div>
          ${wx?.current ? `
            <div class="stats-grid">
              <div class="stat-card"><div class="stat-label">Topsoil Moisture (0–7cm)</div><div class="stat-value">${wx.current.soilMoisture0to7cm !== null ? `${Math.round(wx.current.soilMoisture0to7cm * 100)}%` : '—'}</div></div>
              <div class="stat-card"><div class="stat-label">Soil Temp (6cm)</div><div class="stat-value">${wx.current.soilTemp6cmC !== null ? `${wx.current.soilTemp6cmC}°C` : '—'}</div></div>
              <div class="stat-card"><div class="stat-label">Daily Evapotranspiration ET₀</div><div class="stat-value">${wx.current.et0Mm !== null ? `${wx.current.et0Mm} mm` : '—'}</div></div>
            </div>
          ` : `<p class="muted">${b('Open Weather & Spray Advisory to fetch live satellite soil moisture & ET₀ for your district.', 'ನಿಮ್ಮ ಜಿಲ್ಲೆಯ ಲೈವ್ ಉಪಗ್ರಹ ಮಣ್ಣಿನ ತೇವಾಂಶ ನೋಡಲು ಹವಾಮಾನ ವಿಭಾಗ ತೆರೆಯಿರಿ.')}</p>`}
        </div>
      `;
    })() : ''}
    ${tab === 'diary' || tab === 'soil' ? `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3 class="card-title">${tab === 'soil' ? b('Add Soil Health Entry', 'ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ ದಾಖಲಿಸಿ') : b('Add Farm Diary Entry', 'ದಿನಚರಿ ದಾಖಲಿಸಿ')}</h3></div>
          <form id="form-farm-log">
            <input type="hidden" id="flog-type" value="${tab}" />
            <div class="form-row">
              <div class="form-group"><label>${b('Title / Plot', 'ಶೀರ್ಷಿಕೆ')}</label><input type="text" id="flog-title" required /></div>
              <div class="form-group"><label>${b('Date', 'ದಿನಾಂಕ')}</label><input type="date" id="flog-date" required value="${new Date().toISOString().slice(0, 10)}" /></div>
            </div>
            <div class="form-group"><label>${b('Notes', 'ವಿವರಗಳು')}</label><textarea id="flog-notes" rows="3" required></textarea></div>
            <button type="submit" class="btn btn-primary btn-sm">${t('save')}</button>
          </form>
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">${b('Saved Records', 'ಉಳಿಸಿದ ದಾಖಲೆಗಳು')}</h3></div>
          ${logs.filter((l) => l.logType === tab).map((l) => `<div style="padding:10px 0;border-bottom:1px solid var(--border-hairline);display:flex;justify-content:space-between"><div><strong>${esc(l.title)}</strong> <span class="muted mono">${esc(l.date)}</span><div class="muted">${esc(l.notes)}</div></div><button class="btn btn-ghost btn-xs" data-action="del-farmlog" data-id="${l.id}">&times;</button></div>`).join('') || `<p class="muted">${b('No entries yet.', 'ಇನ್ನೂ ದಾಖಲೆಗಳಿಲ್ಲ.')}</p>`}
        </div>
      </div>
    ` : ''}
    ${tab === 'harvest' ? `<div class="card" style="max-width:620px"><div class="card-header"><h3 class="card-title">${b('Harvest Window Planner', 'ಕೊಯ್ಲು ಸಮಯ ಯೋಜಕ')}</h3></div><div class="form-row"><div class="form-group"><label>${b('Crop', 'ಬೆಳೆ')}</label><select id="hp-crop">${KARNATAKA_CROPS.map((c) => `<option value="${c.id}">${esc(b(c.en, c.kn))} (${c.durationDays}d)</option>`).join('')}</select></div><div class="form-group"><label>${b('Sowing Date', 'ಬಿತ್ತನೆ ದಿನಾಂಕ')}</label><input type="date" id="hp-date" value="${new Date().toISOString().slice(0, 10)}" /></div></div><button type="button" class="btn btn-primary btn-sm" id="btn-calc-harvest">${b('Estimate Harvest Date', 'ಕೊಯ್ಲು ದಿನಾಂಕ ನೋಡಿ')}</button><div id="hp-result" style="margin-top:12px"></div></div>` : ''}
    ${tab === 'equipment' ? `<div class="card"><div class="card-header"><h3 class="card-title">${b('Karnataka CHC Equipment Rates', 'ಕೃಷಿ ಯಂತ್ರಧಾರೆ ಬಾಡಿಗೆ ಮಾಹಿತಿ')}</h3></div><div class="table-wrap"><table><thead><tr><th>Equipment</th><th>Typical CHC Rate</th><th>Use</th></tr></thead><tbody><tr><td><strong>45 HP Tractor + Rotavator</strong></td><td class="mono">₹850 – ₹1,100 / hr</td><td>Tillage</td></tr><tr><td><strong>Multi-Crop Thresher</strong></td><td class="mono">₹900 – ₹1,200 / hr</td><td>Clean threshing</td></tr><tr><td><strong>Paddy Combine Harvester</strong></td><td class="mono">₹2,200 – ₹2,800 / hr</td><td>Fast harvest</td></tr></tbody></table></div></div>` : ''}
    ${tab === 'kcc' ? `<div class="card"><div class="card-header"><h3 class="card-title">${b('KCC & Crop Loans', 'KCC ಮತ್ತು ಕೃಷಿ ಸಾಲ')}</h3></div><p style="margin-bottom:12px">${b('Karnataka cooperative banks provide 0% interest crop loans up to ₹5 Lakh on timely repayment.', 'ಸಕಾಲಿಕ ಮರುಪಾವತಿ ಮಾಡುವ ರೈತರಿಗೆ ₹5 ಲಕ್ಷದವರೆಗೆ ಶೂನ್ಯ ಬಡ್ಡಿ ಕೃಷಿ ಸಾಲ ಲಭ್ಯವಿದೆ.')}</p><div class="form-row" style="max-width:520px"><div class="form-group"><label>${b('Loan Amount (₹)', 'ಸಾಲದ ಮೊತ್ತ')}</label><input type="number" id="kcc-amt" value="150000" /></div><div class="form-group"><label>${b('Rate (% p.a.)', 'ಬಡ್ಡಿ (%)')}</label><input type="number" id="kcc-rate" value="4" step="0.5" /></div></div><button type="button" class="btn btn-secondary btn-sm" id="btn-calc-kcc">${b('Estimate Interest', 'ಬಡ್ಡಿ ಲೆಕ್ಕಹಾಕಿ')}</button><div id="kcc-result" style="margin-top:10px"></div></div>` : ''}
    ${tab === 'insurance' ? `<div class="card"><div class="card-header"><h3 class="card-title">${b('PMFBY Crop Insurance', 'ಬೆಳೆ ವಿಮೆ (ಸಂರಕ್ಷಣೆ)')}</h3></div><div class="form-row" style="max-width:520px"><div class="form-group"><label>${b('Sum Insured (₹)', 'ವಿಮಾ ಮೊತ್ತ')}</label><input type="number" id="ins-sum" value="60000" /></div><div class="form-group"><label>${b('Season', 'ಹಂಗಾಮು')}</label><select id="ins-rate"><option value="0.02">Kharif (2%)</option><option value="0.015">Rabi (1.5%)</option><option value="0.05">Commercial (5%)</option></select></div></div><button type="button" class="btn btn-primary btn-sm" id="btn-calc-ins">${b('Calculate Premium', 'ವಿಮಾ ಕಂತು ನೋಡಿ')}</button> <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://samrakshane.karnataka.gov.in/">Samrakshane Portal &rarr;</a><div id="ins-result" style="margin-top:10px"></div></div>` : ''}
  `;
}

export function bindFarmerEvents(root, ctx) {
  const { user, state, refresh, toast, openModal, closeModal, navigate } = ctx;

  // Profit calculator
  root.querySelector('#btn-calc-profit')?.addEventListener('click', () => {
    const out = estimateProfit({
      acres: root.querySelector('#calc-acres').value,
      yieldQtlPerAcre: root.querySelector('#calc-yield').value,
      pricePerQtl: root.querySelector('#calc-price').value,
      costPerAcre: root.querySelector('#calc-cost').value,
    });
    root.querySelector('#profit-output').innerHTML = `<div class="alert alert-info"><span>Yield: <strong class="mono">${out.totalYield} qtl</strong> | Gross: <strong class="mono">₹${out.grossRevenue.toLocaleString('en-IN')}</strong> | Net Profit: <strong class="mono">₹${out.netProfit.toLocaleString('en-IN')}</strong> (${out.roiPct}% ROI)</span></div>`;
  });

  // 7-Step Sell Crop Workflow
  const d = localUiState.sellDraft;
  root.querySelectorAll('[data-pick-crop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      d.cropId = btn.dataset.pickCrop;
      refresh();
    });
  });
  root.querySelector('#sd-image-file')?.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    d.imageUrl = await compressAndUploadImage(f, `listings/${user.uid}`);
    refresh();
  });
  const qtyIn = root.querySelector('#sd-qty');
  const qtyHint = root.querySelector('#sd-qty-kg');
  if (qtyIn && qtyHint) {
    const upd = () => { qtyHint.textContent = qtyIn.value ? `= ${Number(qtyIn.value) * 100} kg` : ''; };
    upd();
    qtyIn.addEventListener('input', upd);
  }
  const priceIn = root.querySelector('#sd-price');
  const priceHint = root.querySelector('#sd-price-kg');
  if (priceIn && priceHint) {
    const upd = () => { priceHint.textContent = priceIn.value ? `= ₹${(Number(priceIn.value) / 100).toFixed(2)} / kg` : ''; };
    upd();
    priceIn.addEventListener('input', upd);
  }
  root.querySelector('#sd-district')?.addEventListener('change', (e) => {
    d.district = e.target.value;
    d.taluk = getDistrictById(d.district).taluks[0];
    refresh();
  });

  const saveSellStepFields = () => {
    if (root.querySelector('#sd-quality')) d.quality = root.querySelector('#sd-quality').value;
    if (root.querySelector('#sd-qty')) d.quantityQuintal = root.querySelector('#sd-qty').value;
    if (root.querySelector('#sd-price')) d.pricePerQuintal = root.querySelector('#sd-price').value;
    if (root.querySelector('#sd-district')) d.district = root.querySelector('#sd-district').value;
    if (root.querySelector('#sd-taluk')) d.taluk = root.querySelector('#sd-taluk').value;
    if (root.querySelector('#sd-desc')) d.description = root.querySelector('#sd-desc').value.trim();
  };

  root.querySelector('#btn-sell-prev')?.addEventListener('click', () => {
    saveSellStepFields();
    localUiState.sellStep = Math.max(1, localUiState.sellStep - 1);
    refresh();
  });
  root.querySelector('#btn-sell-next')?.addEventListener('click', () => {
    saveSellStepFields();
    if (localUiState.sellStep === 3 && (!d.quantityQuintal || Number(d.quantityQuintal) <= 0)) {
      return toast(b('Please enter available quantity.', 'ದಯವಿಟ್ಟು ಬೆಳೆ ಪ್ರಮಾಣ ನಮೂದಿಸಿ.'), 'warn');
    }
    if (localUiState.sellStep === 4 && (!d.pricePerQuintal || Number(d.pricePerQuintal) < 100)) {
      return toast(b('Please enter expected price per quintal.', 'ದಯವಿಟ್ಟು ನಿರೀಕ್ಷಿತ ದರ ನಮೂದಿಸಿ.'), 'warn');
    }
    localUiState.sellStep = Math.min(6, localUiState.sellStep + 1);
    refresh();
  });
  root.querySelector('#btn-sell-voice-guide')?.addEventListener('click', () => {
    const msg = getLang() === 'kn'
      ? `ಹಂತ ${localUiState.sellStep}. ನಿಮ್ಮ ಬೆಳೆಯ ಮಾಹಿತಿಯನ್ನು ನಮೂದಿಸಿ ಮತ್ತು ಮುಂದಿನ ಹಂತ ಒತ್ತಿರಿ.`
      : `Step ${localUiState.sellStep} of selling your crop. Fill the details shown and tap Next Step.`;
    speakText(msg, getLang());
  });
  root.querySelector('#btn-sell-grade-photo')?.addEventListener('click', async () => {
    if (!d.imageUrl) return;
    const crop = getCropById(d.cropId);
    toast(b('Checking crop quality with Gemini Vision...', 'ಗುಣಮಟ್ಟ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...'));
    try {
      const g = await gradeCropQuality({ cropName: crop.en, imageDataUrl: d.imageUrl, lang: getLang() });
      if (['Grade A', 'Grade B'].includes(g.gradeEstimate)) d.quality = g.gradeEstimate;
      d.aiGradeNote = `${g.gradeEstimate} (${g.visualScore || '—'}/100): ${g.summary || ''}`;
      refresh();
    } catch (err) {
      toast(err.message, 'warn');
    }
  });
  root.querySelector('#btn-sell-publish')?.addEventListener('click', async () => {
    const crop = getCropById(d.cropId);
    const listingPayload = {
      farmerId: user.uid,
      farmerName: user.name,
      cropId: crop.id,
      cropName: crop.en,
      quality: d.quality,
      quantityQuintal: Number(d.quantityQuintal),
      pricePerQuintal: Number(d.pricePerQuintal),
      district: d.district,
      taluk: d.taluk,
      description: d.description,
      imageUrl: d.imageUrl || getCropImage(crop.id),
      status: 'active',
    };
    if (!navigator.onLine) {
      queueOfflineOperation('listings', listingPayload);
      localUiState.sellStep = 1;
      localUiState.sellDraft = { ...d, imageUrl: '', quantityQuintal: '', pricePerQuintal: '', description: '' };
      toast(b('Offline: Crop listing queued and will auto-publish when online.', 'ಆಫ್‌ಲೈನ್: ಇಂಟರ್ನೆಟ್ ಬಂದ ತಕ್ಷಣ ಪಟ್ಟಿ ಪ್ರಕಟವಾಗುತ್ತದೆ.'), 'warn');
      navigate('my_listings');
      return;
    }
    const created = await createDoc('listings', listingPayload);
    await evaluatePriceDropAlerts(created);
    localUiState.sellStep = 1;
    localUiState.sellDraft = { ...d, imageUrl: '', quantityQuintal: '', pricePerQuintal: '', description: '' };
    toast(b('Crop listing published to marketplace!', 'ಬೆಳೆ ಮಾರಾಟ ಪಟ್ಟಿ ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟವಾಗಿದೆ!'));
    navigate('my_listings');
  });

  // My listings actions
  root.querySelectorAll('[data-action="delete-listing"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteDocItem('listings', btn.dataset.id);
      toast(b('Listing deleted.', 'ಪಟ್ಟಿ ಅಳಿಸಲಾಗಿದೆ.'));
    });
  });
  root.querySelectorAll('[data-action="toggle-listing"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = state.listings.find((l) => l.id === btn.dataset.id);
      if (item) await updateDocItem('listings', item.id, { status: item.status === 'active' ? 'sold' : 'active' });
    });
  });
  root.querySelectorAll('[data-action="edit-listing"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.listings.find((l) => l.id === btn.dataset.id);
      if (!item) return;
      openModal(b('Edit Crop Listing', 'ಪಟ್ಟಿ ತಿದ್ದುಪಡಿ'), `
        <form id="form-edit-listing">
          <div class="form-row">
            <div class="form-group"><label>${b('Quantity (Qtl)', 'ಪ್ರಮಾಣ')}</label><input type="number" id="ed-qty" value="${item.quantityQuintal}" min="1" step="0.5" required /></div>
            <div class="form-group"><label>${b('Price (₹/Qtl)', 'ದರ')}</label><input type="number" id="ed-price" value="${item.pricePerQuintal}" min="100" required /></div>
          </div>
          <div class="form-group"><label>${b('Description', 'ವಿವರ')}</label><textarea id="ed-desc" rows="2">${esc(item.description)}</textarea></div>
          <button type="submit" class="btn btn-primary">${t('save')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#form-edit-listing').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const newPrice = Number(modalEl.querySelector('#ed-price').value);
          const prevPrice = item.pricePerQuintal;
          await updateDocItem('listings', item.id, {
            quantityQuintal: Number(modalEl.querySelector('#ed-qty').value),
            pricePerQuintal: newPrice,
            description: modalEl.querySelector('#ed-desc').value,
          });
          await evaluatePriceDropAlerts({ ...item, pricePerQuintal: newPrice }, prevPrice);
          closeModal();
          toast(b('Listing updated.', 'ಪಟ್ಟಿ ನವೀಕರಿಸಲಾಗಿದೆ.'));
        });
      });
    });
  });

  // Buyer requests: Accept (with confirmation + atomic inventory deduction!), Negotiate, Reject (with confirmation!)
  root.querySelectorAll('[data-action="accept-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      openModal(b('Confirm Accept Request', 'ಬೇಡಿಕೆ ಸ್ವೀಕಾರ ದೃಢೀಕರಣ'), `
        <p style="margin-bottom:14px">${b(`Accept ${ord.quantityQuintal} qtl of ${ord.cropName} from ${ord.buyerName} at ₹${ord.offeredPricePerQuintal}/qtl? This will deduct ${ord.quantityQuintal} qtl from your available inventory and share your phone number with this buyer.`, `${ord.buyerName} ಅವರ ${ord.quantityQuintal} ಕ್ವಿಂಟಾಲ್ ಬೇಡಿಕೆಯನ್ನು ₹${ord.offeredPricePerQuintal}/ಕ್ವಿಂಟಾಲ್ ದರದಲ್ಲಿ ಸ್ವೀಕರಿಸುವುದೇ?`)}</p>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-primary" id="btn-confirm-accept">${t('accept')}</button>
          <button type="button" class="btn btn-outline" id="btn-cancel-accept">${t('cancel')}</button>
        </div>
      `, (modalEl) => {
        modalEl.querySelector('#btn-cancel-accept').addEventListener('click', closeModal);
        modalEl.querySelector('#btn-confirm-accept').addEventListener('click', async () => {
          try {
            await acceptOrderWithInventoryUpdate(ord);
            closeModal();
            toast(b('Request accepted & inventory updated!', 'ಬೇಡಿಕೆ ಸ್ವೀಕರಿಸಲಾಗಿದೆ ಮತ್ತು ದಾಸ್ತಾನು ನವೀಕರಿಸಲಾಗಿದೆ!'));
            navigate('farmer_orders');
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });
  });

  root.querySelectorAll('[data-action="reject-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      openModal(b('Confirm Reject Request', 'ತಿರಸ್ಕರಿಸುವ ದೃಢೀಕರಣ'), `
        <p style="margin-bottom:14px">${b(`Are you sure you want to reject this request from ${ord.buyerName}?`, `${ord.buyerName} ಅವರ ಬೇಡಿಕೆಯನ್ನು ತಿರಸ್ಕರಿಸಲು ಖಚಿತವೇ?`)}</p>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn btn-danger" id="btn-confirm-reject">${t('reject')}</button>
          <button type="button" class="btn btn-outline" id="btn-cancel-reject">${t('cancel')}</button>
        </div>
      `, (modalEl) => {
        modalEl.querySelector('#btn-cancel-reject').addEventListener('click', closeModal);
        modalEl.querySelector('#btn-confirm-reject').addEventListener('click', async () => {
          await updateDocItem('orders', ord.id, { status: 'rejected' });
          await pushNotification({ userId: ord.buyerId, title: 'Request Declined', body: `${ord.farmerName} declined your request for ${ord.cropName}.`, linkView: 'orders' });
          closeModal();
          toast(b('Request rejected.', 'ಬೇಡಿಕೆ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ.'));
        });
      });
    });
  });

  root.querySelectorAll('[data-action="counter-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      openModal(b('Negotiate Price', 'ದರ ಮಾತುಕತೆ'), `
        <form id="form-counter">
          <div class="form-group"><label>${b('Your Counter Price (₹/Quintal)', 'ನಿಮ್ಮ ಪ್ರತಿ ದರ (₹/ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="cnt-price" value="${ord.offeredPricePerQuintal}" min="100" required /></div>
          <button type="submit" class="btn btn-primary">${b('Send Counter Offer', 'ಪ್ರತಿ ದರ ಕಳುಹಿಸಿ')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#form-counter').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const newP = Number(modalEl.querySelector('#cnt-price').value);
          await updateDocItem('orders', ord.id, { offeredPricePerQuintal: newP, totalAmount: newP * ord.quantityQuintal, status: 'negotiating' });
          await pushNotification({ userId: ord.buyerId, title: 'Counter Offer Received', body: `${ord.farmerName} offered ₹${newP}/qtl for ${ord.cropName}.`, linkView: 'orders' });
          closeModal();
          toast(b('Counter offer sent.', 'ಪ್ರತಿ ದರ ಕಳುಹಿಸಲಾಗಿದೆ.'));
        });
      });
    });
  });

  // Farmer order stage advance & invoice
  root.querySelectorAll('[data-action="advance-stage"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      await advanceOrderStage(ord, Number(btn.dataset.next), btn.dataset.key, ord.buyerId, 'orders');
      toast(b('Order progress updated!', 'ಆರ್ಡರ್ ಹಂತ ನವೀಕರಿಸಲಾಗಿದೆ!'));
    });
  });

  root.querySelectorAll('[data-action="download-invoice"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      downloadOrderInvoicePdf(ord, getVisiblePhone(ord.farmerId, user, state.users, state.orders), getVisiblePhone(ord.buyerId, user, state.users, state.orders));
    });
  });

  // Disease Scanner
  const dropzone = root.querySelector('#scan-dropzone');
  const fileIn = root.querySelector('#scan-file');
  dropzone?.addEventListener('click', () => fileIn.click());
  fileIn?.addEventListener('change', async () => {
    if (!fileIn.files[0]) return;
    localUiState.lastImageUrl = await compressAndUploadImage(fileIn.files[0], `scans/${user.uid}`);
    refresh();
  });
  root.querySelector('#btn-start-camera')?.addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      localUiState.cameraStream = stream;
      const vid = root.querySelector('#scan-video');
      vid.classList.remove('hidden');
      vid.srcObject = stream;
      root.querySelector('#btn-capture-camera')?.classList.remove('hidden');
    } catch (err) {
      toast(`Camera unavailable: ${err.message}`, 'warn');
    }
  });
  root.querySelector('#btn-capture-camera')?.addEventListener('click', () => {
    const vid = root.querySelector('#scan-video');
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth || 640;
    canvas.height = vid.videoHeight || 480;
    canvas.getContext('2d').drawImage(vid, 0, 0, canvas.width, canvas.height);
    localUiState.lastImageUrl = canvas.toDataURL('image/jpeg', 0.85);
    localUiState.cameraStream?.getTracks().forEach((tr) => tr.stop());
    localUiState.cameraStream = null;
    refresh();
  });
  root.querySelector('#btn-run-scan')?.addEventListener('click', async () => {
    if (!localUiState.lastImageUrl) return;
    const cropName = root.querySelector('#scan-crop').value;
    const notes = root.querySelector('#scan-notes').value;
    toast(b('Analysing crop leaf...', 'ಎಲೆ ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...'));
    try {
      const result = await analyzeLeafImage({ imageDataUrl: localUiState.lastImageUrl, cropName, notes, lang: getLang() });
      localUiState.lastScan = { ...result, cropName, createdAt: Date.now() };
      if (result.configured) {
        await createDoc('scans', { userId: user.uid, cropName, possibleCondition: result.possibleCondition, confidencePct: result.confidencePct, symptoms: result.symptoms, prevention: result.prevention, source: result.source });
      }
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  root.querySelector('#btn-download-scan-pdf')?.addEventListener('click', () => {
    if (localUiState.lastScan) downloadDiseaseHealthPdf(localUiState.lastScan, user);
  });
  root.querySelector('#btn-scan-feedback-good')?.addEventListener('click', async () => {
    await createDoc('feedback', { userId: user.uid, category: 'disease_scan', rating: 5, comment: 'Helpful leaf screening' });
    toast(b('Feedback saved!', 'ಪ್ರತಿಕ್ರಿಯೆ ದಾಖಲಾಗಿದೆ!'));
  });
  root.querySelector('#btn-scan-feedback-bad')?.addEventListener('click', async () => {
    await createDoc('feedback', { userId: user.uid, category: 'disease_scan', rating: 2, comment: 'Inaccurate scan' });
    toast(b('Flagged for review.', 'ತಪಾಸಣೆಗಾಗಿ ಗುರುತಿಸಲಾಗಿದೆ.'), 'warn');
  });

  // 5-Step Crop Wizard
  const saveWiz = () => {
    const wd = localUiState.wizardData;
    if (root.querySelector('#wiz-district')) wd.districtId = root.querySelector('#wiz-district').value;
    if (root.querySelector('#wiz-soil')) wd.soilType = root.querySelector('#wiz-soil').value;
    if (root.querySelector('#wiz-season')) wd.season = root.querySelector('#wiz-season').value;
    if (root.querySelector('#wiz-water')) wd.waterAvailability = root.querySelector('#wiz-water').value;
    if (root.querySelector('#wiz-acres')) wd.farmSizeAcres = Number(root.querySelector('#wiz-acres').value);
    if (root.querySelector('#wiz-goal')) wd.goal = root.querySelector('#wiz-goal').value;
  };
  root.querySelector('#btn-wiz-next')?.addEventListener('click', () => { saveWiz(); localUiState.wizardStep = Math.min(5, localUiState.wizardStep + 1); refresh(); });
  root.querySelector('#btn-wiz-prev')?.addEventListener('click', () => { saveWiz(); localUiState.wizardStep = Math.max(1, localUiState.wizardStep - 1); refresh(); });
  root.querySelector('#btn-wiz-reset')?.addEventListener('click', () => { localUiState.wizardStep = 1; refresh(); });

  // Mandi Prices (Gemini Grounded Intelligence via Central Backend)
  const runGeminiMandiSearch = async (bypassCache = false) => {
    localUiState.mandiFilterCrop = root.querySelector('#mandi-crop-filter')?.value || localUiState.mandiFilterCrop || 'cotton';
    localUiState.mandiFilterDistrict = root.querySelector('#mandi-dist-filter')?.value || user.district || 'belagavi';
    localUiState.mandiFilterMarket = root.querySelector('#mandi-market-filter')?.value.trim() || '';
    localUiState.mandiFilterVariety = root.querySelector('#mandi-variety-filter')?.value.trim() || '';
    localUiState.mandiFilterDate = root.querySelector('#mandi-date-filter')?.value || '';
    localUiState.mandiLanguage = root.querySelector('#mandi-lang-filter')?.value || getLang() || 'kn';

    localUiState.mandiLoading = true;
    refresh();
    try {
      const mRes = await fetchGeminiMandiPrices({
        commodity: localUiState.mandiFilterCrop,
        district: localUiState.mandiFilterDistrict,
        state: 'Karnataka',
        mandi: localUiState.mandiFilterMarket,
        variety: localUiState.mandiFilterVariety,
        date: localUiState.mandiFilterDate,
        language: localUiState.mandiLanguage,
        coords: localUiState.userCoords,
        bypassCache,
      });
      localUiState.mandiResult = mRes;
      if (Array.isArray(mRes?.priceRecords) && mRes.priceRecords.length > 0) {
        const hist = JSON.parse(localStorage.getItem('krishiai_mandi_hist_v1') || '[]');
        for (const r of mRes.priceRecords) {
          const entry = {
            commodityId: localUiState.mandiFilterCrop,
            commodity: mRes.query?.commodity || localUiState.mandiFilterCrop,
            mandi: r.mandi,
            modalPrice: r.modalPrice,
            date: r.reportedDate || new Date().toISOString().slice(0, 10),
          };
          if (!hist.some((x) => x.commodity === entry.commodity && x.mandi === entry.mandi && x.date === entry.date)) {
            hist.unshift(entry);
          }
        }
        localStorage.setItem('krishiai_mandi_hist_v1', JSON.stringify(hist.slice(0, 50)));
      }
    } finally {
      localUiState.mandiLoading = false;
      refresh();
    }
  };

  root.querySelector('#mandi-dist-filter')?.addEventListener('change', (e) => {
    localUiState.mandiFilterDistrict = e.target.value;
    localUiState.mandiFilterMarket = '';
    refresh();
  });
  root.querySelector('#mandi-crop-filter')?.addEventListener('change', (e) => {
    localUiState.mandiFilterCrop = e.target.value;
  });
  root.querySelector('#mandi-lang-filter')?.addEventListener('change', (e) => {
    localUiState.mandiLanguage = e.target.value;
  });
  root.querySelector('#btn-fetch-mandi')?.addEventListener('click', () => runGeminiMandiSearch(false));
  root.querySelector('#btn-retry-mandi')?.addEventListener('click', () => runGeminiMandiSearch(true));
  root.querySelector('#btn-inline-retry-mandi')?.addEventListener('click', () => runGeminiMandiSearch(true));
  root.querySelector('#btn-mandi-gps')?.addEventListener('click', () => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        localUiState.userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        refresh();
      },
      (err) => toast(err.message, 'warn')
    );
  });

  // GPS, Land, Schemes, Voice, Farm Management
  root.querySelector('#btn-detect-gps')?.addEventListener('click', () => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => { localUiState.userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude }; refresh(); },
      (err) => toast(err.message, 'warn')
    );
  });
  root.querySelector('#btn-load-osm-shops')?.addEventListener('click', async () => {
    toast(b('Searching OpenStreetMap agricultural stores...', 'OpenStreetMap ನಲ್ಲಿ ಹುಡುಕಲಾಗುತ್ತಿದೆ...'));
    const out = await fetchNearbyOsmFacilities({ districtId: user.district, kind: 'agri_shop', coords: localUiState.userCoords });
    localUiState.osmAgriShops = out.places || [];
    refresh();
  });
  if (root.querySelector('#shops-leaflet-map')) {
    ensureLeaflet().then((L) => {
      const box = root.querySelector('#shops-leaflet-map');
      if (!L || !box || box._leaflet_id) return;
      const dist = getDistrictById(user.district);
      const origin = localUiState.userCoords || { lat: dist.lat, lng: dist.lng };
      const map = L.map(box).setView([origin.lat, origin.lng], 9);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
      [...(localUiState.osmAgriShops || []), ...AGRI_CENTERS].forEach((c) => {
        L.marker([c.lat, c.lng]).addTo(map).bindPopup(`<strong>${esc(c.name)}</strong><br/>${esc(c.type || c.category || '')}`);
      });
    });
  }
  if (!extrasUi.weatherData && user?.district) {
    ensureWeatherLoaded(user.district).then((w) => { if (w && root.querySelector('.app-welcome-banner')) refresh(); }).catch(() => undefined);
  }
  bindExtrasEvents(root, ctx);
  root.querySelector('#form-land-note')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = `krishiai_land_${user.uid}`;
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    saved.unshift({ survey: root.querySelector('#land-survey').value, extent: root.querySelector('#land-extent').value, place: root.querySelector('#land-place').value });
    localStorage.setItem(key, JSON.stringify(saved));
    refresh();
  });
  root.querySelectorAll('[data-action="del-land"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = `krishiai_land_${user.uid}`;
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      saved.splice(Number(btn.dataset.idx), 1);
      localStorage.setItem(key, JSON.stringify(saved));
      refresh();
    });
  });
  root.querySelector('#btn-check-elig')?.addEventListener('click', () => {
    const crop = root.querySelector('#elig-crop').value;
    const acres = Number(root.querySelector('#elig-acres').value);
    root.querySelectorAll('.scheme-card').forEach((card) => {
      const ok = (card.dataset.crops.split(',').includes('all') || card.dataset.crops.split(',').includes(crop)) && acres <= Number(card.dataset.maxAcres);
      const badge = card.querySelector('.elig-status');
      badge.className = `badge ${ok ? 'badge-green' : 'badge-gray'} elig-status`;
      badge.textContent = ok ? b('Eligible', 'ಅರ್ಹ') : b('Check Terms', 'ಷರತ್ತು ನೋಡಿ');
    });
  });
  root.querySelectorAll('.voice-prompt-chip').forEach((c) => c.addEventListener('click', () => { root.querySelector('#voice-input').value = c.textContent; }));
  root.querySelector('#btn-voice-mic')?.addEventListener('click', () => startVoiceRecognition(getLang(), (txt) => { root.querySelector('#voice-input').value = txt; }, (err) => toast(err, 'warn')));
  root.querySelector('#btn-voice-clear')?.addEventListener('click', () => { localUiState.voiceMessages = []; refresh(); });
  root.querySelector('#form-voice-ask')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = root.querySelector('#voice-input').value.trim();
    if (!q) return;
    localUiState.voiceMessages.push({ role: 'user', text: q });
    refresh();
    try {
      const res = await askGemini(q, { systemInstruction: `You are KrishiAI agricultural assistant for Karnataka. Answer concisely in ${getLang() === 'kn' ? 'Kannada' : 'English'}.` });
      localUiState.voiceMessages.push({ role: 'ai', text: res.text });
    } catch (err) {
      localUiState.voiceMessages.push({ role: 'ai', text: err.message });
    }
    refresh();
  });
  root.querySelectorAll('[data-action="speak-msg"]').forEach((btn) => btn.addEventListener('click', () => { const m = localUiState.voiceMessages[Number(btn.dataset.idx)]; if (m) speakText(m.text, getLang()); }));
  root.querySelectorAll('[data-farm-tab]').forEach((btn) => btn.addEventListener('click', () => { localUiState.farmTab = btn.dataset.farmTab; refresh(); }));
  root.querySelector('#form-farm-log')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = { farmerId: user.uid, logType: root.querySelector('#flog-type').value, title: root.querySelector('#flog-title').value, date: root.querySelector('#flog-date').value, notes: root.querySelector('#flog-notes').value };
    if (!navigator.onLine) {
      queueOfflineOperation('farmLogs', payload);
      toast(b('Offline: entry queued for automatic sync.', 'ಆಫ್‌ಲೈನ್: ದಾಖಲೆ ಸಿಂಕ್ ಪಟ್ಟಿಗೆ ಸೇರಿದೆ.'), 'warn');
      return;
    }
    await createDoc('farmLogs', payload);
    toast(b('Saved!', 'ಉಳಿಸಲಾಗಿದೆ!'));
  });
  root.querySelectorAll('[data-action="del-farmlog"]').forEach((btn) => btn.addEventListener('click', () => deleteDocItem('farmLogs', btn.dataset.id)));
  root.querySelector('#btn-calc-harvest')?.addEventListener('click', () => {
    const crop = getCropById(root.querySelector('#hp-crop').value);
    const dt = new Date(root.querySelector('#hp-date').value);
    dt.setDate(dt.getDate() + crop.durationDays);
    root.querySelector('#hp-result').innerHTML = `<div class="alert alert-info"><span>${crop.en}: <strong class="mono">${dt.toISOString().slice(0, 10)}</strong> (~${crop.durationDays} days)</span></div>`;
  });
  root.querySelector('#btn-calc-kcc')?.addEventListener('click', () => {
    const intAmt = Math.round((Number(root.querySelector('#kcc-amt').value) * Number(root.querySelector('#kcc-rate').value)) / 100);
    root.querySelector('#kcc-result').textContent = `Annual Interest: ₹${intAmt.toLocaleString('en-IN')}`;
  });
  root.querySelector('#btn-calc-ins')?.addEventListener('click', () => {
    const prem = Math.round(Number(root.querySelector('#ins-sum').value) * Number(root.querySelector('#ins-rate').value));
    root.querySelector('#ins-result').textContent = `Farmer Premium Share: ₹${prem.toLocaleString('en-IN')}`;
  });
}
