"""
Gera o seed local das viagens da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 018a). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_viagens.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias.sql. O nome faz o Flyway rodá-lo
depois dos seeds de contratos, veículos, motoristas e linhas, que as viagens referenciam.

Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o dia de hoje
em America/Sao_Paulo, e cada data entra como D + (data - 06/10/2026). Os testes fixam D com a
configuração movia.dia_da_massa. O placeholder ${flyway:timestamp} faz o Flyway reaplicar o seed a
cada subida, para as datas acompanharem o dia (upsert pelo id).

Entram:
- as viagens de hoje da massa, com os trechos da 007;
- as viagens de setembro citadas nas falhas das medições (não realizadas e atrasos). A massa não traz
  veículo, motorista, passageiros, km nem horário real delas; os horários previstos vêm da viagem de
  hoje com a mesma linha, turno e sentido [HIPÓTESE, RN-5 da 018a].
"""
import json
import uuid
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__viagens_ficticias.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")  # gerar_seed_veiculos.py
NAMESPACE_MOTORISTAS = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")  # gerar_seed_motoristas.py
NAMESPACE_LINHAS = uuid.UUID("e2b8d4f6-1a3c-4b5d-9e7f-0c2a4b6d8e1f")  # gerar_seed_linhas.py
NAMESPACE_VIAGENS = uuid.UUID("9a4c2e81-7b3d-4f05-8c6e-1d2f3a4b5c67")

COLUNAS = [
    ("id", "uuid"),
    ("numero", "smallint"),
    ("desloc", "integer"),
    ("contrato_id", "uuid"),
    ("linha_id", "uuid"),
    ("turno_id", "uuid"),
    ("sentido", "text"),
    ("tipo", "text"),
    ("status", "text"),
    ("saida_prevista", "interval"),
    ("chegada_prevista", "interval"),
    ("saida_real", "interval"),
    ("chegada_real", "interval"),
    ("veiculo_id", "uuid"),
    ("motorista_id", "uuid"),
    ("passageiros_previstos", "smallint"),
    ("passageiros_embarcados", "smallint"),
    ("km_previsto", "numeric"),
    ("km_inicial", "integer"),
    ("km_final", "integer"),
    ("atraso_min", "smallint"),
    ("observacao", "text"),
    ("motivo", "text"),
]

COLUNAS_TRECHO = [
    ("id", "uuid"),
    ("viagem_id", "uuid"),
    ("ordem", "smallint"),
    ("veiculo_id", "uuid"),
    ("inicio", "interval"),
    ("fim", "interval"),
    ("km_inicial", "integer"),
    ("km_final", "integer"),
    ("observacao", "text"),
]


def valor(v, tipo):
    if v is None:
        return f"NULL::{tipo}"
    if tipo in ("smallint", "integer", "numeric"):
        return f"{v}::{tipo}"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def relativo(instante, dia=None):
    """'2026-10-06T05:10' vira o intervalo '0 days 05:10' a partir de D (0h); com {dia}, a hora nesse dia."""
    if instante is None:
        return None
    t = datetime.fromisoformat(instante)
    base = dia or t.date()
    return f"{(base - DIA_DA_MASSA).days} days {t.strftime('%H:%M')}"


def linha_sql(colunas, registro):
    return "    (" + ", ".join(valor(registro.get(c), t) for c, t in colunas) + ")"


def contrato(chave):
    return uuid.uuid5(NAMESPACE_CONTRATOS, chave)


