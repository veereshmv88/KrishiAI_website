const CONFIG_STORAGE_KEY = 'krishiai_config_v1';

export const DEFAULT_CONFIG = {
  backendApiUrl: 'http://localhost:4000/api/v1',
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  },
  geminiModel: 'gemini-flash-latest',
};

export function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_CONFIG),
      ...parsed,
      firebase: {
        ...DEFAULT_CONFIG.firebase,
        ...(parsed.firebase || {}),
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
