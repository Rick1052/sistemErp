import { Router } from 'express';
import { reportController } from './report.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { cacheResponse } from '../../middleware/cache.middleware.js';
import { requirePermission } from '../../middleware/require.permission.js';
import { maskTotals, requireTotalsAccess } from '../../middleware/mask.totals.js';

const router = Router();

// Todos os relatórios requerem autenticação e contexto de empresa
router.use(authMiddleware, requireCompany);

// Consolidações do relatório somem para quem só pode ver valor individual.
// Precisa vir ANTES do cacheResponse: o cache é por empresa, não por usuário,
// então a versão mascarada nunca pode ser gravada nele.
router.use(maskTotals(['summary', 'totals', 'charts']));

// Relatórios são pesados e read-only — cache de 120s por empresa+filtros
router.use(cacheResponse('reports', 120));

router.get('/sales', requirePermission('reports.sales.view'), reportController.getSalesReport);
router.get('/commercial-sales', requirePermission('reports.commercial.view'), reportController.getCommercialSalesReport);
router.get('/product-sales', requirePermission('reports.products.view'), reportController.getProductSalesReport);
router.get('/financial', requirePermission('reports.financial.view'), reportController.getFinancialReport);
router.get('/bank-statement', requirePermission('reports.bankStatement.view'), reportController.getBankStatement);
router.get('/dre', requirePermission('reports.dre.view'), requireTotalsAccess(), reportController.getDREReport);
router.get('/cheques', requirePermission('reports.cheques.view'), reportController.getChequesReport);

export default router;
