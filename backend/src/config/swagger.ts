import swaggerJsdoc from 'swagger-jsdoc';

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'KrishiAI Central SaaS API',
      version: '1.0.0',
      description: 'Unified REST API for KrishiAI Farmer, Buyer, and Admin applications. Powered by Node.js, Express, PostgreSQL, Prisma, Socket.IO, and Gemini Copilot.',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths: {
      '/auth/register': { post: { summary: 'Register Farmer or Buyer account (never grants admin)', tags: ['Auth'] } },
      '/auth/login': { post: { summary: 'Authenticate and receive access + rotating refresh tokens', tags: ['Auth'] } },
      '/auth/refresh': { post: { summary: 'Rotate refresh token and issue new access token', tags: ['Auth'] } },
      '/auth/logout': { post: { summary: 'Revoke active session', tags: ['Auth'] } },
      '/farms': { get: { summary: 'List farmer farms', tags: ['Farms'] }, post: { summary: 'Create farm', tags: ['Farms'] } },
      '/crops': { get: { summary: 'List crops & activities', tags: ['Crops'] }, post: { summary: 'Add crop to farm', tags: ['Crops'] } },
      '/marketplace': { get: { summary: 'Search & filter active crop listings', tags: ['Marketplace'] } },
      '/products': { post: { summary: 'Farmer publishes new crop listing', tags: ['Marketplace'] } },
      '/purchase-requests': { post: { summary: 'Buyer submits purchase request', tags: ['Orders'] } },
      '/orders/{id}/accept': { post: { summary: 'Farmer atomically accepts request & deducts stock in PostgreSQL transaction', tags: ['Orders'] } },
      '/orders/{id}/stage': { patch: { summary: 'Advance fulfillment stage & emit Socket.IO update', tags: ['Orders'] } },
      '/expenses': { get: { summary: 'List farm expenses', tags: ['Finance'] }, post: { summary: 'Record farm expense', tags: ['Finance'] } },
      '/income': { get: { summary: 'List farm income & deterministic profit summary', tags: ['Finance'] }, post: { summary: 'Record farm income', tags: ['Finance'] } },
      '/market-prices': { get: { summary: 'Query stored/cached market prices from PostgreSQL', tags: ['Market Intelligence'] } },
      '/market-prices/gemini-search': { post: { summary: 'Fetch & verify live mandi prices via backend Gemini API with Google Search grounding', tags: ['Market Intelligence'] } },
      '/weather': { get: { summary: 'Fetch real district weather via Open-Meteo', tags: ['Weather'] } },
      '/ai/copilot': { post: { summary: 'Unified central Gemini Copilot endpoint with authorized user context', tags: ['AI Copilot'] } },
      '/documents/presign': { post: { summary: 'Authorize S3-compatible upload URL', tags: ['Documents'] } },
      '/admin/users': { get: { summary: 'Admin user management (admin role required)', tags: ['Admin'] } },
    },
  },
  apis: [],
});
