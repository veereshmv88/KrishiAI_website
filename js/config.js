const CONFIG_STORAGE_KEY = 'krishiai_config_v1';

export function resolveDefaultBackendUrl() {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname || '';
    if (h.endsWith('.web.app') || h.endsWith('.firebaseapp.com')) {
      return '/api/v1';
    }
  }
  return 'http://localhost:4000/api/v1';
}

export const DEFAULT_CONFIG = {
  backendApiUrl: resolveDefaultBackendUrl(),
  firebase: {
    apiKey: 'AIzaSyAtjUTPW-ccg697QJ8ywSMBPDfHoiIef_E',
    authDomain: 'krishiai-web-2026.firebaseapp.com',
    projectId: 'krishiai-web-2026',
    storageBucket: 'krishiai-web-2026.firebasestorage.app',
    messagingSenderId: '1046218610310',
    appId: '1:1046218610310:web:82593007c9820ca7ae2307',
  },
  geminiModel: 'gemini-flash-latest',
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    const fbOverride = parsed.firebase && parsed.firebase.projectId && parsed.firebase.apiKey ? parsed.firebase : {};
    return {
      ...structuredClone(DEFAULT_CONFIG),
      ...parsed,
      firebase: {
        ...DEFAULT_CONFIG.firebase,
        ...fbOverride,
      },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(nextConfig) {
  const prev = loadConfig();
  const merged = {
    ...prev,
    ...nextConfig,
    firebase: {
      ...prev.firebase,
      ...(nextConfig.firebase || {}),
    },
  };
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
  return merged;
}

export function isFirebaseConfigured(cfg = loadConfig()) {
  const fb = cfg.firebase || {};
  return Boolean(fb.apiKey && fb.projectId && fb.authDomain && fb.appId);
}
