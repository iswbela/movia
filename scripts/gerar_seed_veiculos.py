"""
Gera o seed local dos ônibus da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 005). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_veiculos.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios.sql
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios.sql"

# Mesma empresa do seed R__empresas_ficticias.sql (IML · Irmãos Lessa).
EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Ids estáveis: o mesmo prefixo gera sempre o mesmo id.
NAMESPACE = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def main():
    veiculos = json.loads(DADOS.read_text(encoding="utf-8"))["veiculos"]
    linhas = []
    for v in veiculos:
        modelo, _, carroceria = (parte.strip() for parte in v["modelo"].partition(" / "))
        linhas.append(
            "    ({id}, {empresa}, {prefixo}, {placa}, {tipo}, {modelo}, {carroceria}, {ano}, {lugares}, {km}, {ar}, {acess})".format(
                id=texto(uuid.uuid5(NAMESPACE, v["prefixo"])),
                empresa=texto(EMPRESA_IML),
                prefixo=texto(v["prefixo"]),
                placa=texto(v["placa"]),
                tipo=texto(v["tipo"]),
                modelo=texto(modelo),
                carroceria=texto(carroceria or None),
                ano=v["ano_fabricacao"],
                lugares=v["capacidade"],
                km=v["km_atual"] if v.get("km_atual") is not None else "NULL",
                ar="true" if v["ar_condicionado"] else "false",
                acess="true" if v.get("acessibilidade") else "false",
            )
        )
    sql = (
        "-- Gerado por scripts/gerar_seed_veiculos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Ônibus fictícios da Irmãos Lessa, só no perfil \"local\". Inseridos no contexto da empresa (RLS).\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "INSERT INTO movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares, km_atual,\n"
        "                           ar_condicionado, acessibilidade) VALUES\n"
        + ",\n".join(linhas)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(veiculos)} veículos em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
