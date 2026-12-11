const LANG_STORAGE_KEY = 'krishiai_lang';

export const TRANSLATIONS = {
  kn: {
    brand_sub: 'ಕರ್ನಾಟಕ ರೈತ ಸೇವಾ ವೇದಿಕೆ',
    api_setup: 'API ಮತ್ತು Firebase',
    home_btn: 'ಮುಖಪುಟ',
    help_btn: 'ಸಹಾಯ',
    listen_page: 'ಕೇಳಿ',
    terms_privacy: 'ನಿಯಮಗಳು ಮತ್ತು ಗೌಪ್ಯತೆ (Terms & Privacy)',
    hero_tag: 'ಕರ್ನಾಟಕದ 31 ಜಿಲ್ಲೆಗಳು • ನೇರ ರೈತ ಮಾರುಕಟ್ಟೆ • ನೈಜ ಮಾಹಿತಿ',
    hero_title: 'ರೈತರಿಗೆ ಸುಲಭ, ನಂಬಿಕಸ್ತ ಮತ್ತು ನೇರ ಕೃಷಿ ವ್ಯಾಪಾರ ವೇದಿಕೆ.',
    hero_desc: 'ಮಧ್ಯವರ್ತಿಗಳಿಲ್ಲದೆ ನಿಮ್ಮ ಬೆಳೆಯನ್ನು ನೇರವಾಗಿ ಖರೀದಿದಾರರಿಗೆ ಮಾರಾಟ ಮಾಡಿ. Gemini AI ನೈಜ ಮಂಡಿ ದರಗಳು, AI ಬೆಳೆ ವೈದ್ಯರು, ಭೂಮಿ RTC ಮಾಹಿತಿ ಮತ್ತು ಕನ್ನಡ ಧ್ವನಿ ಸಹಾಯವನ್ನು ಒಂದೇ ಕಡೆ ಪಡೆಯಿರಿ.',
    pillar_1_title: 'ರೈತ ಸ್ನೇಹಿ ಮತ್ತು ಹಿರಿಯರಿಗೆ ಸುಲಭ',
    pillar_1_desc: 'ದೊಡ್ಡ ಅಕ್ಷರಗಳು (A+/A++), ಹೈ ಕಾಂಟ್ರಾಸ್ಟ್, ಕನ್ನಡ ಆದ್ಯತೆ ಮತ್ತು ಧ್ವನಿ ಓದುವ ಸೌಲಭ್ಯ.',
    pillar_2_title: 'ಕೇವಲ ನೈಜ ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ',
    pillar_2_desc: 'ನಕಲಿ ದರಗಳಿಲ್ಲ — Gemini Google Search ದೃಢೀಕೃತ APMC ಮಂಡಿ ದರಗಳು ಮತ್ತು ನೈಜ ರೈತ ಪಟ್ಟಿಗಳು ಮಾತ್ರ.',
    pillar_3_title: 'ಸುರಕ್ಷಿತ ನೇರ ಸಂಪರ್ಕ',
    pillar_3_desc: 'ರೈತರು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಮಾತ್ರ ಫೋನ್ ಸಂಖ್ಯೆ ಹಂಚಿಕೆಯಾಗುತ್ತದೆ.',
    reg_farmer_tab: 'ರೈತ ನೋಂದಣಿ',
    reg_buyer_tab: 'ಖರೀದಿದಾರ ನೋಂದಣಿ',
    farm_village_label: 'ಗ್ರಾಮ / ತೋಟ / ಸಂಸ್ಥೆ',
    forgot_pwd: 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿದ್ದೀರಾ?',
    quick_unlock_btn: 'ಮೊಬೈಲ್ + ಪ್ಯಾಟರ್ನ್ / ಬಯೋಮೆಟ್ರಿಕ್',
    agent_callback_btn: 'ಏಜೆಂಟ್ ಕರೆ ಸಹಾಯ (Assisted Signup)',
    role_farmer: 'ರೈತ',
    role_buyer: 'ಖರೀದಿದಾರ',
    sign_in: 'ಲಾಗಿನ್',
    create_account: 'ಖಾತೆ ರಚಿಸಿ',
    email_label: 'ಇಮೇಲ್ ವಿಳಾಸ',
    password_label: 'ಪಾಸ್‌ವರ್ಡ್',
    full_name: 'ಪೂರ್ಣ ಹೆಸರು',
    account_role: 'ಖಾತೆಯ ವಿಧ',
    district_label: 'ಜಿಲ್ಲೆ (ಕರ್ನಾಟಕ)',
    taluk_label: 'ತಾಲೂಕು',
    phone_label: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ',
    phone_privacy_note: 'ರೈತರು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಮಾತ್ರ ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ ಕಾಣಿಸುತ್ತದೆ.',
    logout: 'ನಿರ್ಗಮಿಸಿ',

    // Simple Navigation
    nav_section_core: 'ಮುಖ್ಯ ಸೇವೆಗಳು',
    nav_section_ai: 'ಮಾರುಕಟ್ಟೆ ಮತ್ತು AI ಸಹಾಯ',
    nav_section_services: 'ಕೃಷಿ ಮತ್ತು ಸರ್ಕಾರಿ ಸೇವೆಗಳು',
    nav_section_comm: 'ಸಂವಹನ, ಖಾತೆ ಮತ್ತು ಸಹಾಯ',
    nav_dashboard: 'ಮುಖಪುಟ',
    nav_sell_crops: 'ನಿಮ್ಮ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಿ',
    nav_my_listings: 'ನನ್ನ ಲಭ್ಯವಿರುವ ಬೆಳೆಗಳು',
    nav_buyer_requests: 'ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು',
    nav_farmer_orders: 'ನನ್ನ ಆರ್ಡರ್‌ಗಳು',
    nav_disease_scanner: 'AI ಬೆಳೆ ವೈದ್ಯರು',
    nav_crop_wizard: 'ಬೆಳೆ ಸಲಹೆ (5 ಹಂತ)',
    nav_mandi_prices: 'ಲೈವ್ ಮಂಡಿ ದರಗಳು',
    nav_agri_shops: 'ಹತ್ತಿರದ ಕೃಷಿ ಅಂಗಡಿ / RSK',
    nav_land_records: 'ಭೂಮಿ ದಾಖಲೆಗಳು (RTC)',
    nav_schemes: 'ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು',
    nav_voice_assistant: 'AI ಧ್ವನಿ ಸಹಾಯಕ',
    nav_farm_mgmt: 'ಕೃಷಿ ನಿರ್ವಹಣೆ',
    nav_weather: 'ಹವಾಮಾನ ಮತ್ತು ಸಿಂಪರಣೆ ಸಲಹೆ',
    nav_ocr_scanner: 'ಲೇಬಲ್ / ರಶೀದಿ OCR',
    nav_quality_tools: 'ಗುಣಮಟ್ಟ ಮತ್ತು ಲಾಭ ಸಾಧನಗಳು',
    nav_buyer_demands: 'ಖರೀದಿದಾರರ ಬೇಡಿಕೆಗಳು (Reverse)',
    nav_community: 'ರೈತರ ಸಮುದಾಯ ಮತ್ತು ಸಹಾಯವಾಣಿ',
    nav_logistics: 'ಸಾಗಾಟ, ಗೋದಾಮು ಮತ್ತು QR ಪತ್ತೆ',
    nav_demo_wallet: 'ಪಾವತಿ ಮತ್ತು ಎಸ್ಕ್ರೋ ಲೆಡ್ಜರ್ (ಡೆಮೊ)',
    nav_marketplace: 'ಬೆಳೆಗಳನ್ನು ನೋಡಿ (31 ಜಿಲ್ಲೆ)',
    nav_buyer_map: 'ನಕ್ಷೆ ಮತ್ತು ಹತ್ತಿರದ ರೈತರು',
    nav_cart: 'ಖರೀದಿ ಬುಟ್ಟಿ (Cart)',
    nav_best_deals: 'ಉತ್ತಮ ದರ ಹುಡುಕಿ',
    nav_bulk_procurement: 'ದೊಡ್ಡ ಪ್ರಮಾಣದ ಖರೀದಿ',
    nav_orders: 'ನನ್ನ ಆರ್ಡರ್‌ಗಳು',
    nav_find_farmers: 'ರೈತರನ್ನು ಹುಡುಕಿ',
    nav_price_forecast: '7-ದಿನದ ದರ ಮುನ್ಸೂಚನೆ',
    nav_analytics: 'ದರ ಮತ್ತು ಮಾರಾಟ ವರದಿ',
    nav_wishlist: 'ಮೆಚ್ಚಿನ ಬೆಳೆಗಳು',
    nav_chat: 'ಸಂದೇಶಗಳು',
    nav_trust: 'ವಿಶ್ವಾಸ ಮತ್ತು ದೂರುಗಳು',
    nav_profile: 'ನನ್ನ ಖಾತೆ ಮತ್ತು ಆದ್ಯತೆಗಳು',
    nav_help: 'ಸಹಾಯ ಕೇಂದ್ರ (Help)',
    nav_legal: 'ನಿಯಮಗಳು ಮತ್ತು ಗೌಪ್ಯತೆ',

    // Common UI
    save: 'ಉಳಿಸಿ',
    cancel: 'ರದ್ದುಮಾಡಿ',
    submit: 'ಸಲ್ಲಿಸಿ',
    delete: 'ಅಳಿಸಿ',
    edit: 'ತಿದ್ದುಪಡಿ',
    accept: 'ಬೇಡಿಕೆ ಸ್ವೀಕರಿಸಿ',
    reject: 'ಬೇಡಿಕೆ ತಿರಸ್ಕರಿಸಿ',
    negotiate: 'ದರ ಮಾತುಕತೆ',
    chat_with_farmer: 'ರೈತರನ್ನು ಸಂಪರ್ಕಿಸಿ',
    buy_now: 'ಖರೀದಿಗೆ ವಿನಂತಿಸಿ',
    download_pdf: 'PDF ಡೌನ್‌ಲೋಡ್',
    quintal: 'ಕ್ವಿಂಟಾಲ್',
    kg: 'ಕೆ.ಜಿ',
    per_quintal: '/ ಕ್ವಿಂಟಾಲ್',
    status_pending: 'ಬಾಕಿ ಇದೆ',
    status_negotiating: 'ಮಾತುಕತೆ',
    status_accepted: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    status_rejected: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
    status_completed: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    trust_score: 'ವಿಶ್ವಾಸಾಂಕ',
    phone_masked: 'ರೈತರು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿದ ನಂತರ ಕಾಣಿಸುತ್ತದೆ',
    ai_disclaimer: 'ಸೂಚನೆ: ಇದು AI ಪ್ರಾಥಮಿಕ ಸಲಹೆ ಮಾತ್ರ — ಅಧಿಕೃತ ಕೃಷಿ ಪ್ರಯೋಗಾಲಯ ಅಥವಾ RSK ಅಧಿಕಾರಿಯ ದೃಢೀಕರಣಕ್ಕೆ ಪರ್ಯಾಯವಲ್ಲ.',
  },
  en: {
    brand_sub: 'Karnataka Farmer Service Platform',
    api_setup: 'API & Firebase',
    home_btn: 'Home',
    help_btn: 'Help',
    listen_page: 'Listen',
    terms_privacy: 'Terms & Privacy Policy',
    hero_tag: '31 KARNATAKA DISTRICTS • DIRECT TRADE • REAL DATA ONLY',
    hero_title: 'Simple, trustworthy, direct agricultural trade for everyone.',
    hero_desc: 'Sell your crops directly to buyers without middlemen. Check live Gemini AI verified APMC mandi prices, use the AI Crop Doctor, view Bhoomi land records, and get Kannada-English voice assistance.',
    pillar_1_title: 'Built for Farmers & Older Adults',
    pillar_1_desc: 'Large readable text (A+/A++), high contrast mode, Kannada priority, and voice read-aloud.',
    pillar_2_title: 'Real Data Only — Zero Fake Prices',
    pillar_2_desc: 'Live APMC market intelligence powered by backend Gemini Google Search grounding and real user listings.',
    pillar_3_title: 'Protected Direct Contact',
    pillar_3_desc: 'Phone numbers stay masked until the farmer accepts an order.',
    reg_farmer_tab: 'Farmer Sign Up',
    reg_buyer_tab: 'Buyer Sign Up',
    farm_village_label: 'Village / Farm / Company',
    forgot_pwd: 'Forgot Password?',
    quick_unlock_btn: 'Mobile + Pattern / Biometric',
    agent_callback_btn: 'Request Agent Callback Signup',
    role_farmer: 'Farmer',
    role_buyer: 'Buyer',
    sign_in: 'Sign In',
    create_account: 'Create Account',
    email_label: 'Email Address',
    password_label: 'Password',
    full_name: 'Full Name',
    account_role: 'Account Type',
    district_label: 'District (Karnataka)',
    taluk_label: 'Taluk',
    phone_label: 'Mobile Number',
    phone_privacy_note: 'Your phone number stays masked and is only shared after a farmer accepts an order.',
    logout: 'Logout',

    // Simple Navigation
    nav_section_core: 'Main Services',
    nav_section_ai: 'Market & AI Help',
    nav_section_services: 'Farm & Govt Services',
    nav_section_comm: 'Messages, Account & Help',
    nav_dashboard: 'Home',
    nav_sell_crops: 'Sell Your Crops',
    nav_my_listings: 'My Available Crops',
    nav_buyer_requests: 'Buyer Requests',
    nav_farmer_orders: 'My Orders',
    nav_disease_scanner: 'AI Crop Doctor',
    nav_crop_wizard: 'Crop Recommendations',
    nav_mandi_prices: 'Live Mandi Prices',
    nav_agri_shops: 'Nearby Agricultural Shops',
    nav_land_records: 'Land Records (Bhoomi)',
    nav_schemes: 'Government Schemes',
    nav_voice_assistant: 'AI Assistant',
    nav_farm_mgmt: 'Farm Management',
    nav_weather: 'Weather & Spray Advisory',
    nav_ocr_scanner: 'Label & Receipt OCR',
    nav_quality_tools: 'Quality Grader & Estimators',
    nav_buyer_demands: 'Buyer Demands (Reverse)',
    nav_community: 'Community Forum & Helpline',
    nav_logistics: 'Transport, Storage & QR',
    nav_demo_wallet: 'Escrow & Wallet Ledger (Demo)',
    nav_marketplace: 'Explore Crops (31 Districts)',
    nav_buyer_map: 'Interactive Farm Map',
    nav_cart: 'Buyer Cart',
    nav_best_deals: 'Find Best Deals',
    nav_bulk_procurement: 'Buy in Bulk',
    nav_orders: 'My Orders',
    nav_find_farmers: 'Find Farmers',
    nav_price_forecast: '7-Day Price Forecast',
    nav_analytics: 'Price and Sales Report',
    nav_wishlist: 'Favourite Products',
    nav_chat: 'Messages',
    nav_trust: 'Trust & Safety',
    nav_profile: 'My Profile & Settings',
    nav_help: 'Help & Support',
    nav_legal: 'Terms & Privacy',

    // Common UI
    save: 'Save',
    cancel: 'Cancel',
    submit: 'Submit',
    delete: 'Delete',
    edit: 'Edit',
    accept: 'Accept Request',
    reject: 'Reject Request',
    negotiate: 'Negotiate Price',
    chat_with_farmer: 'Contact Farmer',
    buy_now: 'Request Purchase',
    download_pdf: 'Download PDF',
    quintal: 'Quintal',
    kg: 'kg',
    per_quintal: '/ Quintal',
    status_pending: 'Pending',
    status_negotiating: 'Negotiating',
    status_accepted: 'Accepted',
    status_rejected: 'Rejected',
    status_completed: 'Completed',
    trust_score: 'Trust Score',
    phone_masked: 'Hidden until farmer accepts order',
    ai_disclaimer: 'Advisory Notice: AI output is preliminary guidance only — verify with a certified agricultural lab or local RSK officer.',
  },
};

export function getLang() {
  const saved = localStorage.getItem(LANG_STORAGE_KEY);
  return saved === 'en' ? 'en' : 'kn';
}

export function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'kn';
  localStorage.setItem(LANG_STORAGE_KEY, next);
  document.documentElement.lang = next;
  applyStaticTranslations();
  return next;
}

export function t(key, fallback = '') {
  const lang = getLang();
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.kn[key] ?? fallback ?? key;
}

export function b(enText, knText) {
  return getLang() === 'en' ? enText : (knText || enText);
}

export function applyStaticTranslations() {
  const lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, el.textContent);
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === lang);
  });
}
