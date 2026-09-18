import { Router } from 'express';
import { dashboardController } from './dashboard.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { cacheResponse } from '../../middleware/cache.middleware.js';
import { requirePermission } from '../../middleware/require.permission.js';
import { maskTotals } from '../../middleware/mask.totals.js';

// Valores consolidados do painel — removidos de quem só pode ver valor individual.
// As listas receivablesToday/payablesToday ficam: são títulos individuais.
const DASHBOARD_TOTALS = [
  'salesToday',
  'salesMonth',
  'pendingReceivables',
  'pendingPayables',
  'cashBalance',
];

const routes = Router();

routes.use(authMiddleware, requireCompany);
// Agregado mais acessado do sistema — cache curto (45s) evita as ~11 queries por acesso
routes.get('/summary', requirePermission('dashboard.view'), maskTotals(DASHBOARD_TOTALS), cacheResponse('dashboard', 45), dashboardController.getSummary);

export default routes;
