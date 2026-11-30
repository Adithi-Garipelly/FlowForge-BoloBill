import express from 'express';
import { getDatabase, initDatabase } from './config/database.ts';
import {
  getBusinessSettings,
  getDashboard,
  getReports,
  updateBusinessSettings,
} from './controllers/dashboardController.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import customerRoutes from './routes/customerRoutes.ts';
import estimateRoutes from './routes/estimateRoutes.ts';
import paymentRoutes from './routes/paymentRoutes.ts';
import productRoutes from './routes/productRoutes.ts';
import reminderRoutes from './routes/reminderRoutes.ts';
import voiceRoutes from './routes/voiceRoutes.ts';
import { isGeminiConfigured } from './services/geminiService.ts';
import { isWisprConfigured } from './services/wisprService.ts';

export function createApiApp(): express.Express {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req, res) => {
    try {
      const db = getDatabase();
      db.prepare('SELECT 1').get();
      res.json({
        status: 'ok',
        database: 'connected',
        wisprConfigured: isWisprConfigured(),
        geminiConfigured: isGeminiConfigured(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        status: 'error',
        database: 'disconnected',
        error: err instanceof Error ? err.message : 'Database check failed',
      });
    }
  });

  app.get('/api/settings', getBusinessSettings);
  app.put('/api/settings', updateBusinessSettings);
  app.get('/api/dashboard', getDashboard);
  app.get('/api/reports', getReports);

  app.use('/api/products', productRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/estimates', estimateRoutes);
  app.use('/api', paymentRoutes); // /api/dues, /api/payments
  app.use('/api/reminders', reminderRoutes);
  app.use('/api/voice', voiceRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use(errorHandler);
  return app;
}
