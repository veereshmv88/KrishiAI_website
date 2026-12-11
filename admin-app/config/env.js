export const ENV = {
  API_BASE_URL: window.__KRISHIAI_API_URL__ || localStorage.getItem('krishiai_admin_api_url') || 'http://localhost:4000/api/v1',
  APP_SOURCE: 'admin-app',
};
