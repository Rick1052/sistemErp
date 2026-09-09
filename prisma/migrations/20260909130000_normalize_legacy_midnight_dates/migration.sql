-- Normaliza datas legadas gravadas em 00:00 UTC.
--
-- As colunas de data do sistema guardam DIA, não instante: parseDateInput ancora
-- tudo ao meio-dia UTC justamente para o dia não "voltar" no fuso de Brasília
-- (00:00Z = 21h do dia anterior em BRT). Linhas antigas, escritas antes dessa
-- regra, ficaram em 00:00Z e por isso já aparecem um dia antes na tela.
--
-- Reancorar em 12:00Z coloca essas linhas no dia que foi digitado e alinha
-- relatório e tela. Não altera o dia pretendido de nenhum registro: só corrige
-- os que estavam deslocados.

UPDATE "Sale"                   SET "date"          = "date"          + interval '12 hours' WHERE "date"::time          = '00:00:00';
UPDATE "Sale"                   SET "chequeDueDate" = "chequeDueDate" + interval '12 hours' WHERE "chequeDueDate"::time = '00:00:00';

UPDATE "FinancialRecord"        SET "date"          = "date"          + interval '12 hours' WHERE "date"::time          = '00:00:00';
UPDATE "FinancialRecord"        SET "dueDate"       = "dueDate"       + interval '12 hours' WHERE "dueDate"::time       = '00:00:00';
UPDATE "FinancialRecord"        SET "paymentDate"   = "paymentDate"   + interval '12 hours' WHERE "paymentDate"::time   = '00:00:00';
UPDATE "FinancialRecord"        SET "chequeDueDate" = "chequeDueDate" + interval '12 hours' WHERE "chequeDueDate"::time = '00:00:00';

UPDATE "FinancialRecordPayment" SET "paymentDate"   = "paymentDate"   + interval '12 hours' WHERE "paymentDate"::time   = '00:00:00';

UPDATE "BankTransaction"        SET "date"          = "date"          + interval '12 hours' WHERE "date"::time          = '00:00:00';
