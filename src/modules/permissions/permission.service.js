import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { invalidateCompanyAccess } from '../../utils/companyAccessCache.js';
import { ACTION_LABELS, ALL_PERMISSIONS, PERMISSION_BLOCKS, normalizePermissions } from './permissions.catalog.js';
import { buildAccess, serializeAccess } from './access.js';
import { MISSING_TABLE_MESSAGE, isMissingAccessProfileTable } from './membership.js';

/**
 * A administração de permissões precisa da tabela UserAccessProfile — não dá
 * para degradar como no requireCompany. Troca o erro cru do Prisma por uma
 * mensagem que diz o que fazer (deploy feito antes de rodar a migration).
 */
async function withAccessProfileTable(operation) {
  try {
    return await operation();
  } catch (error) {
    if (isMissingAccessProfileTable(error)) throw new AppError(MISSING_TABLE_MESSAGE, 503);
    throw error;
  }
}

async function getMembership(companyId, userId) {
  const membership = await withAccessProfileTable(() =>
    prisma.userCompany.findUnique({
      where: { userId_companyId: { userId, companyId } },
      include: {
        accessProfile: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
  );

  if (!membership) throw new AppError('Usuário não pertence a esta empresa', 404);
  return membership;
}

export const permissionService = {
  getCatalog() {
    return {
      blocks: PERMISSION_BLOCKS,
      actionLabels: ACTION_LABELS,
      allPermissions: ALL_PERMISSIONS,
    };
  },

  /** Perfil de acesso de um membro, para a tela de configuração do admin */
  async getUserAccess(companyId, userId) {
    const membership = await getMembership(companyId, userId);
    const profile = membership.accessProfile || null;

    return {
      user: membership.user,
      role: membership.role,
      // Sem perfil gravado o usuário continua com acesso completo (legado).
      configured: Boolean(profile),
      permissions: profile ? profile.permissions : ALL_PERMISSIONS,
      canViewTotals: profile ? profile.canViewTotals : true,
      // ADMIN ignora o perfil — deixa explícito para a UI avisar o administrador.
      roleOverridesPermissions: membership.role === 'ADMIN',
      updatedAt: profile ? profile.updatedAt : null,
    };
  },

  /** Acesso efetivo do próprio usuário autenticado */
  async getMyAccess(req) {
    return {
      role: req.userRole,
      ...serializeAccess(req.access ?? buildAccess(req.userRole, null)),
    };
  },

  async setUserAccess(companyId, userId, { permissions, canViewTotals }) {
    const membership = await getMembership(companyId, userId);

    const normalized = normalizePermissions(permissions);
    const totals = canViewTotals !== false;

    await withAccessProfileTable(() =>
      prisma.userAccessProfile.upsert({
        where: { userId_companyId: { userId, companyId } },
        create: { userId, companyId, permissions: normalized, canViewTotals: totals },
        update: { permissions: normalized, canViewTotals: totals },
      }),
    );

    invalidateCompanyAccess(userId, companyId);

    return {
      user: membership.user,
      role: membership.role,
      configured: true,
      permissions: normalized,
      canViewTotals: totals,
      roleOverridesPermissions: membership.role === 'ADMIN',
    };
  },

  /** Remove o perfil: o usuário volta ao acesso completo */
  async resetUserAccess(companyId, userId) {
    await getMembership(companyId, userId);

    await withAccessProfileTable(() =>
      prisma.userAccessProfile.deleteMany({ where: { userId, companyId } }),
    );
    invalidateCompanyAccess(userId, companyId);

    return { configured: false, permissions: ALL_PERMISSIONS, canViewTotals: true };
  },

  /** Lista resumida para a tela de equipe: quem está restrito e quem não está */
  async listCompanyAccess(companyId) {
    const memberships = await withAccessProfileTable(() =>
      prisma.userCompany.findMany({
        where: { companyId },
        include: {
          accessProfile: true,
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    );

    return memberships.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      configured: Boolean(m.accessProfile),
      permissionCount: m.accessProfile ? m.accessProfile.permissions.length : ALL_PERMISSIONS.length,
      canViewTotals: m.accessProfile ? m.accessProfile.canViewTotals : true,
    }));
  },
};
