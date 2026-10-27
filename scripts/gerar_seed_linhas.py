"""
Gera o seed local das linhas, dos pontos de embarque e da escala padrão da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 014b). Rode de novo sempre que o JSON
mudar:

  python scripts/gerar_seed_linhas.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios_linhas_e_escala.sql. O nome faz
o Flyway rodá-lo depois dos seeds de contratos, veículos e motoristas, que a escala padrão referencia.

Escala padrão [HIPÓTESE, RN-5 da 014b]: a massa não a traz. O veículo padrão é o da linha, e o
motorista padrão de cada linha e turno é o das viagens de hoje da massa (um por linha e turno).

Molde (demanda 014d, RN-23): os horários de cada linha e turno vêm das 52 viagens regulares de hoje da
massa (a extra fica de fora): o sentido e a saída. Os dias de cada horário vêm dos dias de operação do
contrato, como na 018c (RN-1). "Vale de" é o início do contrato e "Vale até" fica vazio.
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_linhas_e_escala.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")  # gerar_seed_veiculos.py
NAMESPACE_MOTORISTAS = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")  # gerar_seed_motoristas.py
NAMESPACE_LINHAS = uuid.UUID("e2b8d4f6-1a3c-4b5d-9e7f-0c2a4b6d8e1f")


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


# Dias de operação do contrato → dias da semana do horário, em 7 bits (segunda = 1 ... domingo = 64, V71).
DIAS_DO_CONTRATO = {"todos os dias": 127, "segunda a sábado": 63, "segunda a sexta": 31}


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    linhas_massa = dados["linhas"]
    contratos = {c["id"]: c for c in dados["contratos"]}
    horarios_massa = {}
    for v in dados["viagens_hoje"]:
        if v["tipo"] != "regular":
            continue
        chave = (v["linha_id"], v["turno"], v["sentido"])
        if chave in horarios_massa:
            raise SystemExit(f"Horário repetido na massa: {chave}")
        horarios_massa[chave] = v["saida_prevista"][11:16]
    motorista_do_turno = {}
    for v in dados["viagens_hoje"]:
        chave = (v["linha_id"], v["turno"])
        motorista_do_turno.setdefault(chave, v["motorista_id"])

    linhas, pontos, escalas, horarios = [], [], [], []
    for l in linhas_massa:
        linha_id = uuid.uuid5(NAMESPACE_LINHAS, l["id"])
        contrato = contratos[l["contrato_id"]]
        linhas.append(
            "    ('{id}', '{empresa}', '{contrato}', {codigo}, {nome}, {km}, {duracao}, DATE '{vale_de}')".format(
                id=linha_id,
                empresa=EMPRESA_IML,
                contrato=uuid.uuid5(NAMESPACE_CONTRATOS, l["contrato_id"]),
                codigo=texto(l["codigo"]),
                nome=texto(l["nome"]),
                km=l["km_por_viagem"],
                duracao=l["duracao_min"],
                vale_de=contrato["vigencia_inicio"],
            )
        )
        for p in sorted((p for p in dados["pontos_embarque"] if p["linha_id"] == l["id"]), key=lambda p: p["ordem"]):
            pontos.append(
                "    ('{id}', '{empresa}', '{linha}', {ordem}, {nome}, {minutos}, {lat}, {lng})".format(
                    id=uuid.uuid5(NAMESPACE_LINHAS, p["id"]),
                    empresa=EMPRESA_IML,
                    linha=linha_id,
                    ordem=p["ordem"],
                    nome=texto(p["nome"]),
                    minutos=p["minutos_antes_chegada"],
                    lat=p["lat"],
                    lng=p["lng"],
                )
            )
        for turno in l["turnos"]:
            motorista = motorista_do_turno.get((l["id"], turno))
            escalas.append(
                "    ('{id}', '{empresa}', '{linha}', '{turno}', {veiculo}, {motorista})".format(
                    id=uuid.uuid5(NAMESPACE_LINHAS, l["id"] + ":" + turno),
                    empresa=EMPRESA_IML,
                    linha=linha_id,
                    turno=uuid.uuid5(NAMESPACE_CONTRATOS, l["contrato_id"] + ":" + turno),
                    veiculo=texto(uuid.uuid5(NAMESPACE_VEICULOS, l["veiculo_padrao"])) if l.get("veiculo_padrao") else "NULL",
                    motorista=texto(uuid.uuid5(NAMESPACE_MOTORISTAS, motorista)) if motorista else "NULL",
                )
            )
            for sentido in ("ida", "volta"):
                saida = horarios_massa.get((l["id"], turno, sentido))
                if saida is None:
                    continue
                horarios.append(
                    "    ('{id}', '{empresa}', '{linha}', '{turno}', '{sentido}', TIME '{saida}', {dias})".format(
                        id=uuid.uuid5(NAMESPACE_LINHAS, l["id"] + ":" + turno + ":" + sentido),
                        empresa=EMPRESA_IML,
                        linha=linha_id,
                        turno=uuid.uuid5(NAMESPACE_CONTRATOS, l["contrato_id"] + ":" + turno),
                        sentido=sentido,
                        saida=saida,
                        dias=DIAS_DO_CONTRATO[contrato["dias_operacao"]],
                    )
                )

    sql = (
        "-- Gerado por scripts/gerar_seed_linhas.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Linhas, pontos de embarque, escala padrão e horários fictícios da Irmãos Lessa, só no perfil \"local\"\n"
        "-- (014b e 014d).\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.linha (id, empresa_id, contrato_id, codigo, nome, km_por_viagem, duracao_min, vale_de) VALUES\n"
        + ",\n".join(linhas)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "INSERT INTO movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada, latitude,\n"
        "                                  longitude) VALUES\n"
        + ",\n".join(pontos)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "INSERT INTO movia.escala_padrao (id, empresa_id, linha_id, turno_id, veiculo_id, motorista_id) VALUES\n"
        + ",\n".join(escalas)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "INSERT INTO movia.linha_horario (id, empresa_id, linha_id, turno_id, sentido, saida, dias) VALUES\n"
        + ",\n".join(horarios)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(
        f"OK: {len(linhas)} linhas, {len(pontos)} pontos, {len(escalas)} escalas padrão e {len(horarios)} horários"
        f" em {SAIDA.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
