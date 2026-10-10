"""
Gera o seed local da manutenção da Irmãos Lessa (ordens de serviço e plano preventivo) a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 024). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_manutencao.py

Saída: backend/src/main/resources/db/seed-local/R__veiculos_ficticios_manutencao.sql. O nome faz o
Flyway rodá-lo depois do seed dos veículos, que as OS e o plano referenciam (um "R__manutencao_..."
rodaria antes, em ordem alfabética, e falharia num banco novo).

Datas relativas a hoje (plano acelerado, seção 4; RN-8 da 024): o dia da massa, 06/10/2026, vira "D",
o dia de hoje em America/Sao_Paulo, e cada data entra como D + (data - 06/10/2026), com as horas da
massa. Assim "parado há X h" e "faltam N dias" ficam estáveis. Os testes fixam D com a configuração
movia.dia_da_massa. O placeholder ${flyway:timestamp} faz o Flyway reaplicar o seed a cada subida
(upsert pelo id).

Entram as 9 ordens de serviço (com os custos, 024b RN-18), os 88 itens do plano e a ligação das OS
preventivas com os itens do plano (024b RN-18, [HIPÓTESE]: a massa só tem a origem em texto). Próximo, "faltam" e situação do plano não
entram: são calculados na leitura (RN-2); faltam_km e situacao da massa servem só para conferir.
"""
import json
import uuid
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__veiculos_ficticios_manutencao.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")  # gerar_seed_veiculos.py
NAMESPACE_MANUTENCAO = uuid.UUID("5f0b7d3a-2c4e-4a1b-8d6f-9e3c1a7b2d48")
TERCEIRIZADA = "Terceirizada — "

COLUNAS_OS = [
    ("id", "uuid"),
    ("numero", "integer"),
    ("veiculo_id", "uuid"),
    ("tipo", "text"),
    ("status", "text"),
    ("origem", "text"),
    ("descricao", "text"),
    ("oficina_tipo", "text"),
    ("oficina_nome", "text"),
    ("responsavel", "text"),
    ("abertura", "interval"),
    ("previsao", "interval"),
    ("conclusao", "interval"),
    ("impede_rodar", "boolean"),
    ("retrabalho", "boolean"),
    ("observacao", "text"),
    ("motivo_cancelamento", "text"),
    ("custo_pecas", "numeric"),
    ("custo_mao_obra", "numeric"),
]

# OS preventiva -> itens do plano do mesmo ônibus que ela atende (024b RN-18).
LIGACOES = {
    "OS-0238": ["Revisão de freios", "Lubrificação geral"],
    "OS-0240": ["Troca de óleo do motor e filtros"],
    "OS-0230": ["Lubrificação geral"],
}

COLUNAS_LIGACAO = [
    ("ordem_servico_id", "uuid"),
    ("plano_preventivo_id", "uuid"),
    ("veiculo_id", "uuid"),
]

COLUNAS_PLANO = [
    ("id", "uuid"),
    ("veiculo_id", "uuid"),
    ("item", "text"),
    ("intervalo_km", "integer"),
    ("intervalo_dias", "integer"),
    ("ultimo_km", "integer"),
    ("ultima_data", "integer"),
]


def valor(v, tipo):
    if v is None:
        return f"NULL::{tipo}"
    if tipo == "boolean":
        return "true" if v else "false"
    if tipo in ("integer", "smallint"):
        return f"{v}::{tipo}"
    if tipo == "numeric":
        return f"{v:.2f}::numeric"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def linha_sql(colunas, registro):
    return "    (" + ", ".join(valor(registro.get(c), t) for c, t in colunas) + ")"


def relativo(instante):
    """'2026-10-06T05:40' vira o intervalo '0 days 05:40' a partir de D (0h)."""
    if instante is None:
        return None
    t = datetime.fromisoformat(instante)
    return f"{(t.date() - DIA_DA_MASSA).days} days {t.strftime('%H:%M')}"


def deslocamento(dia):
    """'2026-06-05' vira -123: dias em relação a D."""
    return None if dia is None else (date.fromisoformat(dia) - DIA_DA_MASSA).days


def veiculo(prefixo):
    return uuid.uuid5(NAMESPACE_VEICULOS, prefixo)


