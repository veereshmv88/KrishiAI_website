import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import { farmsRouter, soilRouter } from './modules/farms/farms.routes';
import { cropsRouter, harvestRouter } from './modules/crops/crops.routes';
import { marketplaceRouter, productsRouter } from './modules/marketplace/marketplace.routes';
import { purchaseRequestsRouter, ordersRouter } from './modules/orders/orders.routes';
import { conversationsRouter, notificationsRouter } from './modules/messaging/messaging.routes';
import { expensesRouter, incomeRouter } from './modules/finance/finance.routes';
import { marketPricesRouter } from './modules/market-prices/market.routes';
import { weatherRouter } from './modules/weather/weather.routes';
import { copilotRouter } from './modules/ai/copilot.routes';
import { documentsRouter } from './modules/documents/documents.routes';
import { adminRouter, supportRouter, reportsRouter } from './modules/admin/admin.routes';
import {
  demandsRouter,
  cartRouter,
  communityRouter,
  logisticsRouter,
  kycRouter,
  traceabilityRouter,
} from './modules/saas/saas.routes';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (
        env.corsOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.up.railway.app') ||
        origin.endsWith('.web.app') ||
        origin.endsWith('.firebaseapp.com') ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:')
      ) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    credentials: true,
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: '8mb' }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', limiter);

  const uploadBase = process.env.VERCEL ? '/tmp/krishiai-uploads' : path.resolve(__dirname, '../uploads');
  app.use('/uploads', express.static(uploadBase));
  try {
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  } catch {
    // Fallback if static swagger-ui assets are omitted in serverless bundle
  }
  app.get('/api/openapi.json', (_req, res) => res.json(swaggerSpec));

  app.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'krishiai-central-backend',
      version: 'v1',
      health: '/api/v1/health',
      openapi: '/api/openapi.json',
      geminiConfigured: Boolean(env.geminiApiKey),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'krishiai-central-backend',
      version: 'v1',
      geminiConfigured: Boolean(env.geminiApiKey),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/farms', farmsRouter);
  app.use('/api/v1/soil', soilRouter);
  app.use('/api/v1/crops', cropsRouter);
  app.use('/api/v1/harvest', harvestRouter);
  app.use('/api/v1/marketplace', marketplaceRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/purchase-requests', purchaseRequestsRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/conversations', conversationsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/expenses', expensesRouter);
  app.use('/api/v1/income', incomeRouter);
  app.use('/api/v1/market-prices', marketPricesRouter);
  app.use('/api/v1/weather', weatherRouter);
  app.use('/api/v1/ai/copilot', copilotRouter);
  app.use('/api/v1/documents', documentsRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/support', supportRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/demands', demandsRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/community', communityRouter);
  app.use('/api/v1/logistics', logisticsRouter);
  app.use('/api/v1/kyc', kycRouter);
  app.use('/api/v1/traceability', traceabilityRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use(errorHandler);
  return app;
}
