import { KARNATAKA_DISTRICTS, KARNATAKA_CROPS, getDistrictById, getCropById } from '../data/karnataka.js';
import { MINIMAL_ILLUSTRATIONS, AGRI_IMAGES, getCropImage, icon } from '../data/media.js';
import { t, b, getLang } from '../i18n.js';
import { createDoc, deleteDocItem, getVisiblePhone, advanceOrderStage, pushNotification } from '../services/db.js';
import { computeSevenDayForecast } from '../services/agmarknet.js';
import { fetchGeminiMandiPrices, getCachedGeminiMandi, compareListingWithGeminiMandi } from '../services/mandi.js';
import { startVoiceRecognition, computeBuyerMatchScore, askGemini } from '../services/ai.js';
import { downloadOrderInvoicePdf } from '../services/pdf.js';
import { renderOrderTimeline, resolveStageIndex } from '../components/orderTracker.js';
import { ensureLeaflet } from '../services/logistics.js';
import { extrasUi, renderExtrasView, bindExtrasEvents, ensureWeatherLoaded } from './extras.js';

let buyerUi = {
  search: '',
  crop: '',
  categoryFilter: '',
  district: '',
  taluk: '',
  quality: '',
  maxPrice: '',
  minQty: '',
  showMoreFilters: false,
  mandiRecords: getCachedGeminiMandi()?.priceRecords || [],
  mandiStatusMsg: '',
  bulkCrop: 'ragi',
  bulkQty: 80,
  forecastCrop: 'ragi',
  compareIds: [],
  aiBulkTip: '',
  aiBulkLoading: false,
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderBuyerView(view, ctx) {
  const { user, state } = ctx;
  switch (view) {
    case 'buyer_dashboard': return renderBuyerDashboard(user, state);
    case 'marketplace': return renderMarketplace(user, state);
    case 'buyer_map': return renderBuyerMap(user, state);
    case 'cart': return renderBuyerCart(user, state);
    case 'best_deals': return renderBestDeals(state);
    case 'bulk_procurement': return renderBulkProcurement(user, state);
    case 'orders': return renderOrders(user, state, false);
    case 'purchase_history': return renderOrders(user, state, true);
    case 'find_farmers': return renderFindFarmers(user, state);
    case 'price_forecast': return renderPriceForecast();
    case 'analytics': return renderPurchaseAnalytics(user, state);
    case 'wishlist': return renderWishlist(user, state);
    case 'buyer_demands':
    case 'community_hub':
    case 'logistics_hub':
    case 'quality_tools':
    case 'weather_advisory':
    case 'demo_wallet':
      return renderExtrasView(view, ctx);
    default: return renderBuyerDashboard(user, state);
  }
}

function renderBuyerDashboard(user, state) {
  const activeListings = state.listings.filter((l) => l.status === 'active');
  const myOrders = state.orders.filter((o) => o.buyerId === user.uid);
  const myWish = state.wishlist.filter((w) => w.userId === user.uid);
  const farmersCount = state.users.filter((u) => u.role === 'farmer').length;

  const cards = [
    { nav: 'marketplace', img: MINIMAL_ILLUSTRATIONS.harvest, ic: 'store', title: b('1. Explore Crops', '1. ಬೆಳೆಗಳನ್ನು ನೋಡಿ'), desc: b(`Browse ${activeListings.length} live farm lots across 31 districts.`, `31 ಜಿಲ್ಲೆಗಳಿಂದ ${activeListings.length} ನೈಜ ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ನೋಡಿ.`), cta: b('Browse Marketplace', 'ಮಾರುಕಟ್ಟೆ ತೆರೆಯಿರಿ') },
    { nav: 'best_deals', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'badge-percent', title: b('2. Find Best Deals', '2. ಉತ್ತಮ ದರ ಹುಡುಕಿ'), desc: b('Compare farmer prices directly with APMC medians.', 'APMC ಮಂಡಿ ದರಗಳೊಂದಿಗೆ ರೈತರ ದರ ಹೋಲಿಸಿ.'), cta: b('Compare Prices', 'ದರ ಹೋಲಿಸಿ') },
    { nav: 'orders', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'truck', title: b('3. My Orders & Tracking', '3. ನನ್ನ ಆರ್ಡರ್‌ಗಳು'), desc: b(`Track ${myOrders.length} active purchase request(s) & 8-stage progress.`, `${myOrders.length} ಆರ್ಡರ್‌ಗಳ 8-ಹಂತದ ಪ್ರಗತಿಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.`), cta: b('Track My Orders', 'ಆರ್ಡರ್ ನೋಡಿ') },
    { nav: 'bulk_procurement', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'layers', title: b('4. Buy Crops in Bulk', '4. ದೊಡ್ಡ ಪ್ರಮಾಣದ ಖರೀದಿ'), desc: b('Automatically split large orders across multiple farmers.', 'ದೊಡ್ಡ ಪ್ರಮಾಣದ ಖರೀದಿಯನ್ನು ಬಹು ರೈತರಿಗೆ ವಿಭಜಿಸಿ.'), cta: b('Split Bulk Order', 'ಸಗಟು ಖರೀದಿ') },
    { nav: 'wishlist', img: MINIMAL_ILLUSTRATIONS.harvest, ic: 'heart', title: b('5. Favourite Products', '5. ಮೆಚ್ಚಿನ ಬೆಳೆಗಳು'), desc: b(`View your ${myWish.length} saved crop listing(s).`, `ನೀವು ಉಳಿಸಿದ ${myWish.length} ಮೆಚ್ಚಿನ ಬೆಳೆಗಳನ್ನು ನೋಡಿ.`), cta: b('View Favourites', 'ಮೆಚ್ಚಿನ ಪಟ್ಟಿ') },
    { nav: 'find_farmers', img: MINIMAL_ILLUSTRATIONS.hero, ic: 'users', title: b('6. Find Farmers', '6. ರೈತರನ್ನು ಹುಡುಕಿ'), desc: b(`Connect directly with ${farmersCount} registered Karnataka farmers.`, `${farmersCount} ನೋಂದಾಯಿತ ಕರ್ನಾಟಕದ ರೈತರೊಂದಿಗೆ ಸಂಪರ್ಕಿಸಿ.`), cta: b('Find Farmers', 'ರೈತರ ಪಟ್ಟಿ') },
    { nav: 'mandi_prices', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'trending-up', title: b('7. Live Market Prices', '7. ಲೈವ್ ಮಾರುಕಟ್ಟೆ ದರ'), desc: b('Check real-time APMC prices verified via Gemini AI Google Search.', 'Gemini AI ಮೂಲಕ ನೈಜ APMC ಮಂಡಿ ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.'), cta: b('View Mandi Rates', 'ಮಂಡಿ ದರ ನೋಡಿ') },
    { nav: 'analytics', img: MINIMAL_ILLUSTRATIONS.botanical, ic: 'bar-chart-3', title: b('8. Price & Sales Report', '8. ದರ ಮತ್ತು ಖರೀದಿ ವರದಿ'), desc: b('View spending summary and download PDF order receipts.', 'ಒಟ್ಟು ಖರೀದಿ ವರದಿ ಮತ್ತು PDF ರಶೀದಿಗಳನ್ನು ಪಡೆಯಿರಿ.'), cta: b('View Reports', 'ವರದಿ ನೋಡಿ') },
    { nav: 'chat', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'message-square', title: b('9. Messages', '9. ಸಂದೇಶಗಳು'), desc: b('Negotiate prices and discuss pickup directly with farmers.', 'ರೈತರೊಂದಿಗೆ ದರ ಮತ್ತು ಸಾಗಾಟದ ಬಗ್ಗೆ ನೇರವಾಗಿ ಮಾತನಾಡಿ.'), cta: b('Open Messages', 'ಸಂದೇಶ ತೆರೆಯಿರಿ') },
    { nav: 'purchase_history', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'history', title: b('10. Purchase History', '10. ಖರೀದಿ ಇತಿಹಾಸ'), desc: b('Review completed orders, payment receipts, and ratings.', 'ಪೂರ್ಣಗೊಂಡ ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ರಶೀದಿಗಳನ್ನು ನೋಡಿ.'), cta: b('View History', 'ಇತಿಹಾಸ ನೋಡಿ') },
    { nav: 'buyer_map', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'map-pin', title: b('11. Interactive Farm Map', '11. ನಕ್ಷೆ ಮತ್ತು ಹತ್ತಿರದ ರೈತರು'), desc: b('Locate active farmer crop lots and APMCs across Karnataka on live GIS map.', 'ನಕ್ಷೆಯಲ್ಲಿ ಹತ್ತಿರದ ರೈತರ ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ಹುಡುಕಿ.'), cta: b('Open Map', 'ನಕ್ಷೆ ತೆರೆಯಿರಿ') },
    { nav: 'cart', img: MINIMAL_ILLUSTRATIONS.harvest, ic: 'shopping-cart', title: b('12. Multi-Lot Procurement Cart', '12. ಖರೀದಿ ಬುಟ್ಟಿ (Cart)'), desc: b(`${(state.cart || []).filter((c) => c.buyerId === user.uid).length} lot(s) queued for bulk purchase request.`, 'ಬಹು ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ಒಟ್ಟಿಗೆ ಖರೀದಿಗೆ ವಿನಂತಿಸಿ.'), cta: b('Open Cart', 'ಬುಟ್ಟಿ ತೆರೆಯಿರಿ') },
    { nav: 'buyer_demands', img: MINIMAL_ILLUSTRATIONS.trade, ic: 'megaphone', title: b('13. Post Crop Requirements', '13. ಬೆಳೆ ಬೇಡಿಕೆ ಪ್ರಕಟಿಸಿ'), desc: b('Publish what you want to buy and receive competitive farmer quotes directly.', 'ನಿಮ್ಮ ಬೇಡಿಕೆಯನ್ನು ಪ್ರಕಟಿಸಿ ರೈತರಿಂದ ನೇರ ದರ ಪ್ರಸ್ತಾವನೆ ಪಡೆಯಿರಿ.'), cta: b('Manage Demands', 'ಬೇಡಿಕೆಗಳು') },
    { nav: 'logistics_hub', img: MINIMAL_ILLUSTRATIONS.tractor, ic: 'truck', title: b('14. Cold Storage, Transport & QR', '14. ಗೋದಾಮು, ಸಾಗಾಟ ಮತ್ತು QR'), desc: b('Search nearby cold storages on OSM, book trucks & verify lot traceability QR.', 'ಶೀತಲ ಗೃಹ ಹುಡುಕಿ, ಸಾಗಾಟ ಬುಕ್ ಮಾಡಿ ಮತ್ತು QR ಪತ್ತೆ ಪರಿಶೀಲಿಸಿ.'), cta: b('Open Logistics', 'ಲಾಜಿಸ್ಟಿಕ್ಸ್') },
    { nav: 'demo_wallet', img: MINIMAL_ILLUSTRATIONS.mandi, ic: 'wallet', title: b('15. Payments & Escrow (Demo)', '15. ಪಾವತಿ ಮತ್ತು ಎಸ್ಕ್ರೋ (ಡೆಮೊ)'), desc: b('Review prototype transaction ledger & escrow flow Explainer (No real money).', 'ಡೆಮೊ ಪಾವತಿ ವಿವರ ಮತ್ತು ರಶೀದಿಗಳನ್ನು ನೋಡಿ.'), cta: b('Open Ledger', 'ಲೆಡ್ಜರ್ ನೋಡಿ') },
  ];

  const dealMatches = activeListings
    .map((l) => ({ listing: l, cmp: compareListingWithGeminiMandi(l, buyerUi.mandiRecords) }))
    .filter((x) => x.cmp.comparable)
    .sort((a, b2) => a.cmp.pct - b2.cmp.pct);
  const topDeal = dealMatches[0] || null;
  const cachedMandi = getCachedGeminiMandi();
  const totalOrderSpend = myOrders
    .filter((o) => o.status !== 'rejected')
    .reduce((sum, o) => sum + Number(o.totalAmount || (Number(o.offeredPricePerQtl || 0) * Number(o.quantityQtl || 0))), 0);

  return `
    <section class="app-welcome-banner">
      <div>
        <h2>${b(`Welcome, ${user.name}`, `ಸ್ವಾಗತ, ${user.name}`)}</h2>
        <p>${b('Buy directly from Karnataka farmers with transparent 8-stage tracking and real APMC price benchmarks.', 'ರೈತರಿಂದ ನೇರವಾಗಿ ಬೆಳೆ ಖರೀದಿಸಿ ಮತ್ತು ಪ್ರತಿಯೊಂದು ಆರ್ಡರ್‌ನ್ನು ನೇರವಾಗಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.')}</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-lg" data-nav="marketplace">${icon('store')} ${b('Explore Crops', 'ಬೆಳೆಗಳನ್ನು ನೋಡಿ')}</button>
        <button type="button" class="btn btn-secondary btn-lg" data-nav="cart">${icon('shopping-cart')} ${b('Cart', 'ಬುಟ್ಟಿ')} (${(state.cart || []).filter((c) => c.buyerId === user.uid).length})</button>
        <button type="button" class="btn btn-outline btn-lg" data-nav="help">${icon('help-circle')} ${t('help_btn')}</button>
      </div>
    </section>

    <section class="stats-grid" aria-label="${b('Procurement Summary', 'ಖರೀದಿ ಸಾರಾಂಶ')}">
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Available Crops', 'ಲಭ್ಯ ಬೆಳೆಗಳು')}</span>
          <span class="stat-badge stat-badge-green">${icon('store')}</span>
        </div>
        <div class="stat-value">${activeListings.length}</div>
        <div class="stat-meta">${farmersCount} ${b('registered farmers', 'ನೋಂದಾಯಿತ ರೈತರು')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('My Orders', 'ನನ್ನ ಆರ್ಡರ್')}</span>
          <span class="stat-badge stat-badge-blue">${icon('truck')}</span>
        </div>
        <div class="stat-value">${myOrders.length}</div>
        <div class="stat-meta">${b('Tracked live requests', 'ಪ್ರಗತಿಯಲ್ಲಿರುವ ಆರ್ಡರ್')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Favourites', 'ಮೆಚ್ಚಿನ ಪಟ್ಟಿ')}</span>
          <span class="stat-badge stat-badge-amber">${icon('heart')}</span>
        </div>
        <div class="stat-value">${myWish.length}</div>
        <div class="stat-meta">${b('Saved watchlisted lots', 'ಉಳಿಸಿದ ಬೆಳೆ ಪಟ್ಟಿ')}</div>
      </article>
      <article class="stat-card">
        <div class="stat-top">
          <span class="stat-label">${b('Order Volume', 'ಒಟ್ಟು ಖರೀದಿ')}</span>
          <span class="stat-badge stat-badge-ink">${icon('indian-rupee')}</span>
        </div>
        <div class="stat-value">${totalOrderSpend > 0 ? `₹${Math.round(totalOrderSpend).toLocaleString('en-IN')}` : '₹0'}</div>
        <div class="stat-meta">${b('Active + completed orders', 'ನೈಜ ಆರ್ಡರ್ ಮೌಲ್ಯ')}</div>
      </article>
    </section>

    ${topDeal ? `
      <section class="alert alert-info" style="margin-bottom:24px;justify-content:space-between;align-items:center;flex-wrap:wrap">
        <span><strong>${b('Best Deal Spotlight (Verified vs APMC):', 'ಉತ್ತಮ ದರ (APMC ಹೋಲಿಕೆ):')}</strong> ${esc(topDeal.listing.cropName)} by ${esc(topDeal.listing.farmerName)} @ <strong class="mono">₹${topDeal.listing.pricePerQuintal}/qtl</strong> (${topDeal.cmp.pct}% vs APMC ₹${topDeal.cmp.mandiMedian})</span>
        <button type="button" class="btn btn-primary btn-xs" data-nav="best_deals">${b('Inspect Deals', 'ದರ ಹೋಲಿಸಿ')}</button>
      </section>
    ` : cachedMandi?.summary?.modalPrice ? `
      <section class="card" style="margin-bottom:24px">
        <strong>${b('Latest Grounded Mandi Benchmark:', 'ಇತ್ತೀಚಿನ ಮಂಡಿ ದರ:')}</strong> ${esc(cachedMandi.query?.commodity || '')} @ ${esc(cachedMandi.nearestMandi?.name || '')} — Modal <strong class="mono">₹${cachedMandi.summary.modalPrice}/qtl</strong>
      </section>
    ` : ''}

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
  `;
}

function getFilteredListings(state) {
  return state.listings.filter((l) => {
    if (l.status !== 'active') return false;
    if (buyerUi.crop && l.cropId !== buyerUi.crop) return false;
    if (buyerUi.categoryFilter) {
      const crop = getCropById(l.cropId);
      if (buyerUi.categoryFilter === 'Vegetables' && crop.category !== 'Vegetables') return false;
      if (buyerUi.categoryFilter === 'Fruits' && crop.category !== 'Fruits') return false;
    }
    if (buyerUi.district && l.district !== buyerUi.district) return false;
    if (buyerUi.taluk && l.taluk.toLowerCase() !== buyerUi.taluk.toLowerCase()) return false;
    if (buyerUi.quality && l.quality !== buyerUi.quality) return false;
    if (buyerUi.maxPrice && Number(l.pricePerQuintal) > Number(buyerUi.maxPrice)) return false;
    if (buyerUi.minQty && Number(l.quantityQuintal) < Number(buyerUi.minQty)) return false;
    if (buyerUi.search) {
      const q = buyerUi.search.toLowerCase();
      const hay = `${l.cropName} ${l.farmerName} ${l.taluk} ${l.district} ${l.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderListingCard(l, user, state) {
  const dist = getDistrictById(l.district);
  const farmer = state.users.find((u) => u.uid === l.farmerId);
  const wished = state.wishlist.some((w) => w.userId === user.uid && w.listingId === l.id);
  const inCart = (state.cart || []).some((c) => c.buyerId === user.uid && c.listingId === l.id);
  const compared = buyerUi.compareIds.includes(l.id);
  const perKg = (Number(l.pricePerQuintal) / 100).toFixed(2);
  const cmp = buyerUi.mandiRecords.length ? compareListingWithGeminiMandi(l, buyerUi.mandiRecords) : null;
  const match = computeBuyerMatchScore(l, user, state.users, cmp?.comparable ? cmp.mandiMedian : null);

  return `
    <article class="listing-card">
      <div class="listing-media">
        <img src="${esc(l.imageUrl)}" alt="${esc(l.cropName)}" />
        <span class="listing-grade-pill">${esc(l.quality)} • ${match.score}% Fit</span>
        <button type="button" class="listing-wish-btn" data-action="toggle-wish" data-id="${l.id}" aria-label="Save to favourites">${wished ? '♥' : '♡'}</button>
      </div>
      <div class="listing-body">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <h4>${esc(l.cropName)}</h4>
          <span class="badge ${farmer?.trustScore ? 'badge-green' : 'badge-gray'}">${farmer?.trustScore ? `${Number(farmer.trustScore).toFixed(1)} ★` : b('New', 'ಹೊಸ')}</span>
        </div>
        <div class="muted">${icon('map-pin')} ${esc(b(dist.en, dist.kn))}, ${esc(l.taluk)} (${match.distanceKm} km) • ${esc(l.farmerName)}</div>
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <div>
            <span class="listing-price">₹${Number(l.pricePerQuintal).toLocaleString('en-IN')}<span class="muted" style="font-weight:500">/qtl</span></span>
            <div class="muted mono" style="font-size:0.8rem">≈ ₹${perKg} / kg</div>
          </div>
          <span class="mono" style="font-weight:700">${l.quantityQuintal} qtl</span>
        </div>
        ${cmp?.comparable ? `<div class="badge ${cmp.verdict === 'below_mandi' ? 'badge-green' : cmp.verdict === 'fair_market' ? 'badge-blue' : 'badge-amber'}">${cmp.pct > 0 ? `+${cmp.pct}%` : `${cmp.pct}%`} vs APMC ₹${cmp.mandiMedian}</div>` : ''}
        <div class="listing-actions" style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" style="flex:1" data-action="view-listing-details" data-id="${l.id}">${b('Details & Buy', 'ಖರೀದಿಸಿ')}</button>
          <button type="button" class="btn ${inCart ? 'btn-secondary' : 'btn-outline'} btn-sm" data-action="add-to-cart" data-id="${l.id}">${inCart ? b('In Cart', 'ಬುಟ್ಟಿಯಲ್ಲಿದೆ') : b('+ Cart', '+ ಬುಟ್ಟಿ')}</button>
          <button type="button" class="btn ${compared ? 'btn-secondary' : 'btn-ghost'} btn-xs" data-action="toggle-compare" data-id="${l.id}">${compared ? '✓ Compare' : 'Compare'}</button>
        </div>
      </div>
    </article>
  `;
}

function renderMarketplace(user, state) {
  const filtered = getFilteredListings(state);
  const selectedDist = buyerUi.district ? getDistrictById(buyerUi.district) : null;
  const catCards = [
    { id: '', cat: '', img: MINIMAL_ILLUSTRATIONS.harvest, label: b('All Crops', 'ಎಲ್ಲಾ ಬೆಳೆಗಳು') },
    { id: 'paddy', cat: '', img: AGRI_IMAGES.paddy, label: b('Rice / Paddy', 'ಭತ್ತ / ಅಕ್ಕಿ') },
    { id: 'ragi', cat: '', img: AGRI_IMAGES.ragi, label: b('Ragi / Millets', 'ರಾಗಿ / ಸಿರಿಧಾನ್ಯ') },
    { id: 'maize', cat: '', img: AGRI_IMAGES.maize, label: b('Maize', 'ಮೆಕ್ಕೆಜೋಳ') },
    { id: 'sugarcane', cat: '', img: AGRI_IMAGES.sugarcane, label: b('Sugarcane', 'ಕಬ್ಬು') },
    { id: 'tomato', cat: '', img: AGRI_IMAGES.tomato, label: b('Tomato', 'ಟೊಮ್ಯಾಟೊ') },
    { id: 'onion', cat: '', img: AGRI_IMAGES.onion, label: b('Onion', 'ಈರುಳ್ಳಿ') },
    { id: 'potato', cat: '', img: AGRI_IMAGES.potato, label: b('Potato', 'ಆಲೂಗಡ್ಡೆ') },
    { id: 'cotton', cat: '', img: AGRI_IMAGES.cotton, label: b('Cotton', 'ಹತ್ತಿ') },
    { id: '', cat: 'Fruits', img: AGRI_IMAGES.fruits, label: b('Fruits', 'ಹಣ್ಣುಗಳು') },
    { id: '', cat: 'Vegetables', img: AGRI_IMAGES.vegetables, label: b('Vegetables', 'ತರಕಾರಿಗಳು') },
  ];

  return `
    <div class="category-strip">
      ${catCards.map((c) => {
        const active = buyerUi.crop === c.id && buyerUi.categoryFilter === c.cat;
        return `
          <button type="button" class="category-card ${active ? 'active' : ''}" data-cat-crop="${c.id}" data-cat-group="${c.cat}">
            <img src="${c.img}" alt="${esc(c.label)}" loading="lazy" onerror="this.onerror=null;this.src='./assets/images/paddy.jpg';" />
            <span>${esc(c.label)}</span>
          </button>
        `;
      }).join('')}
    </div>

    <div class="card" style="margin-bottom:18px">
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <div style="flex:1;min-width:220px"><input type="text" id="flt-search" value="${esc(buyerUi.search)}" placeholder="${b('Search crop, farmer, or district...', 'ಬೆಳೆ, ರೈತರು ಅಥವಾ ಜಿಲ್ಲೆ ಹುಡುಕಿ...')}" /></div>
        <button type="button" class="btn btn-outline" id="btn-voice-search" aria-label="Voice search">${icon('mic')} ${b('Voice Search', 'ಧ್ವನಿ ಹುಡುಕಾಟ')}</button>
        <button type="button" class="btn btn-primary" id="btn-apply-filters">${icon('search')} ${b('Search', 'ಹುಡುಕಿ')}</button>
        <button type="button" class="btn btn-secondary" id="btn-toggle-more-filters">${buyerUi.showMoreFilters ? b('Hide Filters', 'ಫಿಲ್ಟರ್ ಮುಚ್ಚಿ') : b('More Filters', 'ಹೆಚ್ಚಿನ ಫಿಲ್ಟರ್')}</button>
        <button type="button" class="btn btn-ghost" id="btn-reset-filters">${b('Reset', 'ಅಳಿಸಿ')}</button>
      </div>

      ${buyerUi.showMoreFilters ? `
        <div class="form-row-3" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-hairline)">
          <div class="form-group"><label>${t('district_label')}</label><select id="flt-district"><option value="">${b('All 31 Districts', 'ಎಲ್ಲಾ 31 ಜಿಲ್ಲೆಗಳು')}</option>${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}" ${buyerUi.district === d.id ? 'selected' : ''}>${esc(b(d.en, d.kn))}</option>`).join('')}</select></div>
          <div class="form-group"><label>${t('taluk_label')}</label><select id="flt-taluk"><option value="">${b('All Taluks', 'ಎಲ್ಲಾ ತಾಲೂಕುಗಳು')}</option>${selectedDist ? selectedDist.taluks.map((tk) => `<option value="${esc(tk)}" ${buyerUi.taluk === tk ? 'selected' : ''}>${esc(tk)}</option>`).join('') : ''}</select></div>
          <div class="form-group"><label>${b('Quality', 'ಗುಣಮಟ್ಟ')}</label><select id="flt-quality"><option value="">All</option><option value="Grade A" ${buyerUi.quality === 'Grade A' ? 'selected' : ''}>Grade A</option><option value="Grade B" ${buyerUi.quality === 'Grade B' ? 'selected' : ''}>Grade B</option><option value="Organic" ${buyerUi.quality === 'Organic' ? 'selected' : ''}>Organic</option></select></div>
          <div class="form-group"><label>${b('Max Price (₹/Qtl)', 'ಗರಿಷ್ಠ ದರ')}</label><input type="number" id="flt-max-price" value="${esc(buyerUi.maxPrice)}" /></div>
          <div class="form-group"><label>${b('Min Qty (Qtl)', 'ಕನಿಷ್ಠ ಪ್ರಮಾಣ')}</label><input type="number" id="flt-min-qty" value="${esc(buyerUi.minQty)}" /></div>
        </div>
      ` : ''}
    </div>

    <div class="listings-grid">
      ${filtered.map((l) => renderListingCard(l, user, state)).join('') || `
        <div class="card" style="grid-column:1/-1;text-align:center;padding:32px">
          <img src="${MINIMAL_ILLUSTRATIONS.harvest}" alt="No crops" style="width:192px;height:192px;object-fit:contain;margin:0 auto 16px;display:block" />
          <p class="muted">${b('No active crop listings found right now. Farmers will appear here as soon as they publish crops.', 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿಗಳಿಲ್ಲ. ರೈತರು ಬೆಳೆ ಪ್ರಕಟಿಸಿದ ತಕ್ಷಣ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.')}</p>
        </div>
      `}
    </div>

    ${buyerUi.compareIds.length ? `
      <div class="compare-float-bar">
        <span><strong>${buyerUi.compareIds.length}</strong> ${b('crop lot(s) selected for side-by-side comparison', 'ಬೆಳೆ ಪಟ್ಟಿಗಳನ್ನು ಹೋಲಿಕೆಗೆ ಆರಿಸಲಾಗಿದೆ')}</span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-open-compare">${b('Compare Side-by-Side', 'ಹೋಲಿಕೆ ನೋಡಿ')}</button>
          <button type="button" class="btn btn-outline btn-xs" style="color:#fff;border-color:rgba(255,255,255,0.4)" id="btn-clear-compare">${b('Clear', 'ತೆಗೆದುಹಾಕಿ')}</button>
        </div>
      </div>
    ` : ''}
  `;
}

function renderBuyerMap(user, state) {
  const active = (state.listings || []).filter((l) => l.status === 'active');
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">${b('Interactive Karnataka Farmer & Crop Map', 'ಕರ್ನಾಟಕ ರೈತರು ಮತ್ತು ಬೆಳೆಗಳ ನಕ್ಷೆ')}</h3>
          <p class="muted">${b('Real OpenStreetMap view plotting active farmer crop lots and nearby APMCs.', 'ಸಕ್ರಿಯ ರೈತ ಪಟ್ಟಿಗಳು ಮತ್ತು APMC ಕೇಂದ್ರಗಳ ನಕ್ಷೆ.')}</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-nav="marketplace">${b('List View', 'ಪಟ್ಟಿ ನೋಡಿ')}</button>
      </div>
      <div id="buyer-leaflet-map" class="leaflet-map-box" style="margin-bottom:16px"></div>
      <div class="grid-3">
        ${active.slice(0, 9).map((l) => {
          const dist = getDistrictById(l.district);
          const match = computeBuyerMatchScore(l, user, state.users);
          return `
            <div class="card" style="background:var(--bg-canvas)">
              <strong>${esc(l.cropName)}</strong> <span class="badge badge-green">${match.score}% Fit</span>
              <div class="muted">${esc(b(dist.en, dist.kn))}, ${esc(l.taluk)} (${match.distanceKm} km)</div>
              <div class="mono" style="font-weight:700;margin:6px 0">₹${l.pricePerQuintal}/qtl • ${l.quantityQuintal} qtl</div>
              <button type="button" class="btn btn-primary btn-xs" data-action="view-listing-details" data-id="${l.id}">${b('Inspect & Buy', 'ಖರೀದಿಸಿ')}</button>
            </div>
          `;
        }).join('') || `<p class="muted">${b('No active listings to plot on map yet.', 'ನಕ್ಷೆಯಲ್ಲಿ ತೋರಿಸಲು ಇನ್ನೂ ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳಿಲ್ಲ.')}</p>`}
      </div>
    </div>
  `;
}

function renderBuyerCart(user, state) {
  const myCart = (state.cart || []).filter((c) => c.buyerId === user.uid);
  const rows = myCart
    .map((ci) => {
      const listing = state.listings.find((l) => l.id === ci.listingId && l.status === 'active');
      return listing ? { cartItem: ci, listing } : null;
    })
    .filter(Boolean);
  const grandTotal = rows.reduce((s, r) => s + Number(r.cartItem.quantityQtl) * Number(r.listing.pricePerQuintal), 0);

  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${b('Multi-Lot Procurement Cart', 'ಖರೀದಿ ಬುಟ್ಟಿ (Cart)')} (${rows.length})</h3>
        ${rows.length ? `<button type="button" class="btn btn-primary btn-sm" id="btn-checkout-cart">${b('Submit All Purchase Requests', 'ಎಲ್ಲ ಖರೀದಿ ವಿನಂತಿಗಳನ್ನು ಕಳುಹಿಸಿ')} (₹${grandTotal.toLocaleString('en-IN')})</button>` : ''}
      </div>
      ${rows.length ? `
        <div class="table-wrap"><table>
          <thead><tr><th>Crop & Farmer</th><th>Rate / Qtl</th><th>Qty (Qtl)</th><th>Line Total</th><th>Action</th></tr></thead>
          <tbody>
            ${rows.map(({ cartItem, listing }) => `
              <tr>
                <td><strong>${esc(listing.cropName)}</strong><div class="muted">${esc(listing.farmerName)} • ${esc(getDistrictById(listing.district).en)} (max ${listing.quantityQuintal} qtl)</div></td>
                <td class="mono">₹${Number(listing.pricePerQuintal).toLocaleString('en-IN')}</td>
                <td><input type="number" class="cart-qty-input" data-cart-id="${cartItem.id}" value="${cartItem.quantityQtl}" min="1" max="${listing.quantityQuintal}" style="width:90px;min-height:36px" /></td>
                <td class="mono"><strong>₹${(Number(cartItem.quantityQtl) * Number(listing.pricePerQuintal)).toLocaleString('en-IN')}</strong></td>
                <td><button type="button" class="btn btn-danger btn-xs" data-action="remove-cart" data-id="${cartItem.id}">&times;</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table></div>
      ` : `<p class="muted">${b('Your cart is empty. Click "+ Cart" on any crop listing in Explore Crops.', 'ನಿಮ್ಮ ಬುಟ್ಟಿ ಖಾಲಿ ಇದೆ. ಬೆಳೆ ಪಟ್ಟಿಗಳ ಮೇಲೆ "+ Cart" ಒತ್ತಿ ಸೇರಿಸಿ.')}</p>`}
    </div>
  `;
}

function renderFindFarmers(user, state) {
  const farmers = state.users.filter((u) => u.role === 'farmer' && !u.suspended);
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_find_farmers')} (${farmers.length})</h3>
      </div>
      ${farmers.length ? `
        <div class="grid-3">
          ${farmers.map((f) => {
            const lots = state.listings.filter((l) => l.farmerId === f.uid && l.status === 'active');
            const dist = getDistrictById(f.district);
            return `
              <div class="card" style="background:var(--bg-canvas)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <strong>${esc(f.name)}</strong>
                  <span class="badge ${f.trustScore ? 'badge-green' : 'badge-gray'}">${f.trustScore ? `${Number(f.trustScore).toFixed(1)} ★` : b('New', 'ಹೊಸ')}</span>
                </div>
                <div class="muted">${esc(b(dist.en, dist.kn))}, ${esc(f.taluk || '')}</div>
                <div class="muted" style="margin:6px 0">${lots.length} ${b('active crop lot(s)', 'ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿಗಳು')}</div>
                ${lots[0] ? `<button class="btn btn-primary btn-sm" data-action="view-listing-details" data-id="${lots[0].id}">${b('View Crop Lot', 'ಬೆಳೆ ನೋಡಿ')}</button>` : `<span class="muted">${b('No active crops listed yet', 'ಇನ್ನೂ ಬೆಳೆ ಹಾಕಿಲ್ಲ')}</span>`}
              </div>
            `;
          }).join('')}
        </div>
      ` : `<p class="muted">${b('No farmers registered yet.', 'ಇನ್ನೂ ಯಾವುದೇ ರೈತರು ನೋಂದಾಯಿಸಿಕೊಂಡಿಲ್ಲ.')}</p>`}
    </div>
  `;
}

function renderBestDeals(state) {
  const active = (state?.listings || []).filter((l) => l.status === 'active');
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_best_deals')}</h3>
        <button type="button" class="btn btn-primary btn-sm" id="btn-buyer-fetch-mandi">${b('Sync Live APMC Prices (Gemini AI)', 'ಲೈವ್ APMC ದರ ತರಿ (Gemini AI)')}</button>
      </div>
      ${buyerUi.mandiStatusMsg ? `<div class="alert alert-warn"><span>${esc(buyerUi.mandiStatusMsg)}</span></div>` : ''}
      ${!buyerUi.mandiRecords.length ? `<div class="alert alert-info"><span>${b('Click "Sync Live APMC Prices" to fetch Gemini Google Search verified rates and compare against farmer listings.', 'ರೈತರ ದರಗಳನ್ನು ಹೋಲಿಸಲು "ಲೈವ್ APMC ದರ ತರಿ" ಬಟನ್ ಒತ್ತಿರಿ.')}</span></div>` : ''}
      <div class="table-wrap"><table>
        <thead><tr><th>Listing</th><th>Farmer Ask</th><th>APMC Median</th><th>Difference</th><th>Action</th></tr></thead>
        <tbody>
          ${active.map((l) => {
            const cmp = compareListingWithGeminiMandi(l, buyerUi.mandiRecords);
            return `<tr>
              <td><strong>${esc(l.cropName)}</strong><div class="muted">${esc(l.farmerName)} • ${l.quantityQuintal} qtl</div></td>
              <td class="mono">₹${l.pricePerQuintal}/qtl</td>
              <td class="mono">${cmp.comparable ? `₹${cmp.mandiMedian}/qtl` : 'Unavailable'}</td>
              <td>${cmp.comparable ? `<span class="badge ${cmp.verdict === 'below_mandi' ? 'badge-green' : 'badge-amber'}">${cmp.pct}%</span>` : '—'}</td>
              <td><button class="btn btn-primary btn-xs" data-action="view-listing-details" data-id="${l.id}">${b('View', 'ನೋಡಿ')}</button></td>
            </tr>`;
          }).join('') || `<tr><td colspan="5" class="muted">${b('No active crop listings.', 'ಸಕ್ರಿಯ ಬೆಳೆ ಪಟ್ಟಿಗಳಿಲ್ಲ.')}</td></tr>`}
        </tbody>
      </table></div>
    </div>
  `;
}

function renderBulkProcurement(user, state) {
  const matching = state.listings.filter((l) => l.status === 'active' && l.cropId === buyerUi.bulkCrop).sort((a, b) => a.pricePerQuintal - b.pricePerQuintal);
  let remaining = Number(buyerUi.bulkQty) || 0;
  const allocation = [];
  for (const lot of matching) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(lot.quantityQuintal));
    allocation.push({ lot, take, cost: take * lot.pricePerQuintal });
    remaining -= take;
  }
  const totalAllocated = allocation.reduce((s, a) => s + a.take, 0);
  const totalCost = allocation.reduce((s, a) => s + a.cost, 0);

  return `
    <div class="card">
      <div class="card-header"><h3 class="card-title">${t('nav_bulk_procurement')}</h3></div>
      <div class="form-row-3">
        <div class="form-group"><label>${b('Crop', 'ಬೆಳೆ')}</label><select id="bulk-crop">${KARNATAKA_CROPS.map((c) => `<option value="${c.id}" ${buyerUi.bulkCrop === c.id ? 'selected' : ''}>${esc(b(c.en, c.kn))}</option>`).join('')}</select></div>
        <div class="form-group"><label>${b('Required Quantity (Quintals)', 'ಅಗತ್ಯ ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="bulk-qty" value="${buyerUi.bulkQty}" min="5" /></div>
        <div class="form-group" style="display:flex;align-items:flex-end"><button type="button" class="btn btn-secondary btn-block" id="btn-calc-bulk">${b('Split Across Lots', 'ರೈತರ ಪಟ್ಟಿಗಳಿಗೆ ವಿಭಜಿಸಿ')}</button></div>
      </div>
      ${allocation.length ? `
        <div class="alert alert-info"><span>Allocated <strong class="mono">${totalAllocated} qtl</strong> across <strong>${allocation.length}</strong> lot(s). Total: <strong class="mono">₹${totalCost.toLocaleString('en-IN')}</strong></span></div>
        <button type="button" class="btn btn-primary" id="btn-submit-bulk">${b('Send Bulk Purchase Requests', 'ಸಗಟು ಖರೀದಿ ವಿನಂತಿ ಕಳುಹಿಸಿ')}</button>
      ` : `<p class="muted">${b('No active lots found for this crop.', 'ಈ ಬೆಳೆಗೆ ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳಿಲ್ಲ.')}</p>`}
      <hr style="border:none;border-top:1px solid var(--border-hairline);margin:18px 0" />
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
        <h4>${b('Gemini AI Procurement Strategy & Sourcing Tips', 'Gemini AI ಖರೀದಿ ಸಲಹೆ')}</h4>
        <button type="button" class="btn btn-outline btn-sm" id="btn-gen-bulk-tip" ${buyerUi.aiBulkLoading ? 'disabled' : ''}>${icon('sparkles')} ${buyerUi.aiBulkLoading ? b('Analysing...', 'ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...') : b('Generate Sourcing Advice', 'AI ಸಲಹೆ ಪಡೆಯಿರಿ')}</button>
      </div>
      ${buyerUi.aiBulkTip ? `<div class="card" style="background:var(--bg-canvas)">${esc(buyerUi.aiBulkTip)}</div>` : `<p class="muted">${b('Uses central backend Gemini AI with your actual active Karnataka lot supply to suggest smart split-lot negotiation.', 'ಲಭ್ಯವಿರುವ ನೈಜ ರೈತ ಪಟ್ಟಿಗಳ ಆಧಾರದ ಮೇಲೆ ಖರೀದಿ ಸಲಹೆ ನೀಡುತ್ತದೆ.')}</p>`}
    </div>
  `;
}

function renderOrders(user, state, historyOnly = false) {
  const orders = state.orders.filter((o) => o.buyerId === user.uid && (!historyOnly || o.status === 'completed' || o.status === 'rejected'));
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${historyOnly ? b('Purchase History', 'ಖರೀದಿ ಇತಿಹಾಸ') : t('nav_orders')} (${orders.length})</h3>
        <span class="badge badge-blue">${b('Synchronized 8-Stage Order Tracker', '8-ಹಂತದ ನೇರ ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್')}</span>
      </div>
      ${orders.map((o) => {
        const farmerPhone = getVisiblePhone(o.farmerId, user, state.users, state.orders);
        const stIdx = resolveStageIndex(o);
        return `
          <div class="card" style="margin-bottom:16px;background:var(--bg-canvas)">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
              <div>
                <h4>${esc(o.cropName)} — <span class="mono">${o.quantityQuintal} qtl @ ₹${o.offeredPricePerQuintal}/qtl</span></h4>
                <div class="muted">${b('Farmer:', 'ರೈತರು:')} <strong>${esc(o.farmerName)}</strong> • ${b('Total:', 'ಒಟ್ಟು:')} <strong class="mono">₹${Number(o.totalAmount).toLocaleString('en-IN')}</strong></div>
                <div class="muted">${b('Farmer Phone:', 'ಫೋನ್:')} ${farmerPhone ? `<span class="mono text-green">${esc(farmerPhone)}</span>` : t('phone_masked')}</div>
                ${o.paymentStatus ? `<div class="muted">${b('Demo Payment Status:', 'ಪಾವತಿ ಸ್ಥಿತಿ:')} <strong>${esc(o.paymentStatus)}</strong> ${o.transactionId ? `(${esc(o.transactionId)})` : ''}</div>` : ''}
              </div>
              <div style="display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap">
                <span class="badge ${o.status === 'accepted' || o.status === 'completed' ? 'badge-green' : o.status === 'rejected' ? 'badge-red' : 'badge-amber'}">${esc(o.status)}</span>
                <button class="btn btn-outline btn-sm" data-action="open-order-chat" data-listing="${o.listingId}" data-buyer="${o.buyerId}" data-farmer="${o.farmerId}">${b('Chat', 'ಚಾಟ್')}</button>
                ${o.status === 'accepted' ? `<button class="btn btn-primary btn-sm" data-action="checkout-order" data-id="${o.id}">${b('Payment Prototype', 'ಪಾವತಿ (ಪ್ರೋಟೋಟೈಪ್)')}</button>` : ''}
                ${(o.status === 'accepted' || o.status === 'completed') ? `<button class="btn btn-secondary btn-sm" data-action="download-invoice" data-id="${o.id}">${t('download_pdf')}</button>` : ''}
                ${(o.status === 'accepted' && stIdx === 6) ? `<button class="btn btn-primary btn-sm" data-action="buyer-complete-order" data-id="${o.id}">${b('Confirm Delivery & Complete', 'ತಲುಪಿದೆ ಎಂದು ದೃಢೀಕರಿಸಿ')}</button>` : ''}
                ${(o.status === 'accepted' || o.status === 'completed') && !o.ratedByBuyer ? `<button class="btn btn-outline btn-sm" data-action="rate-order" data-id="${o.id}" data-target="${o.farmerId}">${b('Rate Farmer', 'ರೇಟಿಂಗ್ ನೀಡಿ')}</button>` : ''}
              </div>
            </div>
            ${renderOrderTimeline(o)}
          </div>
        `;
      }).join('') || `<p class="muted">${b('No orders found yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ.')}</p>`}
    </div>
  `;
}

function renderPriceForecast() {
  const crop = getCropById(buyerUi.forecastCrop);
  const matching = buyerUi.mandiRecords.filter((r) => {
    const k = crop.agmarknet.split('(')[0].trim().toLowerCase();
    const comm = (r.commodity || '').toLowerCase();
    return !comm || comm.includes(k) || k.includes(comm);
  });
  const fc = computeSevenDayForecast(matching);
  return `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${t('nav_price_forecast')}</h3>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-buyer-fetch-mandi">${b('Refresh APMC Data', 'APMC ಡೇಟಾ ನವೀಕರಿಸಿ')}</button>
      </div>
      <div class="form-group" style="max-width:420px"><label>${b('Commodity', 'ಬೆಳೆ')}</label><select id="fc-crop">${KARNATAKA_CROPS.map((c) => `<option value="${c.id}" ${buyerUi.forecastCrop === c.id ? 'selected' : ''}>${esc(b(c.en, c.kn))}</option>`).join('')}</select></div>
      ${fc.supported ? `
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Projected Median</th><th>Range</th></tr></thead><tbody>${fc.forecast.map((f) => `<tr><td class="mono">${f.date}</td><td class="mono"><strong>₹${f.predicted}</strong></td><td class="mono">₹${f.low} – ₹${f.high}</td></tr>`).join('')}</tbody></table></div>
      ` : `<div class="alert alert-warn"><span>${esc(fc.reason)}</span></div>`}
    </div>
  `;
}

function renderPurchaseAnalytics(user, state) {
  const valid = state.orders.filter((o) => o.buyerId === user.uid && o.status !== 'rejected');
  const totalSpend = valid.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const totalQtl = valid.reduce((s, o) => s + Number(o.quantityQuintal || 0), 0);

  // Real Crop Spend Breakdown from actual orders (zero synthetic 10% savings or fake trends)
  const cropMap = new Map();
  let verifiedSavings = 0;
  let comparedOrders = 0;
  for (const o of valid) {
    if (!cropMap.has(o.cropName)) cropMap.set(o.cropName, { qtl: 0, spend: 0 });
    const row = cropMap.get(o.cropName);
    row.qtl += Number(o.quantityQuintal || 0);
    row.spend += Number(o.totalAmount || 0);

    const cmp = buyerUi.mandiRecords.length ? compareListingWithGeminiMandi({ cropId: o.cropId, cropName: o.cropName, pricePerQuintal: o.offeredPricePerQuintal }, buyerUi.mandiRecords) : null;
    if (cmp?.comparable) {
      verifiedSavings += (cmp.mandiMedian - Number(o.offeredPricePerQuintal)) * Number(o.quantityQuintal);
      comparedOrders++;
    }
  }

  return `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">${b('Total Volume', 'ಒಟ್ಟು ಪ್ರಮಾಣ')}</div><div class="stat-value">${totalQtl} qtl</div></div>
      <div class="stat-card"><div class="stat-label">${b('Total Order Value', 'ಒಟ್ಟು ಮೌಲ್ಯ')}</div><div class="stat-value">₹${totalSpend.toLocaleString('en-IN')}</div></div>
      <div class="stat-card"><div class="stat-label">${b('Average Price', 'ಸರಾಸರಿ ದರ')}</div><div class="stat-value">${totalQtl ? `₹${Math.round(totalSpend / totalQtl)}` : '—'}</div></div>
      <div class="stat-card">
        <div class="stat-label">${b('Verified Savings vs APMC', 'APMC ಗಿಂತ ನೈಜ ಉಳಿತಾಯ')}</div>
        <div class="stat-value">${comparedOrders ? `₹${Math.round(verifiedSavings).toLocaleString('en-IN')}` : '—'}</div>
        <div class="muted" style="font-size:0.78rem">${comparedOrders ? `${comparedOrders} order(s) compared with live APMC` : b('Sync APMC prices to calculate real savings', 'ನೈಜ ಉಳಿತಾಯಕ್ಕೆ APMC ದರ ಸಿಂಕ್ ಮಾಡಿ')}</div>
      </div>
    </div>

    ${cropMap.size ? `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><h3 class="card-title">${b('Procurement Breakdown by Crop', 'ಬೆಳೆವಾರು ಖರೀದಿ ವಿವರ')}</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Crop</th><th>Volume</th><th>Total Spend</th><th>Share</th></tr></thead>
          <tbody>
            ${Array.from(cropMap.entries()).map(([crop, info]) => {
              const pct = totalSpend > 0 ? Math.round((info.spend / totalSpend) * 100) : 0;
              return `<tr><td><strong>${esc(crop)}</strong></td><td class="mono">${info.qtl} qtl</td><td class="mono">₹${info.spend.toLocaleString('en-IN')}</td><td><div style="background:var(--bg-subtle);border-radius:99px;height:10px;width:120px;display:inline-block;vertical-align:middle;margin-right:6px"><div style="background:var(--green-700);height:10px;border-radius:99px;width:${pct}%"></div></div><span class="mono">${pct}%</span></td></tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header"><h3 class="card-title">${t('nav_analytics')}</h3></div>
      ${valid.length ? `<div class="table-wrap"><table><thead><tr><th>Order</th><th>Crop</th><th>Farmer</th><th>Amount</th><th>PDF</th></tr></thead><tbody>${valid.map((o) => `<tr><td class="mono">${esc(o.id)}</td><td>${esc(o.cropName)}</td><td>${esc(o.farmerName)}</td><td class="mono">₹${Number(o.totalAmount).toLocaleString('en-IN')}</td><td><button class="btn btn-outline btn-xs" data-action="download-invoice" data-id="${o.id}">${t('download_pdf')}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="muted">${b('No order data yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್ ಮಾಹಿತಿ ಇಲ್ಲ.')}</p>`}
    </div>
  `;
}

function renderWishlist(user, state) {
  const wishIds = new Set(state.wishlist.filter((w) => w.userId === user.uid).map((w) => w.listingId));
  const items = state.listings.filter((l) => wishIds.has(l.id));
  const alerts = (state.priceAlerts || []).filter((a) => a.userId === user.uid);
  return `
    <div class="card" style="margin-bottom:16px">
      <div class="card-header"><h3 class="card-title">${b('Price Drop Alerts', 'ಬೆಲೆ ಇಳಿಕೆ ಎಚ್ಚರಿಕೆಗಳು')} (${alerts.length})</h3></div>
      <form id="form-price-alert" class="form-row-3">
        <div class="form-group"><label>${b('Crop', 'ಬೆಳೆ')}</label><select id="pa-crop">${KARNATAKA_CROPS.map((c) => `<option value="${c.id}">${esc(b(c.en, c.kn))}</option>`).join('')}</select></div>
        <div class="form-group"><label>${t('district_label')}</label><select id="pa-dist"><option value="">${b('All Districts', 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು')}</option>${KARNATAKA_DISTRICTS.map((d) => `<option value="${d.id}">${esc(b(d.en, d.kn))}</option>`).join('')}</select></div>
        <div class="form-group"><label>${b('Notify if Price ≤ (₹/Qtl)', 'ಗರಿಷ್ಠ ದರ (₹/ಕ್ವಿಂಟಾಲ್)')}</label><div style="display:flex;gap:8px"><input type="number" id="pa-target" min="100" required placeholder="3500" /><button type="submit" class="btn btn-primary btn-sm">${b('Set Alert', 'ಎಚ್ಚರಿಕೆ ಇಡಿ')}</button></div></div>
      </form>
      ${alerts.length ? `<div style="margin-top:8px">${alerts.map((al) => `<span class="badge badge-green" style="margin-right:8px">${esc(getCropById(al.cropId).en)} ≤ ₹${al.targetPrice} <button type="button" data-action="del-alert" data-id="${al.id}" style="background:none;border:none;cursor:pointer;font-weight:700">&times;</button></span>`).join('')}</div>` : ''}
    </div>
    <div class="card" style="margin-bottom:16px"><h3 class="card-title">${t('nav_wishlist')} (${items.length})</h3></div>
    <div class="listings-grid">${items.map((l) => renderListingCard(l, user, state)).join('') || `<div class="card"><p class="muted">${b('No favourite crops saved yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಬೆಳೆಗಳನ್ನು ಉಳಿಸಿಲ್ಲ.')}</p></div>`}</div>
  `;
}

export function bindBuyerEvents(root, ctx) {
  const { user, state, refresh, toast, openModal, closeModal, navigate } = ctx;

  // Category cards
  root.querySelectorAll('[data-cat-crop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      buyerUi.crop = btn.dataset.catCrop;
      buyerUi.categoryFilter = btn.dataset.catGroup;
      refresh();
    });
  });

  root.querySelector('#btn-toggle-more-filters')?.addEventListener('click', () => {
    buyerUi.showMoreFilters = !buyerUi.showMoreFilters;
    refresh();
  });

  root.querySelector('#btn-voice-search')?.addEventListener('click', () => {
    startVoiceRecognition(getLang(), (txt) => {
      buyerUi.search = txt;
      refresh();
    }, (err) => toast(err, 'warn'));
  });

  root.querySelector('#flt-district')?.addEventListener('change', (e) => {
    buyerUi.district = e.target.value;
    buyerUi.taluk = '';
    refresh();
  });
  root.querySelector('#btn-apply-filters')?.addEventListener('click', () => {
    buyerUi.search = root.querySelector('#flt-search')?.value.trim() || '';
    if (root.querySelector('#flt-district')) buyerUi.district = root.querySelector('#flt-district').value;
    if (root.querySelector('#flt-taluk')) buyerUi.taluk = root.querySelector('#flt-taluk').value;
    if (root.querySelector('#flt-quality')) buyerUi.quality = root.querySelector('#flt-quality').value;
    if (root.querySelector('#flt-max-price')) buyerUi.maxPrice = root.querySelector('#flt-max-price').value;
    if (root.querySelector('#flt-min-qty')) buyerUi.minQty = root.querySelector('#flt-min-qty').value;
    refresh();
  });
  root.querySelector('#btn-reset-filters')?.addEventListener('click', () => {
    buyerUi = { ...buyerUi, search: '', crop: '', categoryFilter: '', district: '', taluk: '', quality: '', maxPrice: '', minQty: '' };
    refresh();
  });

  root.querySelectorAll('[data-action="toggle-wish"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const wishId = `${user.uid}__${btn.dataset.id}`;
      if (state.wishlist.some((w) => w.id === wishId)) await deleteDocItem('wishlist', wishId);
      else await createDoc('wishlist', { userId: user.uid, listingId: btn.dataset.id }, wishId);
    });
  });

  // Prominent Product Details + Purchase Request Wizard Modal
  root.querySelectorAll('[data-action="view-listing-details"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const l = state.listings.find((x) => x.id === btn.dataset.id);
      if (!l) return;
      const dist = getDistrictById(l.district);
      const perKg = (Number(l.pricePerQuintal) / 100).toFixed(2);
      openModal(`${esc(l.cropName)} — ${esc(l.farmerName)}`, `
        <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px">
          <img src="${esc(l.imageUrl)}" alt="${esc(l.cropName)}" style="width:200px;height:150px;object-fit:cover;border-radius:14px" />
          <div style="flex:1;min-width:200px">
            <span class="badge badge-green">${esc(l.quality)}</span>
            <h3 style="margin:6px 0">${esc(l.cropName)}</h3>
            <div class="listing-price">₹${Number(l.pricePerQuintal).toLocaleString('en-IN')}/qtl <span class="muted">(₹${perKg}/kg)</span></div>
            <p class="muted" style="margin-top:6px">${b('Available:', 'ಲಭ್ಯತೆ:')} <strong>${l.quantityQuintal} qtl</strong></p>
            <p class="muted">${esc(b(dist.en, dist.kn))}, ${esc(l.taluk)}</p>
            <p style="margin-top:6px">${esc(l.description || '')}</p>
          </div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
          <button type="button" class="btn btn-outline" id="pd-contact">${b('Contact Farmer / Chat', 'ರೈತರನ್ನು ಸಂಪರ್ಕಿಸಿ')}</button>
        </div>
        <form id="form-purchase-wizard" class="card" style="background:var(--bg-canvas)">
          <h4 style="margin-bottom:10px">${b('Purchase Request Wizard', 'ಖರೀದಿ ವಿನಂತಿ ಫಾರ್ಮ್')}</h4>
          <div class="form-row">
            <div class="form-group"><label>${b('Quantity Needed (Quintals)', 'ಬೇಕಾದ ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="pw-qty" value="${Math.min(5, l.quantityQuintal)}" min="1" max="${l.quantityQuintal}" step="0.5" required /></div>
            <div class="form-group"><label>${b('Offered Price (₹ / Quintal)', 'ನಿಮ್ಮ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)')}</label><input type="number" id="pw-price" value="${l.pricePerQuintal}" min="100" required /></div>
          </div>
          <div class="form-group"><label>${b('Message to Farmer (Pickup / Quality Note)', 'ರೈತರಿಗೆ ಸಂದೇಶ')}</label><input type="text" id="pw-msg" placeholder="e.g. Ready to pick up within 2 days" /></div>
          <p class="privacy-note">${t('phone_privacy_note')}</p>
          <button type="submit" class="btn btn-primary btn-lg btn-block">${b('Request Purchase', 'ಖರೀದಿ ವಿನಂತಿ ಕಳುಹಿಸಿ')}</button>
        </form>
      `, (modalEl) => {
        modalEl.querySelector('#pd-contact').addEventListener('click', () => {
          closeModal();
          root.querySelector(`[data-action="open-listing-chat"][data-id="${l.id}"]`)?.click();
          // Fallback trigger if chat button isn't on card
          ctx.openChatForListing?.(l);
        });
        modalEl.querySelector('#form-purchase-wizard').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const qty = Number(modalEl.querySelector('#pw-qty').value);
          const price = Number(modalEl.querySelector('#pw-price').value);
          const msg = modalEl.querySelector('#pw-msg').value.trim();
          const now = Date.now();
          await createDoc('orders', {
            listingId: l.id,
            cropId: l.cropId,
            cropName: l.cropName,
            farmerId: l.farmerId,
            farmerName: l.farmerName,
            buyerId: user.uid,
            buyerName: user.name,
            quantityQuintal: qty,
            offeredPricePerQuintal: price,
            totalAmount: qty * price,
            buyerMessage: msg,
            status: price === l.pricePerQuintal ? 'pending' : 'negotiating',
            stageIndex: 0,
            stageHistory: [{ stage: 'request_submitted', timestamp: now }],
            paymentMethod: '',
            paymentStatus: '',
            transactionId: '',
            ratedByBuyer: false,
            ratedByFarmer: false,
          });
          await pushNotification({
            userId: l.farmerId,
            title: 'New Buyer Request / ಹೊಸ ಖರೀದಿ ಬೇಡಿಕೆ',
            body: `${user.name} requested ${qty} qtl of ${l.cropName} at ₹${price}/qtl.`,
            linkView: 'buyer_requests',
          });
          closeModal();
          toast(b('Purchase request sent to farmer!', 'ಖರೀದಿ ವಿನಂತಿ ರೈತರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ!'));
          navigate('orders');
        });
      });
    });
  });

  root.querySelectorAll('[data-action="buyer-complete-order"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (!ord) return;
      await advanceOrderStage(ord, 7, 'completed', ord.farmerId, 'farmer_orders');
      toast(b('Order marked Completed! You can now rate the farmer.', 'ಆರ್ಡರ್ ಪೂರ್ಣಗೊಂಡಿದೆ!'));
    });
  });

  root.querySelector('#btn-buyer-fetch-mandi')?.addEventListener('click', async () => {
    const res = await fetchGeminiMandiPrices({
      commodity: buyerUi.forecastCrop || 'ragi',
      district: user.district || 'belagavi',
      language: getLang(),
    });
    const comm = res.query?.commodity || buyerUi.forecastCrop || '';
    buyerUi.mandiRecords = (res.priceRecords || []).map((r) => ({ ...r, commodity: r.commodity || comm }));
    buyerUi.mandiStatusMsg = res.error || '';
    refresh();
  });
  root.querySelector('#btn-calc-bulk')?.addEventListener('click', () => {
    buyerUi.bulkCrop = root.querySelector('#bulk-crop').value;
    buyerUi.bulkQty = Number(root.querySelector('#bulk-qty').value);
    refresh();
  });
  root.querySelector('#btn-submit-bulk')?.addEventListener('click', async () => {
    const matching = state.listings.filter((l) => l.status === 'active' && l.cropId === buyerUi.bulkCrop).sort((a, b) => a.pricePerQuintal - b.pricePerQuintal);
    let remaining = Number(buyerUi.bulkQty) || 0;
    let count = 0;
    for (const lot of matching) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(lot.quantityQuintal));
      await createDoc('orders', {
        listingId: lot.id,
        cropId: lot.cropId,
        cropName: lot.cropName,
        farmerId: lot.farmerId,
        farmerName: lot.farmerName,
        buyerId: user.uid,
        buyerName: user.name,
        quantityQuintal: take,
        offeredPricePerQuintal: lot.pricePerQuintal,
        totalAmount: take * lot.pricePerQuintal,
        buyerMessage: 'Bulk procurement lot allocation',
        status: 'pending',
        stageIndex: 0,
        stageHistory: [{ stage: 'request_submitted', timestamp: Date.now() }],
        paymentMethod: '',
        paymentStatus: '',
        transactionId: '',
        ratedByBuyer: false,
        ratedByFarmer: false,
      });
      await pushNotification({ userId: lot.farmerId, title: 'New Bulk Request', body: `${user.name} requested ${take} qtl of ${lot.cropName}.`, linkView: 'buyer_requests' });
      remaining -= take;
      count++;
    }
    toast(b(`Submitted ${count} bulk requests!`, `${count} ಸಗಟು ವಿನಂತಿಗಳನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ!`));
    navigate('orders');
  });
  root.querySelector('#fc-crop')?.addEventListener('change', (e) => { buyerUi.forecastCrop = e.target.value; refresh(); });
  root.querySelectorAll('[data-action="download-invoice"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ord = state.orders.find((o) => o.id === btn.dataset.id);
      if (ord) downloadOrderInvoicePdf(ord, getVisiblePhone(ord.farmerId, user, state.users, state.orders), getVisiblePhone(ord.buyerId, user, state.users, state.orders));
    });
  });

  // Cart actions (#17)
  root.querySelectorAll('[data-action="add-to-cart"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const l = state.listings.find((x) => x.id === btn.dataset.id);
      if (!l) return;
      const cartId = `${user.uid}__${l.id}`;
      await createDoc('cart', { buyerId: user.uid, listingId: l.id, quantityQtl: Math.min(5, Number(l.quantityQuintal)) }, cartId);
      toast(b('Added lot to procurement cart!', 'ಬೆಳೆ ಪಟ್ಟಿಯನ್ನು ಬುಟ್ಟಿಗೆ ಸೇರಿಸಲಾಗಿದೆ!'));
    });
  });
  root.querySelectorAll('.cart-qty-input').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const { updateDocItem } = await import('../services/db.js');
      await updateDocItem('cart', inp.dataset.cartId, { quantityQtl: Math.max(1, Number(inp.value)) });
    });
  });
  root.querySelectorAll('[data-action="remove-cart"]').forEach((btn) => {
    btn.addEventListener('click', () => deleteDocItem('cart', btn.dataset.id));
  });
  root.querySelector('#btn-checkout-cart')?.addEventListener('click', async () => {
    const myCart = (state.cart || []).filter((c) => c.buyerId === user.uid);
    let sent = 0;
    for (const ci of myCart) {
      const l = state.listings.find((x) => x.id === ci.listingId && x.status === 'active');
      if (!l) continue;
      const qty = Math.min(Number(ci.quantityQtl), Number(l.quantityQuintal));
      await createDoc('orders', {
        listingId: l.id,
        cropId: l.cropId,
        cropName: l.cropName,
        farmerId: l.farmerId,
        farmerName: l.farmerName,
        buyerId: user.uid,
        buyerName: user.name,
        quantityQuintal: qty,
        offeredPricePerQuintal: l.pricePerQuintal,
        totalAmount: qty * l.pricePerQuintal,
        buyerMessage: 'Multi-lot Cart checkout request',
        status: 'pending',
        stageIndex: 0,
        stageHistory: [{ stage: 'request_submitted', timestamp: Date.now() }],
        paymentMethod: '',
        paymentStatus: '',
      });
      await pushNotification({ userId: l.farmerId, title: 'New Cart Order Request', body: `${user.name} requested ${qty} qtl of ${l.cropName}.`, linkView: 'buyer_requests' });
      await deleteDocItem('cart', ci.id);
      sent++;
    }
    toast(b(`Submitted ${sent} purchase request(s)!`, `${sent} ಖರೀದಿ ವಿನಂತಿಗಳನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ!`));
    navigate('orders');
  });

  // Side-by-Side Compare Crops (#15)
  root.querySelectorAll('[data-action="toggle-compare"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (buyerUi.compareIds.includes(id)) buyerUi.compareIds = buyerUi.compareIds.filter((x) => x !== id);
      else if (buyerUi.compareIds.length < 4) buyerUi.compareIds = [...buyerUi.compareIds, id];
      else toast(b('Maximum 4 lots can be compared together.', 'ಗರಿಷ್ಠ 4 ಪಟ್ಟಿಗಳನ್ನು ಮಾತ್ರ ಹೋಲಿಸಬಹುದು.'), 'warn');
      refresh();
    });
  });
  root.querySelector('#btn-clear-compare')?.addEventListener('click', () => { buyerUi.compareIds = []; refresh(); });
  root.querySelector('#btn-open-compare')?.addEventListener('click', () => {
    const lots = buyerUi.compareIds.map((id) => state.listings.find((l) => l.id === id)).filter(Boolean);
    openModal(b('Side-by-Side Crop Comparison', 'ಬೆಳೆ ಪಟ್ಟಿಗಳ ಹೋಲಿಕೆ'), `
      <div class="table-wrap"><table>
        <thead><tr><th>Attribute</th>${lots.map((l) => `<th>${esc(l.cropName)}<div class="muted">${esc(l.farmerName)}</div></th>`).join('')}</tr></thead>
        <tbody>
          <tr><td>Price / Qtl</td>${lots.map((l) => `<td class="mono"><strong>₹${l.pricePerQuintal}</strong></td>`).join('')}</tr>
          <tr><td>Approx ₹ / Kg</td>${lots.map((l) => `<td class="mono">₹${(l.pricePerQuintal / 100).toFixed(2)}</td>`).join('')}</tr>
          <tr><td>Available Stock</td>${lots.map((l) => `<td class="mono">${l.quantityQuintal} qtl</td>`).join('')}</tr>
          <tr><td>Quality Grade</td>${lots.map((l) => `<td><span class="badge badge-green">${esc(l.quality)}</span></td>`).join('')}</tr>
          <tr><td>District / Taluk</td>${lots.map((l) => `<td>${esc(getDistrictById(l.district).en)}, ${esc(l.taluk)}</td>`).join('')}</tr>
          <tr><td>Match Score</td>${lots.map((l) => `<td class="mono">${computeBuyerMatchScore(l, user, state.users).score}%</td>`).join('')}</tr>
        </tbody>
      </table></div>
    `);
  });

  // Price Drop Alerts (#18)
  root.querySelector('#form-price-alert')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createDoc('priceAlerts', {
      userId: user.uid,
      cropId: root.querySelector('#pa-crop').value,
      district: root.querySelector('#pa-dist').value,
      targetPrice: Number(root.querySelector('#pa-target').value),
      active: true,
    });
    toast(b('Price drop alert saved!', 'ಬೆಲೆ ಇಳಿಕೆ ಎಚ್ಚರಿಕೆ ಉಳಿಸಲಾಗಿದೆ!'));
  });
  root.querySelectorAll('[data-action="del-alert"]').forEach((btn) => {
    btn.addEventListener('click', () => deleteDocItem('priceAlerts', btn.dataset.id));
  });

  // Gemini AI Bulk Procurement Advice (#21)
  root.querySelector('#btn-gen-bulk-tip')?.addEventListener('click', async () => {
    buyerUi.aiBulkLoading = true;
    refresh();
    try {
      const lots = state.listings.filter((l) => l.status === 'active' && l.cropId === buyerUi.bulkCrop);
      const summaryLines = lots.map((l) => `${l.cropName}: ${l.quantityQuintal}qtl @ ₹${l.pricePerQuintal}/qtl in ${getDistrictById(l.district).en}`).join('; ');
      const r = await askGemini(`Buyer needs ${buyerUi.bulkQty} qtl of ${getCropById(buyerUi.bulkCrop).en}. Real active farmer lots available: ${summaryLines || 'None right now'}. Give practical split-procurement & transport negotiation advice in ${getLang() === 'kn' ? 'Kannada' : 'English'} without inventing prices.`, { language: getLang() });
      buyerUi.aiBulkTip = r.text;
    } catch (err) {
      buyerUi.aiBulkTip = err.message;
    } finally {
      buyerUi.aiBulkLoading = false;
      refresh();
    }
  });

  // Interactive Buyer Map (#16)
  if (root.querySelector('#buyer-leaflet-map')) {
    ensureLeaflet().then((L) => {
      const box = root.querySelector('#buyer-leaflet-map');
      if (!L || !box || box._leaflet_id) return;
      const center = getDistrictById(user.district || 'bengaluru_urban');
      const map = L.map(box).setView([center.lat, center.lng], 7);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
      state.listings.filter((l) => l.status === 'active').forEach((l) => {
        const d = getDistrictById(l.district);
        L.marker([d.lat, d.lng]).addTo(map).bindPopup(`<strong>${esc(l.cropName)}</strong><br/>₹${l.pricePerQuintal}/qtl (${l.quantityQuintal} qtl)<br/>${esc(l.farmerName)}, ${esc(d.en)}`);
      });
    });
  }

  if (!extrasUi.weatherData && user?.district) {
    ensureWeatherLoaded(user.district).catch(() => undefined);
  }
  bindExtrasEvents(root, ctx);
}
