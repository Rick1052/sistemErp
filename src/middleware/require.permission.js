import { accessHas } from '../modules/permissions/access.js';

/**
 * Exige uma permissão específica. Deve rodar depois do requireCompany, que é
 * quem popula `req.access`.
 *
 *   router.get('/', requirePermission('clients.view'), controller.list)
 */
export function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (accessHas(req.access, permissionKey)) return next();

    return res.status(403).json({
      message: 'Você não tem permissão para esta ação',
      requiredPermission: permissionKey,
    });
  };
}

/** Passa se o usuário tiver QUALQUER uma das permissões informadas */
export function requireAnyPermission(...permissionKeys) {
  return (req, res, next) => {
    if (permissionKeys.some((key) => accessHas(req.access, key))) return next();

    return res.status(403).json({
      message: 'Você não tem permissão para esta ação',
      requiredPermission: permissionKeys,
    });
  };
}
