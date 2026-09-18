import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { encryptSecret, decryptSecret } from '../../utils/crypto.js';
import logger from '../../utils/logger.js';
import { APP_CATALOG, APP_CATEGORIES, findApp, defaultSettings, configFields } from './apps.catalog.js';
import { generateWebhookToken } from './sync/sync.service.js';

/** Dados do catálogo enviados ao frontend (sem nada dependente da empresa) */
function serializeCatalogEntry(app) {
  return {
    key: app.key,
    name: app.name,
    category: app.category,
    available: app.available,
    initials: app.initials,
    brandColor: app.brandColor,
    tagline: app.tagline,
    description: app.description,
    highlights: app.highlights || [],
    docsUrl: app.docsUrl || null,
    setupHint: app.setupHint || null,
    requiresWebhook: Boolean(app.requiresWebhook),
    credentialFields: (app.credentialFields || []).map((f) => ({ ...f, default: undefined })),
    settingFields: app.settingFields || [],
    costFields: app.costFields || [],
  };
}

function decryptCredentials(installation) {
  if (!installation?.credentialsEnc) return {};
  try {
    return JSON.parse(decryptSecret(installation.credentialsEnc)) || {};
  } catch (error) {
    logger.error({
      msg: 'Falha ao descriptografar credenciais do aplicativo',
      appKey: installation.appKey,
      companyId: installation.companyId,
      error: error.message,
    });
    return {};
  }
}

/**
 * Estado da instalação para o frontend. Credenciais 'secret' nunca saem daqui —
 * só a lista de quais já estão preenchidas, para a UI mostrar "configurado".
 */
function serializeInstallation(app, installation) {
  if (!installation) return null;

  const credentials = decryptCredentials(installation);
  const secretKeys = new Set(
    (app.credentialFields || []).filter((f) => f.type === 'secret').map((f) => f.key)
  );

  const visibleCredentials = {};
  const configuredSecrets = [];
  for (const [key, value] of Object.entries(credentials)) {
    if (secretKeys.has(key)) {
      if (value) configuredSecrets.push(key);
    } else {
      visibleCredentials[key] = value;
    }
  }

  return {
    appKey: installation.appKey,
    status: installation.status,
    enabled: installation.enabled,
    credentials: visibleCredentials,
    configuredSecrets,
    settings: { ...defaultSettings(app), ...(installation.settings || {}) },
    // O token compõe a URL de callback que o usuário cadastra na plataforma
    webhookToken: app.requiresWebhook ? installation.webhookToken : null,
    lastSyncAt: installation.lastSyncAt,
    lastErrorMessage: installation.lastErrorMessage,
    installedAt: installation.installedAt,
    updatedAt: installation.updatedAt,
  };
}

/**
 * Valida e normaliza um conjunto de valores contra os campos declarados no catálogo.
 *
 * `partial` (usado no update) deixa passar campos ausentes sem reclamar de obrigatório:
 * o valor anterior é preservado pelo chamador. Campos não declarados são descartados,
 * para o payload do cliente nunca virar armazenamento livre.
 */
function validateAgainstFields(fields, values, { partial = false, existing = {} } = {}) {
  const result = {};

  for (const field of fields) {
    const provided = Object.prototype.hasOwnProperty.call(values, field.key);
    let value = provided ? values[field.key] : undefined;

    if (field.type === 'secret') {
      // Segredo em branco no update significa "manter o que já está gravado"
      if (!provided || value === '' || value === null) {
        if (existing[field.key]) result[field.key] = existing[field.key];
        else if (field.required && !partial) {
          throw new AppError(`Informe ${field.label}`, 400);
        }
        continue;
      }
      if (typeof value !== 'string' || !value.trim()) {
        throw new AppError(`${field.label} inválido`, 400);
      }
      result[field.key] = value.trim();
      continue;
    }

    if (!provided) {
      if (Object.prototype.hasOwnProperty.call(existing, field.key)) {
        result[field.key] = existing[field.key];
      } else if (field.default !== undefined) {
        result[field.key] = field.default;
      } else if (field.required && !partial) {
        throw new AppError(`Informe ${field.label}`, 400);
      }
      continue;
    }

    switch (field.type) {
      case 'boolean':
        result[field.key] = Boolean(value);
        break;

      case 'number': {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) throw new AppError(`${field.label} deve ser um número`, 400);
        result[field.key] = parsed;
        break;
      }

      case 'select': {
        const allowed = (field.options || []).map((o) => o.value);
        if (!allowed.includes(value)) throw new AppError(`${field.label} inválido`, 400);
        result[field.key] = value;
        break;
      }

      case 'text':
      default: {
        value = value === null || value === undefined ? '' : String(value).trim();
        if (!value) {
          if (field.required && !partial) throw new AppError(`Informe ${field.label}`, 400);
          if (!field.required) result[field.key] = '';
          break;
        }
        result[field.key] = value;
        break;
      }
    }
  }

  return result;
}

