import { Router } from 'express';
import { bankAccountController } from './bankAccount.controller.js';
import { financialRecordController } from './financialRecord.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { bankAccountTransferSchema } from './bankAccountTransfer.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';
import { requireRecordPermission } from './financialRecord.permission.js';
import { maskTotals } from '../../middleware/mask.totals.js';

// Saldos são valores consolidados — somem para quem só pode ver valor individual
const BALANCE_FIELDS = [
  '*.initialBalance',
  '*.currentBalance',
  'initialBalance',
  'currentBalance',
  'finalBalance',
  'transactions.*.balanceAfter',
];

const router = Router();

router.use(authMiddleware, requireCompany);

// Contas Bancárias
router.get('/accounts', maskTotals(BALANCE_FIELDS), requireAnyPermission('bankAccounts.view', 'receivables.view', 'payables.view', 'sales.manage', 'financeSettings.view'), bankAccountController.list);
router.post('/accounts/transfer', requirePermission('bankAccounts.transfer'), validate(bankAccountTransferSchema), bankAccountController.transfer);
router.get('/accounts/:id', maskTotals(BALANCE_FIELDS), requireAnyPermission('bankAccounts.view', 'financeSettings.view'), bankAccountController.getById);
router.get('/accounts/:id/statement', maskTotals(BALANCE_FIELDS), requirePermission('bankAccounts.view'), bankAccountController.getStatement);
router.post('/accounts', requirePermission('bankAccounts.manage'), bankAccountController.create);
router.put('/accounts/:id', requirePermission('bankAccounts.manage'), bankAccountController.update);
router.delete('/accounts/:id', requirePermission('bankAccounts.manage'), bankAccountController.delete);

// Formas de Pagamento
import { paymentMethodController } from './paymentMethod.controller.js';
router.get('/payment-methods', requireAnyPermission('financeSettings.view', 'sales.manage', 'budgets.manage', 'receivables.view', 'payables.view'), paymentMethodController.list);
router.get('/payment-methods/:id', requirePermission('financeSettings.view'), paymentMethodController.getById);
router.post('/payment-methods', requirePermission('financeSettings.manage'), paymentMethodController.create);
router.put('/payment-methods/:id', requirePermission('financeSettings.manage'), paymentMethodController.update);
router.delete('/payment-methods/:id', requirePermission('financeSettings.manage'), paymentMethodController.delete);

// Categorias Financeiras
import { financialCategoryController } from './financialCategory.controller.js';
router.get('/categories', requireAnyPermission('financeSettings.view', 'receivables.view', 'payables.view', 'dre.view'), financialCategoryController.list);
router.get('/categories/tree', requireAnyPermission('financeSettings.view', 'receivables.view', 'payables.view', 'dre.view'), financialCategoryController.getTree);
router.get('/categories/:id', requireAnyPermission('financeSettings.view', 'receivables.view', 'payables.view', 'dre.view'), financialCategoryController.getById);
router.post('/categories', requirePermission('financeSettings.manage'), financialCategoryController.create);
router.put('/categories/:id', requirePermission('financeSettings.manage'), financialCategoryController.update);
router.delete('/categories/:id', requirePermission('financeSettings.manage'), financialCategoryController.delete);

// Títulos (Pagar/Receber)
router.get('/records', requireRecordPermission('view'), financialRecordController.list);
router.get('/records/:id', requireRecordPermission('view'), financialRecordController.getById);
router.post('/records', requireRecordPermission('manage'), financialRecordController.create);
router.put('/records/:id', requireRecordPermission('manage'), financialRecordController.update);
router.patch('/records/:id', requireRecordPermission('manage'), financialRecordController.update);
router.patch('/records/:id/pay', requireRecordPermission('pay'), financialRecordController.pay);
router.patch('/records/:id/reverse', requireRecordPermission('reverse'), financialRecordController.reverse);
router.patch('/records/:id/cancel', requireRecordPermission('reverse'), financialRecordController.cancel);
router.delete('/records/:id', requireRecordPermission('delete'), financialRecordController.delete);

// Recibos avulsos (só numeração + 2ª via; não geram lançamento)
import { standaloneReceiptController } from './standaloneReceipt.controller.js';
import { createStandaloneReceiptSchema } from './standaloneReceipt.schema.js';
router.get('/standalone-receipts', requirePermission('receipts.view'), standaloneReceiptController.list);
router.get('/standalone-receipts/:id', requirePermission('receipts.view'), standaloneReceiptController.getById);
router.post('/standalone-receipts', requirePermission('receipts.manage'), validate(createStandaloneReceiptSchema), standaloneReceiptController.create);

// Relatórios Financeiros
import reportRoutes from './report.routes.js';
router.use('/reports', reportRoutes);

export default router;
