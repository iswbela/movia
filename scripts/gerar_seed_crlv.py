"""
Gera o RENAVAM e o chassi fictícios dos veículos da Irmãos Lessa (demanda 011c, RN-15). A massa
oficial (docs/design/dados-ficticios.json) não tem esses dados e não muda. Rode de novo sempre que
os veículos da massa mudarem:

  python scripts/gerar_seed_crlv.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios_crlv.sql (o nome faz o Flyway
rodá-lo depois do seed dos veículos).

Regra, com o prefixo de 4 dígitos (1009 no exemplo):
  - RENAVAM: 6 zeros + o prefixo + o dígito verificador calculado (00000010090);
  - chassi: 9MV + SEED + 6 zeros + o prefixo (9MVSEED0000001009). O "SEED" deixa claro que é inventado.
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_crlv.sql"

# Mesma empresa e mesmo namespace de scripts/gerar_seed_veiculos.py: o prefixo gera o id do veículo.
EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")
PESOS = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2]


def verificador(dez):
    soma = sum(int(d) * p for d, p in zip(dez, PESOS))
    resto = (soma * 10) % 11
    return 0 if resto == 10 else resto


def renavam(prefixo):
    dez = "000000" + prefixo.zfill(4)
    return dez + str(verificador(dez))


def chassi(prefixo):
    return "9MVSEED000000" + prefixo.zfill(4)


def main():
    veiculos = json.loads(DADOS.read_text(encoding="utf-8"))["veiculos"]
    linhas = []
    for v in veiculos:
        linhas.append(
            "    ('{id}'::uuid, '{renavam}', '{chassi}')".format(
                id=uuid.uuid5(NAMESPACE_VEICULOS, v["prefixo"]),
                renavam=renavam(v["prefixo"]),
                chassi=chassi(v["prefixo"]),
            )
        )
    sql = (
        "-- Gerado por scripts/gerar_seed_crlv.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- RENAVAM e chassi fictícios dos veículos da Irmãos Lessa, só no perfil \"local\" (011c).\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "UPDATE movia.veiculo v\n"
        "   SET renavam = c.renavam, chassi = c.chassi\n"
        "  FROM (VALUES\n"
        + ",\n".join(linhas)
        + "\n  ) AS c (id, renavam, chassi)\n"
        " WHERE v.id = c.id;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(veiculos)} veículos em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
