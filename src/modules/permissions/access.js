import { ALL_PERMISSIONS } from './permissions.catalog.js';

/**
 * Resolve o acesso efetivo de um usuário dentro de uma empresa.
 *
 * Regras (deliberadamente conservadoras para não quebrar quem já usa o sistema):
 * - ADMIN sempre tem acesso completo. Para restringir alguém, rebaixe para USER.
 * - USER sem perfil de acesso gravado também tem acesso completo — a restrição
 *   só passa a valer quando o administrador salva o perfil daquele usuário.
 */
export function buildAccess(role, profile) {
  if (role === 'ADMIN') {
    return { unrestricted: true, reason: 'ADMIN', permissions: null, canViewTotals: true };
  }

  if (!profile) {
    return { unrestricted: true, reason: 'NO_PROFILE', permissions: null, canViewTotals: true };
  }

  return {
    unrestricted: false,
    reason: 'PROFILE',
    permissions: new Set(profile.permissions || []),
    canViewTotals: profile.canViewTotals !== false,
  };
}

/** `true` quando o acesso resolvido contém a chave informada */
export function accessHas(access, permissionKey) {
  // Rotas fora do contexto de empresa não passam pelo requireCompany e portanto
  // não têm `access` — nesses casos nada muda em relação ao comportamento atual.
  if (!access) return true;
  if (access.unrestricted) return true;
  return access.permissions.has(permissionKey);
}

/** `true` quando o usuário pode ver valores consolidados (somatórios, saldos, KPIs) */
export function accessCanViewTotals(access) {
  if (!access) return true;
  if (access.unrestricted) return true;
  return access.canViewTotals;
}

/** Formato enviado ao frontend (GET /api/permissions/me) */
export function serializeAccess(access) {
  return {
    unrestricted: access.unrestricted,
    permissions: access.unrestricted ? ALL_PERMISSIONS : [...access.permissions],
    canViewTotals: accessCanViewTotals(access),
  };
}
