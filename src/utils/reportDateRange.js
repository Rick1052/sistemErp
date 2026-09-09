/**
 * Janela de dia usada por TODOS os relatórios.
 *
 * O dia do relatório é a jornada de trabalho, não o dia do calendário: começa
 * às 05h da manhã da data inicial e termina às 22h da data final. Sem isso, o
 * "de 01/09 a 01/09" pegava de 00h a 23h59 e misturava movimento de madrugada
 * com o do dia seguinte.
 *
 * As horas são de Brasília. O banco guarda em UTC, então a conversão é feita
 * aqui, num lugar só, para os relatórios não divergirem entre si.
 */

/** Início da jornada considerada pelos relatórios (hora de Brasília) */
export const REPORT_DAY_START_HOUR = 5;

/** Fim da jornada considerada pelos relatórios (hora de Brasília) */
export const REPORT_DAY_END_HOUR = 22;

/** Brasília é UTC-3 fixo desde o fim do horário de verão, em 2019 */
const BRT_OFFSET_HOURS = 3;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Dia do calendário de Brasília correspondente ao valor recebido.
 * "YYYY-MM-DD" (o que vem do <input type="date">) é lido literalmente: passar
 * por new Date() o interpretaria como meia-noite UTC, que em Brasília ainda é
 * o dia anterior.
 */
function calendarParts(value) {
  if (value === null || value === undefined || value === '') return null;

  if (typeof value === 'string' && DATE_ONLY.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return { y, m: m - 1, d };
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;

  const shifted = new Date(parsed.getTime() - BRT_OFFSET_HOURS * 3600000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth(), d: shifted.getUTCDate() };
}

/**
 * Instante UTC correspondente a `hour` em Brasília naquele dia.
 * 22h + 3 = 25h, que Date.UTC normaliza para 01h do dia seguinte — que é
 * justamente onde a jornada termina.
 */
function atBrtHour(parts, hour) {
  return new Date(Date.UTC(parts.y, parts.m, parts.d, hour + BRT_OFFSET_HOURS, 0, 0, 0));
}

/** 05h de Brasília da data informada (ou de hoje, se vier vazia) */
export function startOfReportDay(value, fallback = new Date()) {
  const parts = calendarParts(value) || calendarParts(fallback);
  return atBrtHour(parts, REPORT_DAY_START_HOUR);
}

/** 22h de Brasília da data informada (ou de hoje, se vier vazia) */
export function endOfReportDay(value, fallback = new Date()) {
  const parts = calendarParts(value) || calendarParts(fallback);
  return atBrtHour(parts, REPORT_DAY_END_HOUR);
}

/**
 * Período do relatório a partir dos filtros da tela.
 *
 * O caminho normal é startDate/endDate. `month`/`year` continuam aceitos para
 * quem chamar a API direto, mas as telas passaram a filtrar só por data.
 * Sem nenhum filtro, assume do primeiro dia do mês corrente até hoje.
 */
export function resolveReportDateRange({ startDate, endDate, month, year } = {}) {
  const now = new Date();
  const y = year ? Number(year) : now.getFullYear();

  if (month && year) {
    const m = Number(month) - 1;
    return {
      start: atBrtHour({ y, m, d: 1 }, REPORT_DAY_START_HOUR),
      // dia 0 do mês seguinte = último dia deste mês
      end: endOfReportDay(new Date(Date.UTC(y, m + 1, 0, 12))),
    };
  }

  if (year && !month) {
    return {
      start: atBrtHour({ y, m: 0, d: 1 }, REPORT_DAY_START_HOUR),
      end: atBrtHour({ y, m: 11, d: 31 }, REPORT_DAY_END_HOUR),
    };
  }

  const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    start: startOfReportDay(startDate, defaultStart),
    end: endOfReportDay(endDate, now),
  };
}
