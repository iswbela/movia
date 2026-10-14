"""
Gera o seed local das contas a receber, das contas a pagar e do saldo bancário da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 027). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_contas.py

Saída: backend/src/main/resources/db/seed-local/R__empresas_ficticias_contratos_contas.sql. O nome faz o
Flyway rodá-lo depois do seed dos contratos (R__empresas_ficticias_contratos.sql): cada conta a receber
aponta para o cliente da 014a, com o mesmo id da massa (uuid5).

A situação (quitada, em atraso, a vencer) não é gravada: a aplicação a calcula na leitura (RN-2). O status
da massa só serve para conferir.

Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o dia de hoje
em America/Sao_Paulo. Vencimento, data de quitação e data do saldo entram como D + (data - 06/10/2026).
D é o placeholder ${diaDaMassa} (018b, RN-18), que os testes fixam no dia da massa. Como o Flyway
calcula o checksum depois de trocar o placeholder, o seed só é reaplicado quando o conteúdo muda ou na
primeira subida de um dia novo (upsert pelo id).
"""
import json
import uuid
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__empresas_ficticias_contratos_contas.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Namespace do seed dos contratos: o mesmo id da massa gera sempre o mesmo id do cliente.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_CONTAS = uuid.UUID("5e1d7c3a-9b2f-4a68-8d0e-3c4b6a1f2e97")

COLUNAS_RECEBER = [
    ("id", "uuid"),
    ("numero", "text"),
    ("cliente_id", "uuid"),
    ("descricao", "text"),
    ("valor", "numeric"),
    ("vencimento", "integer"),
    ("recebido_em", "integer"),
]

COLUNAS_PAGAR = [
    ("id", "uuid"),
    ("numero", "text"),
    ("descricao", "text"),
    ("categoria", "text"),
    ("valor", "numeric"),
    ("vencimento", "integer"),
    ("pago_em", "integer"),
]

COLUNAS_SALDO = [
    ("id", "uuid"),
    ("data", "integer"),
    ("valor", "numeric"),
    ("observacao", "text"),
]


def valor(v, tipo):
    if v is None:
        return f"NULL::{tipo}"
    if isinstance(v, float):
        v = f"{v:.2f}"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def dias(iso):
    """'2026-09-30' vira -6: os dias a partir de D."""
    if iso is None:
        return None
    return (date.fromisoformat(iso) - DIA_DA_MASSA).days


def linha_sql(colunas, registro):
    return "    (" + ", ".join(valor(registro.get(c), t) for c, t in colunas) + ")"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    receber = [
        {
            "id": uuid.uuid5(NAMESPACE_CONTAS, c["id"]),
            "numero": c["id"],
            "cliente_id": uuid.uuid5(NAMESPACE_CONTRATOS, c["cliente_id"]),
            "descricao": c["descricao"],
            "valor": float(c["valor"]),
            "vencimento": dias(c["vencimento"]),
            "recebido_em": dias(c.get("recebido_em")),
        }
        for c in dados["contas_receber"]
    ]
    pagar = [
        {
            "id": uuid.uuid5(NAMESPACE_CONTAS, c["id"]),
            "numero": c["id"],
            "descricao": c["fornecedor"],
            "categoria": c["categoria"],
            "valor": float(c["valor"]),
            "vencimento": dias(c["vencimento"]),
            "pago_em": dias(c.get("pago_em")),
        }
        for c in dados["contas_pagar"]
    ]
    s = dados["saldo_bancario"]
    saldos = [
        {
            "id": uuid.uuid5(NAMESPACE_CONTAS, f"saldo:{s['data']}"),
            "data": dias(s["data"]),
            "valor": float(s["valor"]),
            "observacao": s.get("observacao"),
        }
    ]

    dia_d = (
        "'${diaDaMassa}'::date"
    )

    def nomes(colunas):
        return ", ".join(c for c, _ in colunas)

    def valores(colunas, registros):
        return ",\n".join(linha_sql(colunas, r) for r in registros)

    sql = (
        "-- Gerado por scripts/gerar_seed_contas.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Contas a receber, contas a pagar e o saldo fictícios da Irmãos Lessa, só no perfil \"local\" (027), com\n"
        "-- as datas relativas ao dia de hoje. A situação é calculada na leitura (RN-2).\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "-- As cobranças pelo WhatsApp (030d) saem, com as linhas delas no histórico, para a demonstração recomeçar\n"
        "-- (RN-14). Só no perfil local, como as viagens criadas na tela (ADR-030).\n"
        "DELETE FROM movia.historico h USING movia.conta_cobranca c\n"
        " WHERE h.entidade = 'conta_cobranca' AND h.registro_id = c.id;\n"
        "DELETE FROM movia.conta_cobranca;\n\n"
        "INSERT INTO movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento, recebido_em)\n"
        f"SELECT c.id, '{EMPRESA_IML}', c.numero, c.cliente_id, c.descricao, c.valor, dia.d + c.vencimento,\n"
        "       dia.d + c.recebido_em\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + valores(COLUNAS_RECEBER, receber)
        + f"\n  ) AS c ({nomes(COLUNAS_RECEBER)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    numero = EXCLUDED.numero, cliente_id = EXCLUDED.cliente_id, descricao = EXCLUDED.descricao,\n"
        "    valor = EXCLUDED.valor, vencimento = EXCLUDED.vencimento, recebido_em = EXCLUDED.recebido_em;\n\n"
        "INSERT INTO movia.conta_pagar (id, empresa_id, numero, descricao, categoria, valor, vencimento, pago_em)\n"
        f"SELECT c.id, '{EMPRESA_IML}', c.numero, c.descricao, c.categoria, c.valor, dia.d + c.vencimento,\n"
        "       dia.d + c.pago_em\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + valores(COLUNAS_PAGAR, pagar)
        + f"\n  ) AS c ({nomes(COLUNAS_PAGAR)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    numero = EXCLUDED.numero, descricao = EXCLUDED.descricao, categoria = EXCLUDED.categoria,\n"
        "    valor = EXCLUDED.valor, vencimento = EXCLUDED.vencimento, pago_em = EXCLUDED.pago_em;\n\n"
        "INSERT INTO movia.saldo_bancario (id, empresa_id, data, valor, observacao)\n"
        f"SELECT s.id, '{EMPRESA_IML}', dia.d + s.data, s.valor, s.observacao\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + valores(COLUNAS_SALDO, saldos)
        + f"\n  ) AS s ({nomes(COLUNAS_SALDO)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    data = EXCLUDED.data, valor = EXCLUDED.valor, observacao = EXCLUDED.observacao;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(
        f"OK: {len(receber)} contas a receber, {len(pagar)} contas a pagar e {len(saldos)} saldo em "
        f"{SAIDA.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
