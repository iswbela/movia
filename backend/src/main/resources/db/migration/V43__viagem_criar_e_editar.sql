-- Criar, editar e corrigir a viagem (demanda 018d).
--
-- versao: sobe a cada gravação pelo caminho das viagens; a edição e a correção mandam a versão que o
-- painel abriu e, se outra pessoa salvou antes, nada é gravado (RN-14).
-- criada_por: o nome de quem criou a viagem pela tela; nulo nas viagens da massa e nas importadas. Dá o
-- selo "Nova" nas primeiras 24 horas (RN-5) e, só no perfil local, diz ao seed quais viagens apagar na
-- virada do dia (RN-16).
ALTER TABLE movia.viagem
    ADD COLUMN versao     integer      NOT NULL DEFAULT 0,
    ADD COLUMN criada_por varchar(120);

-- Para desfazer:
-- ALTER TABLE movia.viagem DROP COLUMN criada_por, DROP COLUMN versao;
