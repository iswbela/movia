"""
Gera o seed local das viagens da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 018a). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_viagens.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias.sql. O nome faz o Flyway rodá-lo
depois dos seeds de contratos, veículos, motoristas e linhas, que as viagens referenciam.

Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o dia de hoje
em America/Sao_Paulo, e cada data entra como D + (data - 06/10/2026). D é o placeholder ${diaDaMassa}
(018b, RN-18), que os testes fixam no dia da massa. Como o Flyway calcula o checksum depois de trocar o
placeholder, o seed só é reaplicado quando o conteúdo muda ou na primeira subida de um dia novo (upsert
pelo id).

Entram:
- as viagens de hoje da massa, com os trechos da 007;
- as viagens de setembro citadas nas falhas das medições (não realizadas e atrasos). A massa não traz
  veículo, motorista, passageiros, km nem horário real delas; os horários previstos vêm da viagem de
  hoje com a mesma linha, turno e sentido [HIPÓTESE, RN-5 da 018a];
- as viagens regulares de D-35 a D-1 (concluídas, no horário) e de D+1 a D+7 (programadas), tiradas
  das 52 regulares de hoje (demanda 018c). O dia da semana é o da data da massa (calendário fixo,
  D = terça), com os dias de operação do contrato e os feriados da janela; o dia que já tem viagem de
  setembro com a mesma linha, turno e sentido não ganha a regular. Veículo e motorista vêm da escala
  padrão (a mesma regra de gerar_seed_linhas.py). As variações (passageiros, km) usam uma semente
  fixa por viagem, e o hodômetro é encadeado para trás por veículo a partir do menor km de hoje.
  Para o arquivo caber em menos de 1 MB, as linhas das regulares saem sem os "::tipo": o PostgreSQL
  tira o tipo da coluna das linhas tipadas do mesmo VALUES.
"""
import json
import random
import uuid
from datetime import date, datetime, timedelta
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

# Janela das regulares (018c; a 029 estende as passadas até D-35, 01/09): deslocamentos em relação a D.
PASSADAS = range(-35, 0)
MARCADAS = range(1, 8)
# Dias de operação dos contratos da massa (segunda = 0).
DIAS_DE_OPERACAO = {
    "todos os dias": {0, 1, 2, 3, 4, 5, 6},
    "segunda a sábado": {0, 1, 2, 3, 4, 5},
    "segunda a sexta": {0, 1, 2, 3, 4},
}
# Feriados nacionais da janela: os contratos de segunda a sexta não rodam (RN-2 da 018c).
FERIADOS = {date(2026, 9, 7), date(2026, 10, 12)}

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


