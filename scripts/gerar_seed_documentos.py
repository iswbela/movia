"""
Gera o seed local dos documentos com validade da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 011a). Rode de novo sempre que o JSON
mudar:

  python scripts/gerar_seed_documentos.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios_documentos.sql
(o nome faz o Flyway rodá-lo depois do seed dos veículos).

Os documentos entram sem arquivo: os nomes de "arquivo" da massa não viram arquivo. "numero",
"dias_para_vencer" e "situacao" não entram: a situação é calculada na leitura. Antes dos
documentos, o seed cria o catálogo padrão de tipos e faixas para todas as empresas fictícias.
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_documentos.sql"

# Mesma empresa do seed R__empresas_ficticias.sql (IML · Irmãos Lessa).
EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Mesmo namespace de scripts/gerar_seed_veiculos.py: o prefixo gera o id do veículo.
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")
# Ids estáveis dos documentos: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_DOCUMENTOS = uuid.UUID("a1c5e7d2-4b3f-4e8a-9d6c-0f2b7e5a3c91")

# Nome do tipo na massa (início) -> nome do tipo no catálogo padrão (migração V16).
TIPOS_DE_VEICULO = [
    ("CRLV", "CRLV"),
    ("Seguro APP/RC", "Seguro APP/RC"),
    ("Licença/vistoria de fretamento", "Licença de fretamento"),
    ("Aferição do cronotacógrafo", "Aferição do cronotacógrafo"),
]


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def tipo_do_catalogo(nome_na_massa):
    for inicio, nome in TIPOS_DE_VEICULO:
        if nome_na_massa.startswith(inicio):
            return nome
    raise ValueError(f"Tipo de documento sem correspondência no catálogo: {nome_na_massa}")


def main():
    documentos = [d for d in json.loads(DADOS.read_text(encoding="utf-8"))["documentos"] if d["dono_tipo"] == "veiculo"]
    linhas = []
    for d in documentos:
        linhas.append(
            "    ({id}, {veiculo}, {tipo}, {validade})".format(
                id=texto(uuid.uuid5(NAMESPACE_DOCUMENTOS, d["id"])),
                veiculo=texto(uuid.uuid5(NAMESPACE_VEICULOS, d["dono_id"])),
                tipo=texto(tipo_do_catalogo(d["tipo"])),
                validade=texto(d["vencimento"]),
            )
        )
    sql = (
        "-- Gerado por scripts/gerar_seed_documentos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Documentos fictícios dos veículos da Irmãos Lessa, sem arquivo, só no perfil \"local\".\n\n"
        "-- Catálogo padrão de tipos e faixas para todas as empresas fictícias (as do seed são criadas\n"
        "-- depois da migração V16, que só alcança as empresas que já existiam).\n"
        "DO $$\n"
        "DECLARE\n"
        "    e record;\n"
        "BEGIN\n"
        "    FOR e IN SELECT id FROM movia.listar_empresas() LOOP\n"
        "        PERFORM movia.criar_catalogo_de_documentos(e.id);\n"
        "    END LOOP;\n"
        "END\n"
        "$$;\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n"
        "INSERT INTO movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)\n"
        f"SELECT d.id::uuid, '{EMPRESA_IML}', 'veiculo', d.veiculo::uuid, t.id, d.validade::date\n"
        "  FROM (VALUES\n"
        + ",\n".join(linhas)
        + "\n  ) AS d (id, veiculo, tipo, validade)\n"
        "  JOIN movia.tipo_documento t ON t.dono_tipo = 'veiculo' AND t.nome = d.tipo\n"
        "ON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(documentos)} documentos de veículos em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
