"""
Gera o seed local dos custos estimados da Rentabilidade da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 028). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_rentabilidade.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_rentabilidade.sql. O nome faz o Flyway
rodá-lo depois do seed dos contratos (014a) e das medições (026).

Os custos (028, RN-4): combustível, motoristas, manutenção e veículos (seguro e depreciação), os
motoristas alocados e o km estimado. E, desde a 030c (RN-1), a frota estimada de cada contrato por tipo de
veículo e as premissas de referência da competência, que vêm do design (`CTR.fleet` e `P0` em
docs/design/atual/Financeiro.dc.html): a massa não as tem. A soma dos km da frota é conferida contra o
km_total_estimado da massa. A receita, o custo total, a margem e a margem % da massa não são
gravados: a aplicação lê a receita da medição e calcula o resto na leitura (RN-2 e RN-3).

A competência é o mês anterior ao de D, o dia de hoje em America/Sao_Paulo, como na 026 (plano
acelerado, seção 4). D é o placeholder ${diaDaMassa} (018b, RN-18), que os testes fixam no dia da massa.
Como o Flyway calcula o checksum depois de trocar o placeholder, o seed só é reaplicado quando o
conteúdo muda ou na primeira subida de um dia novo (upsert pelo id).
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

# 030c, RN-1: a frota de cada contrato na competência, por tipo: (quantidade, km). Do design (CTR.fleet).
FROTA = {
    "ctr_001": {"onibus": (4, 36219)},
    "ctr_002": {"micro": (2, 4619)},
    "ctr_003": {"onibus": (3, 8190)},
    "ctr_004": {"micro": (1, 967), "van": (1, 967)},
    "ctr_005": {"van": (1, 1612)},
}

# 030c, RN-1: as premissas de referência da competência (P0 do design).
PREMISSAS = [
    ("diesel_litro", "6.19"),
    ("consumo_onibus", "2.6"),
    ("consumo_micro", "4.2"),
    ("consumo_van", "7.5"),
    ("custo_motorista", "5300.00"),
    ("manutencao_onibus", "0.58"),
    ("manutencao_micro", "0.45"),
    ("manutencao_van", "0.38"),
    ("seguro_onibus", "7800.00"),
    ("seguro_micro", "4900.00"),
    ("seguro_van", "3300.00"),
]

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

    frota = []
    for r in dados["rentabilidade"]:
        tipos = FROTA[r["contrato_id"]]
        km = sum(k for _, k in tipos.values())
        if km != int(r["km_total_estimado"]):
            raise SystemExit(f"{r['contrato_id']}: a frota soma {km} km, a massa tem {r['km_total_estimado']}")
        for tipo, (quantidade, km_do_tipo) in tipos.items():
            frota.append((
                uuid.uuid5(NAMESPACE_RENTABILIDADE, f"{r['contrato_id']}:{r['competencia']}:{tipo}"),
                uuid.uuid5(NAMESPACE_CONTRATOS, r["contrato_id"]),
                tipo,
                quantidade,
                km_do_tipo,
            ))
    competencias = sorted({r["competencia"] for r in dados["rentabilidade"]})
    if len(competencias) != 1:
        raise SystemExit(f"a massa tem mais de uma competência: {competencias}")
    id_premissa = uuid.uuid5(NAMESPACE_RENTABILIDADE, f"premissas:{competencias[0]}")
    linhas_da_frota = ",\n".join(
        f"    ('{i}'::uuid, '{c}'::uuid, '{t}', {q}, {k})" for i, c, t, q, k in frota
    )
    colunas_das_premissas = ", ".join(c for c, _ in PREMISSAS)
    valores_das_premissas = ", ".join(v for _, v in PREMISSAS)
    atualizar_premissas = ",\n".join(f"    {c} = EXCLUDED.{c}" for c, _ in PREMISSAS)

    linhas = ",\n".join(
        "    (" + ", ".join(valor(registro[c], t) for c, t in COLUNAS) + ")" for registro in custos
    )
    nomes = ", ".join(c for c, _ in COLUNAS)
    sql = (
        "-- Gerado por scripts/gerar_seed_rentabilidade.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Custos estimados fictícios da Irmãos Lessa por contrato, só no perfil \"local\" (028): só os custos (RN-4),\n"
        "-- competência no mês anterior ao de hoje. A receita vem da medição na leitura (RN-2).\n"
        "-- Desde a 030c, também a frota por tipo de veículo e as premissas de referência (RN-1).\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,\n"
        "                                       manutencao, veiculos, motoristas_alocados, km_estimado)\n"
        f"SELECT r.id, '{EMPRESA_IML}', r.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,\n"
        "       r.combustivel, r.motoristas, r.manutencao, r.veiculos, r.motoristas_alocados, r.km_estimado\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + linhas
        + f"\n  ) AS r ({nomes})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia,\n"
        "    combustivel = EXCLUDED.combustivel, motoristas = EXCLUDED.motoristas, manutencao = EXCLUDED.manutencao,\n"
        "    veiculos = EXCLUDED.veiculos, motoristas_alocados = EXCLUDED.motoristas_alocados,\n"
        "    km_estimado = EXCLUDED.km_estimado;\n\n"
        "-- 030c, RN-1: a frota estimada de cada contrato por tipo de veículo.\n"
        "INSERT INTO movia.rentabilidade_frota (id, empresa_id, contrato_id, competencia, tipo_veiculo, quantidade, km)\n"
        f"SELECT f.id, '{EMPRESA_IML}', f.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,\n"
        "       f.tipo_veiculo, f.quantidade, f.km\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + linhas_da_frota
        + "\n  ) AS f (id, contrato_id, tipo_veiculo, quantidade, km)\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia,\n"
        "    tipo_veiculo = EXCLUDED.tipo_veiculo, quantidade = EXCLUDED.quantidade, km = EXCLUDED.km;\n\n"
        "-- 030c, RN-1: as premissas de referência da competência.\n"
        f"INSERT INTO movia.rentabilidade_premissa (id, empresa_id, competencia, {colunas_das_premissas})\n"
        f"SELECT '{id_premissa}'::uuid, '{EMPRESA_IML}', (date_trunc('month', dia.d) - interval '1 month')::date,\n"
        f"       {valores_das_premissas}\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    competencia = EXCLUDED.competencia,\n"
        + atualizar_premissas
        + ";\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(custos)} custos estimados, {len(frota)} tipos de frota e as premissas em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
