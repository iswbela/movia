"""
Gera o seed local dos custos estimados da Rentabilidade da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 028). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_rentabilidade.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_rentabilidade.sql. O nome faz o Flyway
rodá-lo depois do seed dos contratos (014a) e das medições (026).

Só os custos entram (RN-4): combustível, motoristas, manutenção e veículos (seguro e depreciação), os
motoristas alocados e o km estimado. A receita, o custo total, a margem e a margem % da massa não são
gravados: a aplicação lê a receita da medição e calcula o resto na leitura (RN-2 e RN-3).

A competência é o mês anterior ao de D, o dia de hoje em America/Sao_Paulo, como na 026 (plano acelerado,
seção 4). Os testes fixam D com a configuração movia.dia_da_massa. O placeholder ${flyway:timestamp} faz o
Flyway reaplicar o seed a cada subida (upsert pelo id).
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__viagens_ficticias_rentabilidade.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Namespace do seed dos contratos: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_RENTABILIDADE = uuid.UUID("5e1d7c3a-9b2f-4a68-8c4e-3f0a6b2d9e71")

COLUNAS = [
    ("id", "uuid"),
    ("contrato_id", "uuid"),
    ("combustivel", "numeric"),
    ("motoristas", "numeric"),
    ("manutencao", "numeric"),
    ("veiculos", "numeric"),
    ("motoristas_alocados", "integer"),
    ("km_estimado", "integer"),
]


def valor(v, tipo):
    if isinstance(v, float):
        v = f"{v:.2f}"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    custos = []
    for r in dados["rentabilidade"]:
        c = r["custos"]
        custos.append({
            "id": uuid.uuid5(NAMESPACE_RENTABILIDADE, f"{r['contrato_id']}:{r['competencia']}"),
            "contrato_id": uuid.uuid5(NAMESPACE_CONTRATOS, r["contrato_id"]),
            "combustivel": float(c["combustivel"]),
            "motoristas": float(c["motoristas"]),
            "manutencao": float(c["manutencao"]),
            "veiculos": float(c["veiculos_seguro_depreciacao"]),
            "motoristas_alocados": int(r["motoristas_alocados"]),
            "km_estimado": int(r["km_total_estimado"]),
        })

    linhas = ",\n".join(
        "    (" + ", ".join(valor(registro[c], t) for c, t in COLUNAS) + ")" for registro in custos
    )
    nomes = ", ".join(c for c, _ in COLUNAS)
    sql = (
        "-- Gerado por scripts/gerar_seed_rentabilidade.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Custos estimados fictícios da Irmãos Lessa por contrato, só no perfil \"local\" (028): só os custos (RN-4),\n"
        "-- competência no mês anterior ao de hoje. A receita vem da medição na leitura (RN-2).\n"
        "-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,\n"
        "                                       manutencao, veiculos, motoristas_alocados, km_estimado)\n"
        f"SELECT r.id, '{EMPRESA_IML}', r.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,\n"
        "       r.combustivel, r.motoristas, r.manutencao, r.veiculos, r.motoristas_alocados, r.km_estimado\n"
        "  FROM (SELECT coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,\n"
        "                       (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + linhas
        + f"\n  ) AS r ({nomes})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia,\n"
        "    combustivel = EXCLUDED.combustivel, motoristas = EXCLUDED.motoristas, manutencao = EXCLUDED.manutencao,\n"
        "    veiculos = EXCLUDED.veiculos, motoristas_alocados = EXCLUDED.motoristas_alocados,\n"
        "    km_estimado = EXCLUDED.km_estimado;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(custos)} custos estimados em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