def numero_de(id_massa):
    return int(id_massa.rsplit("-", 1)[1])


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    linha_por_codigo = {l["codigo"]: l for l in dados["linhas"]}
    viagens, trechos = [], []
    hoje_por_chave = {}

    for v in dados["viagens_hoje"]:
        hoje_por_chave.setdefault((v["linha_id"], v["turno"], v["sentido"]), v)
        viagem_id = uuid.uuid5(NAMESPACE_VIAGENS, v["id"])
        viagens.append({
            "id": viagem_id,
            "numero": numero_de(v["id"]),
            "desloc": (date.fromisoformat(v["data"]) - DIA_DA_MASSA).days,
            "contrato_id": contrato(v["contrato_id"]),
            "linha_id": uuid.uuid5(NAMESPACE_LINHAS, v["linha_id"]),
            "turno_id": contrato(v["contrato_id"] + ":" + v["turno"]),
            "sentido": v["sentido"],
            "tipo": v["tipo"],
            "status": v["status"],
            "saida_prevista": relativo(v["saida_prevista"]),
            "chegada_prevista": relativo(v["chegada_prevista"]),
            "saida_real": relativo(v["saida_real"]),
            "chegada_real": relativo(v["chegada_real"]),
            "veiculo_id": uuid.uuid5(NAMESPACE_VEICULOS, v["veiculo_prefixo"]) if v["veiculo_prefixo"] else None,
            "motorista_id": uuid.uuid5(NAMESPACE_MOTORISTAS, v["motorista_id"]) if v["motorista_id"] else None,
            "passageiros_previstos": v["passageiros_previstos"],
            "passageiros_embarcados": v["passageiros_embarcados"],
            "km_previsto": v["km_previsto"],
            "km_inicial": v["km_inicial"],
            "km_final": v["km_final"],
            "atraso_min": v["atraso_min"] or 0,
            "observacao": v["observacao"],
            "motivo": None,
        })
        for ordem, t in enumerate(v.get("trechos", []), start=1):
            trechos.append({
                "id": uuid.uuid5(NAMESPACE_VIAGENS, f"{v['id']}:trecho:{ordem}"),
                "viagem_id": viagem_id,
                "ordem": ordem,
                "veiculo_id": uuid.uuid5(NAMESPACE_VEICULOS, t["veiculo_prefixo"]),
                "inicio": relativo(t["inicio"]),
                "fim": relativo(t["fim"]),
                "km_inicial": t["km_inicial"],
                "km_final": t["km_final"],
                "observacao": t["observacao"],
            })

    passadas = 0
    for m in dados["medicoes"]:
        for f in m.get("falhas", []):
            linha = linha_por_codigo[f["linha"]]
            dia = date.fromisoformat(f["data"])
            modelo = hoje_por_chave.get((linha["id"], f["turno"], f["sentido"]))
            viagens.append({
                "id": uuid.uuid5(NAMESPACE_VIAGENS, f["viagem_id"]),
                "numero": numero_de(f["viagem_id"]),
                "desloc": (dia - DIA_DA_MASSA).days,
                "contrato_id": contrato(m["contrato_id"]),
                "linha_id": uuid.uuid5(NAMESPACE_LINHAS, linha["id"]),
                "turno_id": contrato(m["contrato_id"] + ":" + f["turno"]),
                "sentido": f["sentido"],
                "tipo": "regular",
                "status": "nao_realizada" if f["tipo"] == "nao_realizada" else "concluida",
                "saida_prevista": relativo(modelo["saida_prevista"], dia) if modelo else None,
                "chegada_prevista": relativo(modelo["chegada_prevista"], dia) if modelo else None,
                "atraso_min": f.get("atraso_min", 0),
                "motivo": f["motivo"],
            })
            passadas += 1

    dia_d = (
        "coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,\n"
        "                       (now() AT TIME ZONE 'America/Sao_Paulo')::date)"
    )
    nomes = ", ".join(c for c, _ in COLUNAS)
    nomes_trecho = ", ".join(c for c, _ in COLUNAS_TRECHO)

    def instante(coluna):
        return f"(dia.d + v.{coluna}) AT TIME ZONE 'America/Sao_Paulo'"

    sql = (
        "-- Gerado por scripts/gerar_seed_viagens.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Viagens fictícias da Irmãos Lessa, só no perfil \"local\" (018a), com as datas relativas ao dia de hoje.\n"
        "-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "SET CONSTRAINTS movia.viagem_numero_uk DEFERRED;\n\n"
        "INSERT INTO movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, tipo, status,\n"
        "                          saida_prevista, chegada_prevista, saida_real, chegada_real, veiculo_id, motorista_id,\n"
        "                          passageiros_previstos, passageiros_embarcados, km_previsto, km_inicial, km_final,\n"
        "                          atraso_min, observacao, motivo)\n"
        f"SELECT v.id, '{EMPRESA_IML}', dia.d + v.desloc, v.numero, v.contrato_id, v.linha_id, v.turno_id, v.sentido,\n"
        "       v.tipo, v.status, " + ", ".join(instante(c) for c in ("saida_prevista", "chegada_prevista", "saida_real", "chegada_real")) + ",\n"
        "       v.veiculo_id, v.motorista_id, v.passageiros_previstos, v.passageiros_embarcados, v.km_previsto, v.km_inicial,\n"
        "       v.km_final, v.atraso_min, v.observacao, v.motivo\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS, r) for r in viagens)
        + f"\n  ) AS v ({nomes})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    data = EXCLUDED.data, numero = EXCLUDED.numero, contrato_id = EXCLUDED.contrato_id,\n"
        "    linha_id = EXCLUDED.linha_id, turno_id = EXCLUDED.turno_id, sentido = EXCLUDED.sentido, tipo = EXCLUDED.tipo,\n"
        "    status = EXCLUDED.status, saida_prevista = EXCLUDED.saida_prevista,\n"
        "    chegada_prevista = EXCLUDED.chegada_prevista, saida_real = EXCLUDED.saida_real,\n"
        "    chegada_real = EXCLUDED.chegada_real, veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id,\n"
        "    passageiros_previstos = EXCLUDED.passageiros_previstos,\n"
        "    passageiros_embarcados = EXCLUDED.passageiros_embarcados, km_previsto = EXCLUDED.km_previsto,\n"
        "    km_inicial = EXCLUDED.km_inicial, km_final = EXCLUDED.km_final, atraso_min = EXCLUDED.atraso_min,\n"
        "    observacao = EXCLUDED.observacao, motivo = EXCLUDED.motivo;\n\n"
        "INSERT INTO movia.viagem_trecho (id, empresa_id, viagem_id, ordem, veiculo_id, inicio, fim, km_inicial, km_final,\n"
        "                                 observacao)\n"
        f"SELECT v.id, '{EMPRESA_IML}', v.viagem_id, v.ordem, v.veiculo_id, {instante('inicio')},\n"
        f"       {instante('fim')}, v.km_inicial, v.km_final, v.observacao\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS_TRECHO, r) for r in trechos)
        + f"\n  ) AS v ({nomes_trecho})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    viagem_id = EXCLUDED.viagem_id, ordem = EXCLUDED.ordem, veiculo_id = EXCLUDED.veiculo_id,\n"
        "    inicio = EXCLUDED.inicio, fim = EXCLUDED.fim, km_inicial = EXCLUDED.km_inicial, km_final = EXCLUDED.km_final,\n"
        "    observacao = EXCLUDED.observacao;\n\n"
        "SET CONSTRAINTS movia.viagem_numero_uk IMMEDIATE;\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(
        f"OK: {len(viagens)} viagens ({len(viagens) - passadas} de hoje e {passadas} de setembro) "
        f"e {len(trechos)} trechos em {SAIDA.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
