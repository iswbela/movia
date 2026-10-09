"""
Gera o seed local dos passageiros da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 022). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_passageiros.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios_linhas_e_escala_passageiros.sql.
O nome faz o Flyway rodá-lo depois do seed das linhas, que ele referencia.

Pela LGPD (RN-2 da 022), só o nome, a matrícula do cliente, a linha, o turno e o ponto.
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_linhas_e_escala_passageiros.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_LINHAS = uuid.UUID("e2b8d4f6-1a3c-4b5d-9e7f-0c2a4b6d8e1f")  # gerar_seed_linhas.py
NAMESPACE_PASSAGEIROS = uuid.UUID("9a4c2e7d-3b1f-4d8a-a6e5-1f0b3c5d7e92")


def texto(valor):
    return "'" + str(valor).replace("'", "''") + "'"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    contrato_da_linha = {l["id"]: l["contrato_id"] for l in dados["linhas"]}
    pontos = {p["id"]: p for p in dados["pontos_embarque"]}

    passageiros = []
    for p in dados["passageiros"]:
        ponto = pontos[p["ponto_id"]]
        assert ponto["linha_id"] == p["linha_id"], p["id"]
        passageiros.append(
            "    ('{id}', '{empresa}', '{cliente}', '{linha}', '{turno}', '{ponto}', {nome}, {matricula}, {ativo})".format(
                id=uuid.uuid5(NAMESPACE_PASSAGEIROS, p["id"]),
                empresa=EMPRESA_IML,
                cliente=uuid.uuid5(NAMESPACE_CONTRATOS, p["cliente_id"]),
                linha=uuid.uuid5(NAMESPACE_LINHAS, p["linha_id"]),
                turno=uuid.uuid5(NAMESPACE_CONTRATOS, contrato_da_linha[p["linha_id"]] + ":" + p["turno"]),
                ponto=uuid.uuid5(NAMESPACE_LINHAS, p["ponto_id"]),
                nome=texto(p["nome"]),
                matricula=texto(p["matricula"]),
                ativo="true" if p["ativo"] else "false",
            )
        )

    sql = (
        "-- Gerado por scripts/gerar_seed_passageiros.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Passageiros fictícios da Irmãos Lessa, só no perfil \"local\" (022).\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.passageiro (id, empresa_id, cliente_id, linha_id, turno_id, ponto_id, nome, matricula,\n"
        "                              ativo) VALUES\n"
        + ",\n".join(passageiros)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(passageiros)} passageiros em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
