"""
Gera o seed local dos motoristas da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a
massa oficial (demanda 013a). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_motoristas.py

Saída: backend/src/main/resources/db/seed-local/R__motoristas_ficticios.sql

A massa só tem CPF e CNH mascarados. Os números completos são inventados de forma determinística,
sem sorteio, e não pertencem a ninguém:
- CPF: 3 primeiros dígitos = número do id (mot_009 -> 009); 6 do meio = os visíveis na massa
  (***.339.907-** -> 339907); 2 últimos = dígitos verificadores calculados.
- CNH: 7 primeiros dígitos = número do id (mot_009 -> 0000009); 4 últimos = os visíveis na massa.
Status, observação, validades, EAR e jornada não entram: são da escala e dos documentos.
"""
import json
import re
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__motoristas_ficticios.sql"

# Mesma empresa do seed R__empresas_ficticias.sql (IML · Irmãos Lessa).
EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Ids estáveis: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def digitos_verificadores(nove):
    """Os dois dígitos verificadores do CPF para os 9 primeiros dígitos."""
    numeros = [int(c) for c in nove]
    for peso_inicial in (10, 11):
        soma = sum(n * p for n, p in zip(numeros, range(peso_inicial, 1, -1)))
        resto = soma % 11
        numeros.append(0 if resto < 2 else 11 - resto)
    return "".join(str(n) for n in numeros[9:])


def numero_do_id(id_massa):
    return int(re.fullmatch(r"mot_(\d+)", id_massa).group(1))


def cpf_ficticio(motorista):
    meio = re.fullmatch(r"\*\*\*\.(\d{3})\.(\d{3})-\*\*", motorista["cpf"])
    nove = f"{numero_do_id(motorista['id']):03d}" + meio.group(1) + meio.group(2)
    return nove + digitos_verificadores(nove)


def cnh_ficticia(motorista):
    final = re.fullmatch(r"\*{7}(\d{4})", motorista["cnh"]["numero"]).group(1)
    return f"{numero_do_id(motorista['id']):07d}" + final


def main():
    motoristas = json.loads(DADOS.read_text(encoding="utf-8"))["motoristas"]
    linhas, cpfs, cnhs = [], set(), set()
    for m in motoristas:
        cpf, cnh = cpf_ficticio(m), cnh_ficticia(m)
        assert len(set(cpf)) > 1, f"CPF com todos os dígitos iguais: {m['id']}"
        cpfs.add(cpf)
        cnhs.add(cnh)
        linhas.append(
            "    ({id}, {empresa}, {nome}, {cpf}, {telefone}, {cnh}, {categoria}, {admissao})".format(
                id=texto(uuid.uuid5(NAMESPACE, m["id"])),
                empresa=texto(EMPRESA_IML),
                nome=texto(m["nome"]),
                cpf=texto(cpf),
                telefone=texto(re.sub(r"\D", "", m["telefone"])),
                cnh=texto(cnh),
                categoria=texto(m["cnh"]["categoria"]),
                admissao=texto(m.get("admissao")),
            )
        )
    assert len(cpfs) == len(motoristas), "CPF repetido no seed"
    assert len(cnhs) == len(motoristas), "CNH repetida no seed"
    sql = (
        "-- Gerado por scripts/gerar_seed_motoristas.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Motoristas fictícios da Irmãos Lessa, só no perfil \"local\". Inseridos no contexto da empresa (RLS).\n"
        "-- CPF e CNH inventados de forma determinística (veja o script); não pertencem a ninguém.\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "INSERT INTO movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria, admissao) VALUES\n"
        + ",\n".join(linhas)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(motoristas)} motoristas em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
