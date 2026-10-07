-- Sessões HTTP no banco (Spring Session JDBC, ADR-017): "Sair" encerra a sessão no servidor e
-- a sessão sobrevive a reinícios do backend. Não é tabela de negócio: guarda só a sessão.
CREATE TABLE movia.spring_session (
    primary_id            char(36)     NOT NULL,
    session_id            char(36)     NOT NULL,
    creation_time         bigint       NOT NULL,
    last_access_time      bigint       NOT NULL,
    max_inactive_interval int          NOT NULL,
    expiry_time           bigint       NOT NULL,
    principal_name        varchar(100),
    CONSTRAINT spring_session_pk PRIMARY KEY (primary_id)
);

CREATE UNIQUE INDEX spring_session_ix1 ON movia.spring_session (session_id);
CREATE INDEX spring_session_ix2 ON movia.spring_session (expiry_time);
CREATE INDEX spring_session_ix3 ON movia.spring_session (principal_name);

CREATE TABLE movia.spring_session_attributes (
    session_primary_id char(36)     NOT NULL,
    attribute_name     varchar(200) NOT NULL,
    attribute_bytes    bytea        NOT NULL,
    CONSTRAINT spring_session_attributes_pk PRIMARY KEY (session_primary_id, attribute_name),
    CONSTRAINT spring_session_attributes_fk FOREIGN KEY (session_primary_id)
        REFERENCES movia.spring_session (primary_id) ON DELETE CASCADE
);