def valor_sem_tipo(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def linha_sql_sem_tipo(colunas, registro):
    return "    (" + ", ".join(valor_sem_tipo(registro.get(c)) for c, _ in colunas) + ")"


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
    setembro = []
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
            setembro.append((dia, linha["id"], f["turno"], f["sentido"], numero_de(f["viagem_id"])))
            passadas += 1

    regulares = gerar_regulares(dados, setembro)

    dia_d = (
        "'${diaDaMassa}'::date"
    )
    nomes = ", ".join(c for c, _ in COLUNAS)
    nomes_trecho = ", ".join(c for c, _ in COLUNAS_TRECHO)

    def instante(coluna):
        return f"(dia.d + v.{coluna}) AT TIME ZONE 'America/Sao_Paulo'"

    sql = (
        "-- Gerado por scripts/gerar_seed_viagens.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Viagens fictícias da Irmãos Lessa, só no perfil \"local\" (018a), com as datas relativas ao dia de hoje.\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n"
        "-- Ao reaplicar, a demonstração recomeça (018b, RN-20): as viagens da massa voltam ao original, a exclusão\n"
        "-- é desfeita e o histórico delas é apagado (só a entidade viagem, só os ids da massa, só na IML, pelo RLS).\n"
        "-- As viagens criadas pela tela (criada_por preenchido, 018d, RN-16) não são da massa: somem com o histórico,\n"
        "-- os trechos, as alterações da escala e as falhas de medição delas, e a ocorrência que apontava para uma\n"
        "-- delas fica sem viagem. Assim nenhuma colide em nº com a massa deslocada.\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "SET CONSTRAINTS movia.viagem_numero_uk DEFERRED;\n\n"
        "DELETE FROM movia.historico h USING movia.viagem v\n"
        " WHERE h.entidade = 'viagem' AND h.registro_id = v.id AND v.criada_por IS NOT NULL;\n"
        "DELETE FROM movia.escala_alteracao a USING movia.viagem v WHERE a.viagem_id = v.id AND v.criada_por IS NOT NULL;\n"
        "DELETE FROM movia.medicao_falha f USING movia.viagem v WHERE f.viagem_id = v.id AND v.criada_por IS NOT NULL;\n"
        "UPDATE movia.ocorrencia o SET viagem_id = NULL FROM movia.viagem v\n"
        " WHERE o.viagem_id = v.id AND v.criada_por IS NOT NULL;\n"
        "UPDATE movia.fadiga_evento e SET viagem_id = NULL FROM movia.viagem v\n"
        " WHERE e.viagem_id = v.id AND v.criada_por IS NOT NULL;\n"
        "DELETE FROM movia.viagem_trecho t USING movia.viagem v WHERE t.viagem_id = v.id AND v.criada_por IS NOT NULL;\n"
        "DELETE FROM movia.viagem WHERE criada_por IS NOT NULL;\n\n"
        "WITH massa AS (\n"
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
        + ",\n".join([linha_sql(COLUNAS, r) for r in viagens] + [linha_sql_sem_tipo(COLUNAS, r) for r in regulares])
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
        "    observacao = EXCLUDED.observacao, motivo = EXCLUDED.motivo,\n"
        "    excluida_em = NULL, excluida_por = NULL, motivo_exclusao = NULL\n"
        "RETURNING id\n"
        ")\n"
        "DELETE FROM movia.historico h USING massa WHERE h.entidade = 'viagem' AND h.registro_id = massa.id;\n\n"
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
    novas_passadas = sum(1 for r in regulares if r["desloc"] < 0)
    print(
        f"OK: {len(viagens) + len(regulares)} viagens ({len(viagens) - passadas} de hoje, {passadas} de setembro, "
        f"{novas_passadas} regulares passadas e {len(regulares) - novas_passadas} marcadas) "
        f"e {len(trechos)} trechos em {SAIDA.relative_to(ROOT)} ({SAIDA.stat().st_size} bytes)"
    )


# Coberturas da massa (045): o motorista que fez a regular no lugar do padrão. Paulo Barbosa cobriu a volta 046
# de ontem (22:05-23:20) e hoje pega às 07:25: o caso de descanso curto e da freada noturna da Fadiga.
COBERTURAS = {("V-20261006-046", -1): "mot_024"}


def gerar_regulares(dados, setembro):
    """As regulares de D-35 a D-1 e de D+1 a D+7, a partir das 52 regulares de hoje (018c)."""
    dias_do_contrato = {c["id"]: DIAS_DE_OPERACAO[c["dias_operacao"]] for c in dados["contratos"]}
    seg_a_sex = {c["id"] for c in dados["contratos"] if c["dias_operacao"] == "segunda a sexta"}
    linha_por_id = {l["id"]: l for l in dados["linhas"]}
    km_do_cadastro = {v["prefixo"]: v["km_atual"] for v in dados["veiculos"]}
    modelos = [v for v in dados["viagens_hoje"] if v["tipo"] == "regular"]
    numero_do_modelo = {(m["linha_id"], m["turno"], m["sentido"]): numero_de(m["id"]) for m in modelos}

    # Escala padrão (014b): veículo padrão da linha e motorista da 1ª viagem de hoje na linha e turno.
    motorista_padrao = {}
    for v in dados["viagens_hoje"]:
        motorista_padrao.setdefault((v["linha_id"], v["turno"]), v["motorista_id"])

    # Hodômetro: o menor km inicial de hoje por veículo (viagem ou trecho), senão o do cadastro.
    km_de_hoje = {}
    for v in dados["viagens_hoje"]:
        marcas = [(v["veiculo_prefixo"], v["km_inicial"])] + [
            (t["veiculo_prefixo"], t["km_inicial"]) for t in v.get("trechos", [])
        ]
        for prefixo, km in marcas:
            if prefixo and km is not None:
                km_de_hoje[prefixo] = min(km, km_de_hoje.get(prefixo, km))

    # RN-3 e RN-4: setembro ocupa a linha, turno e sentido e o nº no dia.
    ocupado = {(dia, linha, turno, sentido) for dia, linha, turno, sentido, _ in setembro}
    troca_de_numero = {
        (dia, numero): numero_do_modelo[(linha, turno, sentido)]
        for dia, linha, turno, sentido, numero in setembro
    }

    regulares = []
    for desloc in [*PASSADAS, *MARCADAS]:
        dia = DIA_DA_MASSA + timedelta(days=desloc)
        for m in modelos:
            if dia.weekday() not in dias_do_contrato[m["contrato_id"]]:
                continue
            if dia in FERIADOS and m["contrato_id"] in seg_a_sex:
                continue
            if (dia, m["linha_id"], m["turno"], m["sentido"]) in ocupado:
                continue
            chave = f"{m['id']}:{desloc}"
            sorteio = random.Random(chave)
            numero = numero_de(m["id"])
            linha = linha_por_id[m["linha_id"]]
            passada = desloc < 0
            saida = datetime.fromisoformat(m["saida_prevista"]) + timedelta(days=desloc)
            chegada = datetime.fromisoformat(m["chegada_prevista"]) + timedelta(days=desloc)
            regulares.append({
                "id": uuid.uuid5(NAMESPACE_VIAGENS, chave),
                "numero": troca_de_numero.get((dia, numero), numero),
                "desloc": desloc,
                "contrato_id": contrato(m["contrato_id"]),
                "linha_id": uuid.uuid5(NAMESPACE_LINHAS, m["linha_id"]),
                "turno_id": contrato(m["contrato_id"] + ":" + m["turno"]),
                "sentido": m["sentido"],
                "tipo": "regular",
                "status": "concluida" if passada else "programada",
                "saida_prevista": relativo(saida.isoformat()),
                "chegada_prevista": relativo(chegada.isoformat()),
                "saida_real": relativo(saida.isoformat()) if passada else None,
                "chegada_real": relativo(chegada.isoformat()) if passada else None,
                "veiculo_id": uuid.uuid5(NAMESPACE_VEICULOS, linha["veiculo_padrao"]),
                "motorista_id": uuid.uuid5(NAMESPACE_MOTORISTAS, COBERTURAS.get(
                    (m["id"], desloc), motorista_padrao[(m["linha_id"], m["turno"])])),
                "passageiros_previstos": m["passageiros_previstos"],
                "passageiros_embarcados": m["passageiros_previstos"] - sorteio.randint(0, 3) if passada else None,
                "km_previsto": m["km_previsto"],
                "atraso_min": 0,
                # Apoio do hodômetro, fora do SQL.
                "_prefixo": linha["veiculo_padrao"],
                "_saida": saida,
                "_rodado": m["km_previsto"] + sorteio.randint(0, 2) if passada else None,
                "_vazio": sorteio.randint(0, 3),
            })

    # RN-5: para trás por veículo, o km final de uma viagem nunca passa do km inicial da seguinte.
    por_veiculo = {}
    for r in regulares:
        if r["desloc"] < 0:
            por_veiculo.setdefault(r["_prefixo"], []).append(r)
    for prefixo, lista in por_veiculo.items():
        cursor = km_de_hoje.get(prefixo, km_do_cadastro[prefixo])
        for r in sorted(lista, key=lambda r: (r["_saida"], r["numero"]), reverse=True):
            r["km_final"] = cursor - r["_vazio"]
            r["km_inicial"] = r["km_final"] - r["_rodado"]
            cursor = r["km_inicial"]
    return regulares


if __name__ == "__main__":
    main()