function assertInstallable(app) {
  if (!app.available) {
    throw new AppError(`A integração com ${app.name} ainda não está disponível`, 409);
  }
}

async function getInstallation(companyId, appKey) {
  return prisma.appInstallation.findUnique({
    where: { companyId_appKey: { companyId, appKey } },
  });
}

export const appsService = {
  /** Catálogo completo com o estado de instalação de cada app na empresa */
  async list(companyId) {
    const installations = await prisma.appInstallation.findMany({ where: { companyId } });
    const byKey = new Map(installations.map((i) => [i.appKey, i]));

    return {
      categories: APP_CATEGORIES,
      apps: APP_CATALOG.map((app) => ({
        ...serializeCatalogEntry(app),
        installation: serializeInstallation(app, byKey.get(app.key) || null),
      })),
    };
  },

  async get(companyId, appKey) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);

    const installation = await getInstallation(companyId, appKey);
    return {
      ...serializeCatalogEntry(app),
      installation: serializeInstallation(app, installation),
    };
  },

  async install(companyId, appKey, payload) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);
    assertInstallable(app);

    const existing = await getInstallation(companyId, appKey);
    if (existing) throw new AppError(`${app.name} já está instalado`, 409);

    const credentials = validateAgainstFields(app.credentialFields || [], payload.credentials || {});
    const settings = validateAgainstFields(configFields(app), payload.settings || {});

    const installation = await prisma.appInstallation.create({
      data: {
        companyId,
        appKey,
        status: 'CONNECTED',
        enabled: payload.enabled === undefined ? true : Boolean(payload.enabled),
        credentialsEnc: encryptSecret(JSON.stringify(credentials)),
        settings,
        webhookToken: app.requiresWebhook ? generateWebhookToken() : null,
      },
    });

    logger.info({ msg: 'Aplicativo instalado', appKey, companyId });
    return { ...serializeCatalogEntry(app), installation: serializeInstallation(app, installation) };
  },

  async update(companyId, appKey, payload) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);

    const existing = await getInstallation(companyId, appKey);
    if (!existing) throw new AppError(`${app.name} não está instalado`, 404);

    const currentCredentials = decryptCredentials(existing);
    const credentials = validateAgainstFields(app.credentialFields || [], payload.credentials || {}, {
      existing: currentCredentials,
    });
    const settings = validateAgainstFields(configFields(app), payload.settings || {}, {
      existing: existing.settings || {},
    });

    const installation = await prisma.appInstallation.update({
      where: { companyId_appKey: { companyId, appKey } },
      data: {
        credentialsEnc: encryptSecret(JSON.stringify(credentials)),
        settings,
        enabled: payload.enabled === undefined ? existing.enabled : Boolean(payload.enabled),
        // Instalação anterior à exigência de webhook ainda não tem token
        webhookToken:
          app.requiresWebhook && !existing.webhookToken ? generateWebhookToken() : existing.webhookToken,
        // Credenciais novas zeram o erro anterior — o próximo uso define o status real
        status: 'CONNECTED',
        lastErrorMessage: null,
      },
    });

    return { ...serializeCatalogEntry(app), installation: serializeInstallation(app, installation) };
  },

  async setEnabled(companyId, appKey, enabled) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);

    const existing = await getInstallation(companyId, appKey);
    if (!existing) throw new AppError(`${app.name} não está instalado`, 404);

    const installation = await prisma.appInstallation.update({
      where: { companyId_appKey: { companyId, appKey } },
      data: { enabled },
    });

    return { ...serializeCatalogEntry(app), installation: serializeInstallation(app, installation) };
  },

  async uninstall(companyId, appKey) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);

    const existing = await getInstallation(companyId, appKey);
    if (!existing) throw new AppError(`${app.name} não está instalado`, 404);

    await prisma.appInstallation.delete({
      where: { companyId_appKey: { companyId, appKey } },
    });

    logger.info({ msg: 'Aplicativo desinstalado', appKey, companyId });
    return { ...serializeCatalogEntry(app), installation: null };
  },
};
