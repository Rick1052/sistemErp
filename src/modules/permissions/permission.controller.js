import { asyncHandler } from '../../utils/asyncHandler.js';
import { permissionService } from './permission.service.js';

export const permissionController = {
  getCatalog: asyncHandler(async (_req, res) => {
    res.json(permissionService.getCatalog());
  }),

  /** Acesso efetivo do usuário logado — consumido pelo frontend no boot */
  getMine: asyncHandler(async (req, res) => {
    res.json(await permissionService.getMyAccess(req));
  }),

  listCompanyAccess: asyncHandler(async (req, res) => {
    res.json(await permissionService.listCompanyAccess(req.companyId));
  }),

  getUserAccess: asyncHandler(async (req, res) => {
    res.json(await permissionService.getUserAccess(req.companyId, req.params.userId));
  }),

  setUserAccess: asyncHandler(async (req, res) => {
    const result = await permissionService.setUserAccess(req.companyId, req.params.userId, {
      permissions: req.body?.permissions,
      canViewTotals: req.body?.canViewTotals,
    });
    res.json(result);
  }),

  resetUserAccess: asyncHandler(async (req, res) => {
    res.json(await permissionService.resetUserAccess(req.companyId, req.params.userId));
  }),
};
