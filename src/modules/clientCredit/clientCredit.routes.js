import { Router } from 'express';
import { clientCreditController } from './clientCredit.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { useCreditSchema, adjustCreditSchema } from './clientCredit.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const router = Router();

router.use(authMiddleware, requireCompany);

// Histórico (Regra 6) — aceita ?clientId=&saleId=&type=&startDate=&endDate=&page=&limit=
router.get('/', requireAnyPermission('clientCredits.view', 'receivables.view', 'clients.view'), clientCreditController.history);

// Saldo do cliente (Regra 2)
router.get('/balance/:clientId', requireAnyPermission('clientCredits.view', 'receivables.view', 'sales.manage'), clientCreditController.balance);

// Utilização avulsa e ajuste manual
router.post('/use', requirePermission('clientCredits.manage'), validate(useCreditSchema), clientCreditController.use);
router.post('/adjust', requirePermission('clientCredits.manage'), validate(adjustCreditSchema), clientCreditController.adjust);

export default router;
