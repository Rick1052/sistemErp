import logger from '../utils/logger.js';
import { getCachedCompanyAccess, setCachedCompanyAccess } from '../utils/companyAccessCache.js';
import { buildAccess } from '../modules/permissions/access.js';
import { findMembershipWithAccess } from '../modules/permissions/membership.js';

export async function requireCompany(req, res, next) {
  if (!req.companyId) {
    return res.status(403).json({
      message: 'Empresa não selecionada',
    });
  }

  try {
    const cached = getCachedCompanyAccess(req.user.id, req.companyId);
    if (cached) {
      req.userRole = cached.role;
      req.access = buildAccess(cached.role, cached.profile);
      return next();
    }

    const relation = await findMembershipWithAccess(req.user.id, req.companyId);

    if (!relation) {
      logger.warn(`Acesso negado: Usuário ${req.user.id} tentou acessar empresa ${req.companyId} sem permissão`);
      return res.status(403).json({
        message: 'Usuário não pertence a esta empresa ou empresa inválida',
      });
    }

    const profile = relation.accessProfile || null;
    setCachedCompanyAccess(req.user.id, req.companyId, { role: relation.role, profile });
    req.userRole = relation.role;
    req.access = buildAccess(relation.role, profile);
    next();
  } catch (error) {
    logger.error({
      msg: 'Erro ao validar empresa no Middleware',
      error: error.message,
      code: error.code,
      userId: req.user?.id,
      companyId: req.companyId,
    });

    return res.status(500).json({
      message: 'Erro interno ao validar dados da empresa',
      error: process.env.NODE_ENV === 'production' ? undefined : error.message,
    });
  }
}
