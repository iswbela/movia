-- Limites da jornada dos motoristas (demanda 047c): as infrações do ponto são calculadas na leitura e não são
-- gravadas; aqui ficam só os limites da empresa, na mesma linha das regras da 047a (mesma versão e mesmo histórico,
-- seção "Jornada dos motoristas" das Configurações). Padrões [HIPÓTESE, Lei 13.103/2015]: 04:00 de direção contínua,
-- pausa de 0:30 que zera a conta, intervalo mínimo de 1:00 na jornada acima de 6:00 e 2:00 de extra no dia. O
-- descanso entre jornadas não fica aqui: é o mínimo da Fadiga (fadiga_limite), um número só.
ALTER TABLE movia.ponto_regra
    ADD COLUMN direcao_continua_min     integer NOT NULL DEFAULT 240 CHECK (direcao_continua_min BETWEEN 60 AND 720),
    ADD COLUMN pausa_direcao_min        integer NOT NULL DEFAULT 30 CHECK (pausa_direcao_min BETWEEN 5 AND 240),
    ADD COLUMN intervalo_minimo_min     integer NOT NULL DEFAULT 60 CHECK (intervalo_minimo_min BETWEEN 5 AND 240),
    ADD COLUMN jornada_com_intervalo_min integer NOT NULL DEFAULT 360 CHECK (jornada_com_intervalo_min BETWEEN 60 AND 720),
    ADD COLUMN extra_maxima_min         integer NOT NULL DEFAULT 120 CHECK (extra_maxima_min BETWEEN 0 AND 720);

-- Para desfazer:
--   ALTER TABLE movia.ponto_regra DROP COLUMN direcao_continua_min, DROP COLUMN pausa_direcao_min,
--       DROP COLUMN intervalo_minimo_min, DROP COLUMN jornada_com_intervalo_min, DROP COLUMN extra_maxima_min;
