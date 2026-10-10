"""
Gera o seed local das ocorrências da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 023). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_ocorrencias.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_ocorrencias.sql. O nome faz o Flyway
rodá-lo depois do seed das viagens (R__viagens_ficticias.sql), que as ocorrências referenciam pelos ids
uuid5 da 018a; o seed das viagens não muda.

Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o dia de hoje
em America/Sao_Paulo, e cada data entra como D + (data - 06/10/2026), com a hora da massa. D é o
placeholder ${diaDaMassa} (018b, RN-18), que os testes fixam no dia da massa. Como o Flyway calcula o
checksum depois de trocar o placeholder, o seed só é reaplicado quando o conteúdo muda ou na primeira
subida de um dia novo (upsert pelo id).

"Registrada por", responsável e o "quem" do histórico entram como texto, como na massa (RN-3). A OS entra
por referência (016c, RN-11): o id uuid5 do seed da manutenção, que o Flyway roda antes deste
(R__veiculos_ficticios_manutencao.sql).
"""
import json
import uuid
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__viagens_ficticias_ocorrencias.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")  # gerar_seed_veiculos.py
NAMESPACE_MOTORISTAS = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")  # gerar_seed_motoristas.py
NAMESPACE_VIAGENS = uuid.UUID("9a4c2e81-7b3d-4f05-8c6e-1d2f3a4b5c67")  # gerar_seed_viagens.py
NAMESPACE_MANUTENCAO = uuid.UUID("5f0b7d3a-2c4e-4a1b-8d6f-9e3c1a7b2d48")  # gerar_seed_manutencao.py
NAMESPACE_OCORRENCIAS = uuid.UUID("5e7a1c3b-2d4f-4a6e-8b9c-0f1e2d3c4b5a")

COLUNAS = [
    ("id", "uuid"),
    ("numero", "text"),
    ("data_hora", "interval"),
    ("tipo", "text"),
    ("gravidade", "text"),
    ("status", "text"),
    ("descricao", "text"),
    ("viagem_id", "uuid"),
    ("veiculo_id", "uuid"),
    ("motorista_id", "uuid"),
    ("os_id", "uuid"),
    ("registrada_por", "text"),
    ("responsavel", "text"),
]

COLUNAS_EVENTO = [
    ("id", "uuid"),
    ("ocorrencia_id", "uuid"),
    ("quando", "interval"),
    ("quem", "text"),
    ("o_que", "text"),
]


def valor(v, tipo):
    if v is None:
        return f"NULL::{tipo}"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def relativo(instante):
    """'2026-10-06T05:28' vira o intervalo '0 days 05:28' a partir de D (0h)."""
    t = datetime.fromisoformat(instante)
    return f"{(t.date() - DIA_DA_MASSA).days} days {t.strftime('%H:%M')}"


def linha_sql(colunas, registro):
    return "    (" + ", ".join(valor(registro.get(c), t) for c, t in colunas) + ")"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    ocorrencias, eventos = [], []
    for o in dados["ocorrencias"]:
        ocorrencia_id = uuid.uuid5(NAMESPACE_OCORRENCIAS, o["id"])
        ocorrencias.append({
            "id": ocorrencia_id,
            "numero": o["id"],
            "data_hora": relativo(o["data_hora"]),
            "tipo": o["tipo"],
            "gravidade": o["gravidade"],
            "status": o["status"],
            "descricao": o["descricao"],
            "viagem_id": uuid.uuid5(NAMESPACE_VIAGENS, o["viagem_id"]) if o["viagem_id"] else None,
            "veiculo_id": uuid.uuid5(NAMESPACE_VEICULOS, o["veiculo_prefixo"]) if o["veiculo_prefixo"] else None,
            "motorista_id": uuid.uuid5(NAMESPACE_MOTORISTAS, o["motorista_id"]) if o["motorista_id"] else None,
            "os_id": uuid.uuid5(NAMESPACE_MANUTENCAO, o["os_id"]) if o["os_id"] else None,
            "registrada_por": o["registrado_por"],
            "responsavel": o["responsavel"],
        })
        for ordem, e in enumerate(o["historico"], start=1):
            eventos.append({
                "id": uuid.uuid5(NAMESPACE_OCORRENCIAS, f"{o['id']}:evento:{ordem}"),
                "ocorrencia_id": ocorrencia_id,
                "quando": relativo(e["quando"]),
                "quem": e["quem"],
                "o_que": e["o_que"],
            })

    dia_d = (
        "'${diaDaMassa}'::date"
    )
    nomes = ", ".join(c for c, _ in COLUNAS)
    nomes_evento = ", ".join(c for c, _ in COLUNAS_EVENTO)

    sql = (
        "-- Gerado por scripts/gerar_seed_ocorrencias.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Ocorrências fictícias da Irmãos Lessa, só no perfil \"local\" (023), com as datas relativas ao dia de hoje.\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao, viagem_id,\n"
        "                              veiculo_id, motorista_id, os_id, registrada_por, responsavel)\n"
        f"SELECT o.id, '{EMPRESA_IML}', o.numero, (dia.d + o.data_hora) AT TIME ZONE 'America/Sao_Paulo', o.tipo,\n"
        "       o.gravidade, o.status, o.descricao, o.viagem_id, o.veiculo_id, o.motorista_id, o.os_id, o.registrada_por,\n"
        "       o.responsavel\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS, r) for r in ocorrencias)
        + f"\n  ) AS o ({nomes})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    numero = EXCLUDED.numero, data_hora = EXCLUDED.data_hora, tipo = EXCLUDED.tipo,\n"
        "    gravidade = EXCLUDED.gravidade, status = EXCLUDED.status, descricao = EXCLUDED.descricao,\n"
        "    viagem_id = EXCLUDED.viagem_id, veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id,\n"
        "    os_id = EXCLUDED.os_id, registrada_por = EXCLUDED.registrada_por, responsavel = EXCLUDED.responsavel;\n\n"
        "INSERT INTO movia.ocorrencia_evento (id, empresa_id, ocorrencia_id, quando, quem, o_que)\n"
        f"SELECT e.id, '{EMPRESA_IML}', e.ocorrencia_id, (dia.d + e.quando) AT TIME ZONE 'America/Sao_Paulo', e.quem,\n"
        "       e.o_que\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS_EVENTO, r) for r in eventos)
        + f"\n  ) AS e ({nomes_evento})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    ocorrencia_id = EXCLUDED.ocorrencia_id, quando = EXCLUDED.quando, quem = EXCLUDED.quem,\n"
        "    o_que = EXCLUDED.o_que;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(ocorrencias)} ocorrências e {len(eventos)} eventos em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