def oficina(texto):
    if texto == "Própria":
        return "propria", None
    if texto.startswith(TERCEIRIZADA):
        return "terceirizada", texto[len(TERCEIRIZADA):]
    raise ValueError(f"Oficina desconhecida: {texto}")


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    ordens = []
    for o in dados["ordens_servico"]:
        tipo_oficina, nome_oficina = oficina(o["oficina"])
        ordens.append({
            "id": uuid.uuid5(NAMESPACE_MANUTENCAO, o["id"]),
            "numero": int(o["id"].split("-")[1]),
            "veiculo_id": veiculo(o["veiculo_prefixo"]),
            "tipo": o["tipo"],
            "status": o["status"],
            "origem": o["origem"],
            "descricao": o["descricao"],
            "oficina_tipo": tipo_oficina,
            "oficina_nome": nome_oficina,
            "responsavel": o["responsavel"],
            "abertura": relativo(o["abertura"]),
            "previsao": relativo(o["previsao"]),
            "conclusao": relativo(o["conclusao"]),
            "impede_rodar": o["impede_rodar"],
            "retrabalho": o["retrabalho"],
            "observacao": o.get("observacao"),
            "motivo_cancelamento": o.get("motivo_cancelamento"),
            "custo_pecas": o.get("custo_pecas"),
            "custo_mao_obra": o.get("custo_mao_obra"),
        })
    planos = []
    for p in dados["planos_preventiva"]:
        planos.append({
            "id": uuid.uuid5(NAMESPACE_MANUTENCAO, p["veiculo_prefixo"] + ":" + p["item"]),
            "veiculo_id": veiculo(p["veiculo_prefixo"]),
            "item": p["item"],
            "intervalo_km": p.get("intervalo_km"),
            "intervalo_dias": p.get("intervalo_dias"),
            "ultimo_km": p.get("ultimo_km"),
            "ultima_data": deslocamento(p.get("ultima_data")),
        })

    itens_por_chave = {(p["veiculo_prefixo"], p["item"]) for p in dados["planos_preventiva"]}
    ligacoes = []
    for o in dados["ordens_servico"]:
        for item in LIGACOES.get(o["id"], []):
            if o["tipo"] != "preventiva" or (o["veiculo_prefixo"], item) not in itens_por_chave:
                raise ValueError(f"Ligação inválida: {o['id']} -> {item}")
            ligacoes.append({
                "ordem_servico_id": uuid.uuid5(NAMESPACE_MANUTENCAO, o["id"]),
                "plano_preventivo_id": uuid.uuid5(NAMESPACE_MANUTENCAO, o["veiculo_prefixo"] + ":" + item),
                "veiculo_id": veiculo(o["veiculo_prefixo"]),
            })

    dia_d = (
        "coalesce(nullif(current_setting('movia.dia_da_massa', true), '')::date,\n"
        "                       (now() AT TIME ZONE 'America/Sao_Paulo')::date)"
    )

    def instante(coluna):
        return f"(dia.d + v.{coluna}) AT TIME ZONE 'America/Sao_Paulo'"

    nomes_os = ", ".join(c for c, _ in COLUNAS_OS)
    nomes_plano = ", ".join(c for c, _ in COLUNAS_PLANO)
    nomes_ligacao = ", ".join(c for c, _ in COLUNAS_LIGACAO)
    sql = (
        "-- Gerado por scripts/gerar_seed_manutencao.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- OS e plano preventivo fictícios da Irmãos Lessa, só no perfil \"local\" (024), com as datas relativas ao dia de hoje.\n"
        "-- Reaplicado a cada subida, para acompanhar o dia: ${flyway:timestamp}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao, oficina_tipo,\n"
        "                                 oficina_nome, responsavel, abertura, previsao, conclusao, impede_rodar,\n"
        "                                 retrabalho, observacao, motivo_cancelamento, custo_pecas, custo_mao_obra)\n"
        f"SELECT v.id, '{EMPRESA_IML}', v.numero, v.veiculo_id, v.tipo, v.status, v.origem, v.descricao, v.oficina_tipo,\n"
        f"       v.oficina_nome, v.responsavel, {instante('abertura')},\n"
        f"       {instante('previsao')}, {instante('conclusao')},\n"
        "       v.impede_rodar, v.retrabalho, v.observacao, v.motivo_cancelamento, v.custo_pecas, v.custo_mao_obra\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS_OS, r) for r in ordens)
        + f"\n  ) AS v ({nomes_os})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    numero = EXCLUDED.numero, veiculo_id = EXCLUDED.veiculo_id, tipo = EXCLUDED.tipo, status = EXCLUDED.status,\n"
        "    origem = EXCLUDED.origem, descricao = EXCLUDED.descricao, oficina_tipo = EXCLUDED.oficina_tipo,\n"
        "    oficina_nome = EXCLUDED.oficina_nome, responsavel = EXCLUDED.responsavel, abertura = EXCLUDED.abertura,\n"
        "    previsao = EXCLUDED.previsao, conclusao = EXCLUDED.conclusao, impede_rodar = EXCLUDED.impede_rodar,\n"
        "    retrabalho = EXCLUDED.retrabalho, observacao = EXCLUDED.observacao,\n"
        "    motivo_cancelamento = EXCLUDED.motivo_cancelamento, custo_pecas = EXCLUDED.custo_pecas,\n"
        "    custo_mao_obra = EXCLUDED.custo_mao_obra, km_conclusao = NULL, reaberta_em = NULL, parado_desde = NULL;\n\n"
        "INSERT INTO movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, intervalo_dias, ultimo_km,\n"
        "                                    ultima_data)\n"
        f"SELECT v.id, '{EMPRESA_IML}', v.veiculo_id, v.item, v.intervalo_km, v.intervalo_dias, v.ultimo_km,\n"
        "       dia.d + v.ultima_data\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS_PLANO, r) for r in planos)
        + f"\n  ) AS v ({nomes_plano})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    veiculo_id = EXCLUDED.veiculo_id, item = EXCLUDED.item, intervalo_km = EXCLUDED.intervalo_km,\n"
        "    intervalo_dias = EXCLUDED.intervalo_dias, ultimo_km = EXCLUDED.ultimo_km, ultima_data = EXCLUDED.ultima_data;\n\n"
        f"INSERT INTO movia.ordem_servico_plano (empresa_id, {nomes_ligacao})\n"
        f"SELECT '{EMPRESA_IML}', {', '.join('v.' + c for c, _ in COLUNAS_LIGACAO)}\n"
        "  FROM (VALUES\n"
        + ",\n".join(linha_sql(COLUNAS_LIGACAO, r) for r in ligacoes)
        + f"\n  ) AS v ({nomes_ligacao})\n"
        "ON CONFLICT DO NOTHING;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(ordens)} OS, {len(planos)} itens de plano e {len(ligacoes)} ligações em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
