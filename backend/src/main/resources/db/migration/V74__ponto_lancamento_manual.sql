-- Lançar o ponto de um dia à mão (demanda 052, RN-4 e RN-9): cada horário vira uma inclusão da 047b, marcada como
-- lançamento manual para o histórico separar do ajuste feito na gaveta do dia. Os ajustes de antes ficam como estão.
ALTER TABLE movia.ponto_ajuste ADD COLUMN lancamento_manual boolean NOT NULL DEFAULT false;

-- Para desfazer: ALTER TABLE movia.ponto_ajuste DROP COLUMN lancamento_manual;
