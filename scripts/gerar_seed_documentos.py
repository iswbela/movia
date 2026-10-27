"""
Gera o seed local dos documentos com validade da Homologação a partir de
docs/design/dados-ficticios.json, a massa oficial (demandas 011a e 011b). Rode de novo sempre que
o JSON mudar:

  python scripts/gerar_seed_documentos.py

Saídas, em backend/src/main/resources/db/seed-local/ (os nomes fazem o Flyway rodá-las depois do
seed dos donos):
  - R__veiculos_ficticios_documentos.sql (011a);
  - R__motoristas_ficticios_documentos.sql (011b).

Os documentos entram sem arquivo: os nomes de "arquivo" da massa não viram arquivo. "numero",
"dias_para_vencer" e "situacao" não entram: a situação é calculada na leitura. Antes dos
documentos, o seed cria o catálogo padrão de tipos e faixas para todas as empresas fictícias.

Validades relativas a hoje, como nas ausências (gerar_seed_escala.py): o dia da massa, 06/10/2026, vira
"D" (placeholder ${diaDaMassa}, que os testes fixam no dia da massa) e cada validade entra como
D + (validade - 06/10/2026). Assim a situação dos documentos não muda com o passar dos dias. Os já
gravados ficam como estão (ON CONFLICT DO NOTHING): o documento renovado na tela continua renovado.
"""
import json
import uuid
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_documentos.sql"
SAIDA_MOTORISTAS = ROOT / "backend/src/main/resources/db/seed-local/R__motoristas_ficticios_documentos.sql"

# Mesma empresa do seed R__empresas_ficticias.sql (HML · Homologação).
EMPRESA_HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Mesmo namespace de scripts/gerar_seed_veiculos.py: o prefixo gera o id do veículo.
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")
# Mesmo namespace de scripts/gerar_seed_motoristas.py: o id da massa gera o id do motorista.
NAMESPACE_MOTORISTAS = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")
# Ids estáveis dos documentos: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_DOCUMENTOS = uuid.UUID("a1c5e7d2-4b3f-4e8a-9d6c-0f2b7e5a3c91")

# Nome do tipo na massa (início) -> nome do tipo no catálogo padrão (migração V16).
TIPOS_DE_VEICULO = [
    ("CRLV", "CRLV"),
    ("Seguro APP/RC", "Seguro APP/RC"),
    ("Licença/vistoria de fretamento", "Licença de fretamento"),
    ("Aferição do cronotacógrafo", "Aferição do cronotacógrafo"),
]
TIPOS_DE_MOTORISTA = [
    ("CNH", "CNH"),
    ("Curso de transporte coletivo", "Curso de transporte coletivo"),
    ("Exame toxicológico", "Exame toxicológico"),
]

CATALOGO = (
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
)


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def dias_desde_d(iso):
    """A validade em dias a partir do dia da massa (D)."""
    return str((date.fromisoformat(iso) - DIA_DA_MASSA).days)


def tipo_do_catalogo(nome_na_massa, tipos=TIPOS_DE_VEICULO):
    for inicio, nome in tipos:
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
                validade=dias_desde_d(d["vencimento"]),
            )
        )
    sql = (
        "-- Gerado por scripts/gerar_seed_documentos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Documentos fictícios dos veículos da Homologação, sem arquivo, só no perfil \"local\", com as\n"
        "-- validades relativas ao dia de hoje: ${diaDaMassa}\n\n"
        + CATALOGO +
        f"SELECT set_config('app.empresa_id', '{EMPRESA_HML}', true);\n"
        "INSERT INTO movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)\n"
        f"SELECT d.id::uuid, '{EMPRESA_HML}', 'veiculo', d.veiculo::uuid, t.id, dia.d + d.validade\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linhas)
        + "\n  ) AS d (id, veiculo, tipo, validade)\n"
        "  JOIN movia.tipo_documento t ON t.dono_tipo = 'veiculo' AND t.nome = d.tipo\n"
        "ON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(documentos)} documentos de veículos em {SAIDA.relative_to(ROOT)}")
    motoristas()


def motoristas():
    """Documentos dos motoristas (011b): o "numero" da CNH não entra, porque já está no cadastro."""
    documentos = [d for d in json.loads(DADOS.read_text(encoding="utf-8"))["documentos"] if d["dono_tipo"] == "motorista"]
    linhas = []
    for d in documentos:
        linhas.append(
            "    ({id}, {motorista}, {tipo}, {validade})".format(
                id=texto(uuid.uuid5(NAMESPACE_DOCUMENTOS, d["id"])),
                motorista=texto(uuid.uuid5(NAMESPACE_MOTORISTAS, d["dono_id"])),
                tipo=texto(tipo_do_catalogo(d["tipo"], TIPOS_DE_MOTORISTA)),
                validade=dias_desde_d(d["vencimento"]),
            )
        )
    sql = (
        "-- Gerado por scripts/gerar_seed_documentos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Documentos fictícios dos motoristas da Homologação, sem arquivo, só no perfil \"local\", com as\n"
        "-- validades relativas ao dia de hoje: ${diaDaMassa}\n\n"
        + CATALOGO +
        f"SELECT set_config('app.empresa_id', '{EMPRESA_HML}', true);\n"
        "INSERT INTO movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)\n"
        f"SELECT d.id::uuid, '{EMPRESA_HML}', 'motorista', d.motorista::uuid, t.id, dia.d + d.validade\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linhas)
        + "\n  ) AS d (id, motorista, tipo, validade)\n"
        "  JOIN movia.tipo_documento t ON t.dono_tipo = 'motorista' AND t.nome = d.tipo\n"
        "ON CONFLICT (id) DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA_MOTORISTAS.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(documentos)} documentos de motoristas em {SAIDA_MOTORISTAS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
