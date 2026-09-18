import prisma from '../../database/prisma.js';
import logger from '../../utils/logger.js';

/**
 * Se o banco ainda não tem a tabela UserAccessProfile (deploy feito antes de
 * rodar a migration), seguimos sem o include em vez de derrubar a API. Todos os
 * usuários ficam com acesso completo, como antes das permissões.
 */
let accessProfileTableMissing = false;

/**
 * Vínculo usuário↔empresa junto com o perfil de acesso, em um único round-trip.
 * A latência até o banco é alta o suficiente para que uma query extra por
 * requisição pese.
 */
export async function findMembershipWithAccess(userId, companyId) {
  const where = { userId_companyId: { userId, companyId } };

  if (accessProfileTableMissing) {
    return prisma.userCompany.findUnique({ where });
  }

  try {
    return await prisma.userCompany.findUnique({ where, include: { accessProfile: true } });
  } catch (error) {
    if (error?.code !== 'P2021') throw error;

    accessProfileTableMissing = true;
    logger.warn({
      msg: 'Tabela UserAccessProfile ausente — permissões desativadas até rodar a migration',
    });
    return prisma.userCompany.findUnique({ where });
  }
}

/** P2021 do Prisma: a tabela não existe no banco */
export function isMissingAccessProfileTable(error) {
  return error?.code === 'P2021';
}

export const MISSING_TABLE_MESSAGE =
  'A tabela de permissões ainda não existe neste banco. Rode a migration (npm run migrate:local, ou o SQL de 20260917120000_add_user_access_profile em produção) e recarregue a página.';
