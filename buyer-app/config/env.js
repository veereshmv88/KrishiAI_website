export const ENV = {
  API_BASE_URL: window.__KRISHIAI_API_URL__ || localStorage.getItem('krishiai_buyer_api_url') || 'http://localhost:4000/api/v1',
  SOCKET_URL: window.__KRISHIAI_SOCKET_URL__ || localStorage.getItem('krishiai_buyer_socket_url') || 'http://localhost:4000',
  APP_SOURCE: 'buyer-app',
};
