-- Fadiga dos motoristas (demanda 045): eventos da câmera da cabine e da telemetria do ônibus, com os vídeos, as
-- chaves de integração do fornecedor e o mínimo de descanso. O descanso curto é calculado na leitura e não é
-- gravado.

-- Um evento recebido do fornecedor (ou da massa). A série é a telemetria do trecho em volta do evento:
-- [{"t": segundos desde inicio_do_trecho, "v": km/h, "lat": ..., "lon": ...}]. Motorista e viagem vêm da viagem
-- do ônibus no horário (RN-2) e podem faltar.
CREATE TABLE movia.fadiga_evento (
    id                    uuid          PRIMARY KEY,
    empresa_id            uuid          NOT NULL REFERENCES movia.empresa (id),
    referencia            varchar(100)  NOT NULL CHECK (btrim(referencia) <> ''),
    tipo                  varchar(10)   NOT NULL CHECK (tipo IN ('cochilo', 'celular', 'bocejo', 'freada')),
    gravidade             varchar(5)    NOT NULL CHECK (gravidade IN ('grave', 'media', 'leve')),
    ocorrido_em           timestamptz   NOT NULL,
    veiculo_id            uuid          NOT NULL REFERENCES movia.veiculo (id),
    motorista_id          uuid          REFERENCES movia.motorista (id),
    viagem_id             uuid          REFERENCES movia.viagem (id),
    local                 varchar(200),
    latitude              numeric(9,6)  CHECK (latitude BETWEEN -90 AND 90),
    longitude             numeric(9,6)  CHECK (longitude BETWEEN -180 AND 180),
    velocidade_kmh        smallint      CHECK (velocidade_kmh BETWEEN 0 AND 200),
    duracao_ms            integer       CHECK (duracao_ms BETWEEN 0 AND 600000),
    velocidade_final_kmh  smallint      CHECK (velocidade_final_kmh BETWEEN 0 AND 200),
    desaceleracao_g       numeric(3,2)  CHECK (desaceleracao_g BETWEEN 0 AND 3),
    inicio_do_trecho      timestamptz,
    serie                 jsonb         NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(serie) = 'array'),
    situacao              varchar(12)   NOT NULL DEFAULT 'novo'
        CHECK (situacao IN ('novo', 'em_analise', 'tratado', 'falso_alarme')),
    tratativa             text,
    versao                integer       NOT NULL DEFAULT 0,
    recebido_em           timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT fadiga_evento_referencia_uk UNIQUE (empresa_id, referencia),
    CONSTRAINT fadiga_evento_empresa_uk UNIQUE (empresa_id, id)
);

CREATE INDEX fadiga_evento_quando_idx ON movia.fadiga_evento (empresa_id, ocorrido_em DESC);

-- Os vídeos do evento, por câmera. Mandar de novo grava outra linha: vale a mais recente, nada se apaga.
-- O vídeo de exemplo da massa não tem arquivo (a tela o desenha, RN-9).
CREATE TABLE movia.fadiga_video (
    id            uuid          PRIMARY KEY,
    empresa_id    uuid          NOT NULL REFERENCES movia.empresa (id),
    evento_id     uuid          NOT NULL,
    camera        varchar(7)    NOT NULL CHECK (camera IN ('cabine', 'frontal')),
    exemplo       boolean       NOT NULL DEFAULT false,
    chave         varchar(200),
    tipo          varchar(20)   CHECK (tipo IN ('video/mp4', 'video/webm')),
    tamanho       integer       CHECK (tamanho > 0 AND tamanho <= 52428800),
    recebido_em   timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT fadiga_video_arquivo_ck CHECK (exemplo OR (chave IS NOT NULL AND tipo IS NOT NULL AND tamanho IS NOT NULL)),
    CONSTRAINT fadiga_video_evento_fk FOREIGN KEY (empresa_id, evento_id) REFERENCES movia.fadiga_evento (empresa_id, id)
);

CREATE INDEX fadiga_video_evento_idx ON movia.fadiga_video (empresa_id, evento_id, camera, recebido_em DESC);

-- Chave de integração do fornecedor (RN-10): só o hash SHA-256 (hex) fica gravado.
CREATE TABLE movia.fadiga_integracao (
    id          uuid          PRIMARY KEY,
    empresa_id  uuid          NOT NULL REFERENCES movia.empresa (id),
    nome        varchar(120)  NOT NULL CHECK (btrim(nome) <> ''),
    chave_hash  char(64)      NOT NULL UNIQUE CHECK (chave_hash ~ '^[0-9a-f]{64}$'),
    ativa       boolean       NOT NULL DEFAULT true,
    criada_em   timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX fadiga_integracao_empresa_idx ON movia.fadiga_integracao (empresa_id);

-- Mínimo de descanso em 24 horas (RN-4), em minutos; sem linha, 11 horas (Lei 13.103/2015 [HIPÓTESE]).
CREATE TABLE movia.fadiga_limite (
    empresa_id    uuid    PRIMARY KEY REFERENCES movia.empresa (id),
    descanso_min  integer NOT NULL CHECK (descanso_min BETWEEN 480 AND 960),
    versao        integer NOT NULL DEFAULT 0
);

ALTER TABLE movia.fadiga_evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.fadiga_evento FORCE ROW LEVEL SECURITY;
CREATE POLICY fadiga_evento_isolamento ON movia.fadiga_evento
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.fadiga_video ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.fadiga_video FORCE ROW LEVEL SECURITY;
CREATE POLICY fadiga_video_isolamento ON movia.fadiga_video
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.fadiga_integracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.fadiga_integracao FORCE ROW LEVEL SECURITY;
CREATE POLICY fadiga_integracao_isolamento ON movia.fadiga_integracao
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

ALTER TABLE movia.fadiga_limite ENABLE ROW LEVEL SECURITY;
ALTER TABLE movia.fadiga_limite FORCE ROW LEVEL SECURITY;
CREATE POLICY fadiga_limite_isolamento ON movia.fadiga_limite
    USING (empresa_id = movia.empresa_atual())
    WITH CHECK (empresa_id = movia.empresa_atual());

-- O vídeo recebido é imutável; o evento só muda de situação pela tela.
REVOKE UPDATE, DELETE ON movia.fadiga_video FROM ${papelApp};
REVOKE DELETE ON movia.fadiga_evento FROM ${papelApp};

-- Caminho privilegiado e explícito da chave do fornecedor (RN-10): antes de saber a empresa não há contexto, e o
-- RLS esconderia a chave. Devolve só o id da empresa de uma chave ativa de uma empresa ativa.
CREATE POLICY fadiga_integracao_busca_privilegiada ON movia.fadiga_integracao
    FOR SELECT TO CURRENT_USER
    USING (true);

CREATE FUNCTION movia.empresa_da_integracao_fadiga(p_chave_hash text)
    RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = movia, pg_temp
AS $$
    SELECT i.empresa_id
      FROM movia.fadiga_integracao i
      JOIN movia.empresa e ON e.id = i.empresa_id
     WHERE i.chave_hash = p_chave_hash AND i.ativa AND e.ativa
$$;

REVOKE ALL ON FUNCTION movia.empresa_da_integracao_fadiga(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION movia.empresa_da_integracao_fadiga(text) TO ${papelApp};

-- Para desfazer:
--   DROP FUNCTION movia.empresa_da_integracao_fadiga(text);
--   DROP TABLE movia.fadiga_limite; DROP TABLE movia.fadiga_integracao;
--   DROP TABLE movia.fadiga_video; DROP TABLE movia.fadiga_evento;
