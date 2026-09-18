import { AppError } from '../../../utils/AppError.js';
import logger from '../../../utils/logger.js';

/**
 * Clients HTTP das plataformas de venda.
 *
 * Cada uma expõe os pedidos de um jeito diferente:
 *  - Shopify e Yampi permitem listar por período, então são lidas por polling;
 *  - a Appmax só tem consulta por id (GET /v1/orders/{id}), então os pedidos dela
 *    só chegam por webhook — não existe varredura possível.
 */

const SHOPIFY_DEFAULT_API_VERSION = '2024-10';

export const APPMAX_BASE_URLS = {
  sandbox: 'https://api.sandboxappmax.com.br',
  production: 'https://api.appmax.com.br',
};

async function request(label, url, { method = 'GET', headers = {}, body } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    logger.error({ msg: `[${label}] Falha de rede`, url, error: error.message });
    throw new AppError(`Não foi possível conectar à ${label}. Tente novamente.`, 502);
  }

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      logger.warn({ msg: `[${label}] Resposta não-JSON`, url, status: response.status });
    }
  }

  if (!response.ok) {
    logger.warn({ msg: `[${label}] Resposta de erro`, url, status: response.status, data });
    if (response.status === 401 || response.status === 403) {
      throw new AppError(`Credenciais recusadas pela ${label}. Revise a configuração do app.`, 401);
    }
    if (response.status === 429) {
      throw new AppError(`A ${label} limitou as requisições. Tente de novo em alguns minutos.`, 429);
    }
    throw new AppError(`A ${label} respondeu com erro ${response.status}.`, 502);
  }

  return { status: response.status, data, headers: response.headers };
}

/** Extrai o cursor `page_info` do header Link da Shopify (paginação por cursor) */
export function parseShopifyNextPageInfo(linkHeader) {
  if (!linkHeader) return null;
  const next = linkHeader.split(',').find((part) => part.includes('rel="next"'));
  if (!next) return null;
  const match = next.match(/[?&]page_info=([^&>]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export const shopifyClient = {
  /**
   * Lista pedidos atualizados a partir de uma data.
   * `financialStatus` 'any' deixa a Shopify devolver todas as situações.
   */
  async listOrders({ shopDomain, adminAccessToken, apiVersion }, { updatedAtMin, financialStatus = 'paid', limit = 100, pageInfo } = {}) {
    const version = apiVersion || SHOPIFY_DEFAULT_API_VERSION;
    const params = new URLSearchParams({ limit: String(limit), status: 'any' });

    // A Shopify recusa filtros junto de page_info: o cursor já carrega a busca original
    if (pageInfo) {
      params.set('page_info', pageInfo);
    } else {
      if (updatedAtMin) params.set('updated_at_min', new Date(updatedAtMin).toISOString());
      if (financialStatus && financialStatus !== 'any') params.set('financial_status', financialStatus);
    }

    const url = `https://${shopDomain}/admin/api/${version}/orders.json?${params.toString()}`;
    const { data, headers } = await request('Shopify', url, {
      headers: { 'X-Shopify-Access-Token': adminAccessToken },
    });

    return {
      orders: data.orders || [],
      nextPageInfo: parseShopifyNextPageInfo(headers.get('link')),
    };
  },
};

export const yampiClient = {
  /**
   * Lista pedidos da loja. O filtro `date` aceita created_at/updated_at no
   * formato "campo:início|fim"; os relacionamentos vêm por `include`.
   */
  async listOrders({ alias, userToken, userSecretKey }, { updatedAtMin, page = 1, limit = 100 } = {}) {
    const params = new URLSearchParams({
      include: 'customer,transactions,status',
      limit: String(Math.min(limit, 100)),
      page: String(page),
    });

    if (updatedAtMin) {
      const from = new Date(updatedAtMin).toISOString().slice(0, 10);
      const to = new Date().toISOString().slice(0, 10);
      params.set('date', `updated_at:${from}|${to}`);
    }

    const url = `https://api.dooki.com.br/v2/${encodeURIComponent(alias)}/orders?${params.toString()}`;
    const { data } = await request('Yampi', url, {
      headers: { 'User-Token': userToken, 'User-Secret-Key': userSecretKey },
    });

    const meta = data.meta?.pagination || {};
    return {
      orders: data.data || [],
      hasNextPage: Boolean(meta.current_page && meta.total_pages && meta.current_page < meta.total_pages),
      nextPage: (meta.current_page || page) + 1,
    };
  },
};

export const appmaxClient = {
  /**
   * Consulta um pedido pelo id. É o único caminho de leitura da Appmax —
   * não há endpoint de listagem, por isso a integração depende do webhook.
   */
  async getOrder({ accessToken }, { environment = 'sandbox', orderId }) {
    const baseUrl = APPMAX_BASE_URLS[environment] || APPMAX_BASE_URLS.sandbox;
    const url = `${baseUrl}/v1/orders/${encodeURIComponent(orderId)}`;
    const { data } = await request('Appmax', url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return data;
  },
};
