"""
Gera o seed local das medições da Irmãos Lessa a partir de docs/design/dados-ficticios.json, a massa
oficial (demanda 026). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_medicoes.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_medicoes.sql. O nome faz o Flyway
rodá-lo depois do seed das viagens (R__viagens_ficticias.sql): cada falha aponta para a viagem da 018a com
o mesmo id da massa (uuid5), e as 18 já estão lá. Os contratos vêm do seed da 014a.

Os totais, os itens e as glosas entram gravados, como na massa, e não são recalculados a partir das viagens
(RN-2). A pontualidade não é gravada: a aplicação a calcula na leitura (RN-3).

Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o dia de hoje
em America/Sao_Paulo. A competência é o mês anterior ao de D, e o evento do histórico entra como D +
(data - 06/10/2026), com a hora da massa (D-5 às 08:00). D é o placeholder ${diaDaMassa} (018b, RN-18),
que os testes fixam no dia da massa. Como o Flyway calcula o checksum depois de trocar o placeholder, o
seed só é reaplicado quando o conteúdo muda ou na primeira subida de um dia novo (upsert pelo id).

Reaplicar o seed devolve as medições ao estado da massa (026b): versão 1, sem prévia conferida, sem envio,
sem abono, e o histórico só com os eventos da massa. Assim o fluxo 4 pode ser repetido na demonstração.
A 026c faz o mesmo com o que ela grava: sem aprovação, contestação nem NF registradas no Movia (a NF da
massa volta, com o vencimento da conta a receber dela), as contas a receber lançadas pelas medições do seed
são apagadas (a CR-1285 do fluxo 4) e a conta da NF da massa (CR-1284) fica ligada à sua medição. O seed das
contas (R__empresas_ficticias_contratos_contas.sql) roda antes deste e não mexe na ligação.
Cada item de glosa leva o tipo de falha a que se refere (026b, RN-6), tirado da descrição da massa.
"""
import json
import uuid
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__viagens_ficticias_medicoes.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_CONTRATOS = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")  # gerar_seed_contratos.py
NAMESPACE_VIAGENS = uuid.UUID("9a4c2e81-7b3d-4f05-8c6e-1d2f3a4b5c67")  # gerar_seed_viagens.py
NAMESPACE_MEDICOES = uuid.UUID("2c6e8a1f-4b3d-4e5a-9f7c-8d1b0a2e3c46")
NAMESPACE_CONTAS = uuid.UUID("5e1d7c3a-9b2f-4a68-8d0e-3c4b6a1f2e97")  # gerar_seed_contas.py

COLUNAS = [
    ("id", "uuid"),
    ("contrato_id", "uuid"),
    ("status", "text"),
    ("nota_fiscal", "text"),
    ("dias_operacao", "integer"),
    ("km_em_linha", "integer"),
    ("viagens_previstas", "integer"),
    ("viagens_realizadas", "integer"),
    ("viagens_nao_realizadas", "integer"),
    ("viagens_extras", "integer"),
    ("atrasos_acima_tolerancia", "integer"),
    ("valor_total", "numeric"),
    ("nf_numero", "integer"),
    ("nf_vencimento", "integer"),
]

COLUNAS_ITEM = [
    ("id", "uuid"),
    ("medicao_id", "uuid"),
    ("ordem", "integer"),
    ("descricao", "text"),
    ("valor", "numeric"),
    ("tipo_glosa", "text"),
]

COLUNAS_FALHA = [
    ("id", "uuid"),
    ("medicao_id", "uuid"),
    ("viagem_id", "uuid"),
    ("tipo", "text"),
    ("atraso_min", "integer"),
    ("motivo", "text"),
    ("glosa", "numeric"),
    ("abonavel", "boolean"),
]

COLUNAS_EVENTO = [
    ("id", "uuid"),
    ("medicao_id", "uuid"),
    ("quando", "interval"),
    ("quem", "text"),
    ("o_que", "text"),
]


def valor(v, tipo):
    if v is None:
        return f"NULL::{tipo}"
    if isinstance(v, bool):
        return f"{'true' if v else 'false'}::{tipo}"
    if isinstance(v, float):
        v = f"{v:.2f}"
    return "'" + str(v).replace("'", "''") + f"'::{tipo}"


def relativo(instante):
    """'2026-10-01T08:00' vira o intervalo '-5 days 08:00' a partir de D (0h)."""
    t = datetime.fromisoformat(instante)
    return f"{(t.date() - DIA_DA_MASSA).days} days {t.strftime('%H:%M')}"


def tipo_glosa(descricao):
    """'Glosa — 4 viagens não realizadas × ...' é nao_realizada; 'Glosa — 7 atrasos ...' é atraso."""
    if not descricao.startswith("Glosa"):
        return None
    if "não realizada" in descricao:
        return "nao_realizada"
    if "atraso" in descricao:
        return "atraso"
    raise ValueError(f"Glosa sem tipo conhecido: {descricao}")


def linha_sql(colunas, registro):
    return "    (" + ", ".join(valor(registro.get(c), t) for c, t in colunas) + ")"


def numero_da_nf(nota_fiscal):
    """'NF 1.284' vira 1284 (026c, RN-4); sem NF, None."""
    if not nota_fiscal:
        return None
    return int(nota_fiscal.removeprefix("NF ").replace(".", ""))


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    contas = {c["id"]: c for c in dados["contas_receber"]}
    medicoes, itens, falhas, eventos, ligacoes = [], [], [], [], []
    for m in dados["medicoes"]:
        medicao_id = uuid.uuid5(NAMESPACE_MEDICOES, m["id"])
        nf = numero_da_nf(m["nota_fiscal"])
        conta = contas.get(f"CR-{nf}") if nf else None
        if nf and not conta:
            raise ValueError(f"A {m['nota_fiscal']} da {m['id']} não tem a conta a receber CR-{nf} na massa")
        if conta:
            ligacoes.append((uuid.uuid5(NAMESPACE_CONTAS, conta["id"]), medicao_id))
        medicoes.append({
            "id": medicao_id,
            "contrato_id": uuid.uuid5(NAMESPACE_CONTRATOS, m["contrato_id"]),
            "status": m["status"],
            "nota_fiscal": m["nota_fiscal"],
            "dias_operacao": m["dias_operacao"],
            "km_em_linha": m["km_em_linha"],
            "viagens_previstas": m["viagens_previstas"],
            "viagens_realizadas": m["viagens_realizadas"],
            "viagens_nao_realizadas": m["viagens_nao_realizadas"],
            "viagens_extras": m["viagens_extras"],
            "atrasos_acima_tolerancia": m["atrasos_acima_tolerancia"],
            "valor_total": float(m["valor_total"]),
            "nf_numero": nf,
            # O vencimento da NF é o da conta a receber dela, em dias a partir de D.
            "nf_vencimento": (date.fromisoformat(conta["vencimento"]) - DIA_DA_MASSA).days if conta else None,
        })
        for ordem, i in enumerate(m["itens"], start=1):
            itens.append({
                "id": uuid.uuid5(NAMESPACE_MEDICOES, f"{m['id']}:item:{ordem}"),
                "medicao_id": medicao_id,
                "ordem": ordem,
                "descricao": i["descricao"],
                "valor": float(i["valor"]),
                "tipo_glosa": tipo_glosa(i["descricao"]),
            })
        for f in m["falhas"]:
            falhas.append({
                "id": uuid.uuid5(NAMESPACE_MEDICOES, f"{m['id']}:falha:{f['viagem_id']}"),
                "medicao_id": medicao_id,
                "viagem_id": uuid.uuid5(NAMESPACE_VIAGENS, f["viagem_id"]),
                "tipo": f["tipo"],
                "atraso_min": f.get("atraso_min"),
                "motivo": f["motivo"],
                "glosa": float(f["glosa"]),
                "abonavel": bool(f["abonavel"]),
            })
        for ordem, e in enumerate(m["historico"], start=1):
            eventos.append({
                "id": uuid.uuid5(NAMESPACE_MEDICOES, f"{m['id']}:evento:{ordem}"),
                "medicao_id": medicao_id,
                "quando": relativo(e["quando"]),
                "quem": e["quem"],
                "o_que": e["o_que"],
            })

    dia_d = (
        "'${diaDaMassa}'::date"
    )

    def nomes(colunas):
        return ", ".join(c for c, _ in colunas)

    def valores(colunas, registros):
        return ",\n".join(linha_sql(colunas, r) for r in registros)

    sql = (
        "-- Gerado por scripts/gerar_seed_medicoes.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Medições fictícias da Irmãos Lessa, só no perfil \"local\" (026): totais gravados como na massa (RN-2),\n"
        "-- competência no mês anterior ao de hoje e o histórico relativo ao dia de hoje.\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.medicao (id, empresa_id, contrato_id, competencia, status, nota_fiscal, dias_operacao,\n"
        "                           km_em_linha, viagens_previstas, viagens_realizadas, viagens_nao_realizadas,\n"
        "                           viagens_extras, atrasos_acima_tolerancia, valor_total, nf_numero, nf_vencimento)\n"
        f"SELECT m.id, '{EMPRESA_IML}', m.contrato_id, (date_trunc('month', dia.d) - interval '1 month')::date,\n"
        "       m.status, m.nota_fiscal, m.dias_operacao, m.km_em_linha, m.viagens_previstas, m.viagens_realizadas,\n"
        "       m.viagens_nao_realizadas, m.viagens_extras, m.atrasos_acima_tolerancia, m.valor_total, m.nf_numero,\n"
        "       dia.d + m.nf_vencimento\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + valores(COLUNAS, medicoes)
        + f"\n  ) AS m ({nomes(COLUNAS)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    contrato_id = EXCLUDED.contrato_id, competencia = EXCLUDED.competencia, status = EXCLUDED.status,\n"
        "    nota_fiscal = EXCLUDED.nota_fiscal, dias_operacao = EXCLUDED.dias_operacao,\n"
        "    km_em_linha = EXCLUDED.km_em_linha, viagens_previstas = EXCLUDED.viagens_previstas,\n"
        "    viagens_realizadas = EXCLUDED.viagens_realizadas, viagens_nao_realizadas = EXCLUDED.viagens_nao_realizadas,\n"
        "    viagens_extras = EXCLUDED.viagens_extras, atrasos_acima_tolerancia = EXCLUDED.atrasos_acima_tolerancia,\n"
        "    valor_total = EXCLUDED.valor_total, versao = 1, previa_versao = NULL, enviada_em = NULL,\n"
        "    enviada_para = NULL, aprovada_em = NULL, aprovada_por = NULL, aprovacao = NULL, contestada_em = NULL,\n"
        "    contestada_por = NULL, contestacao = NULL, nf_numero = EXCLUDED.nf_numero,\n"
        "    nf_vencimento = EXCLUDED.nf_vencimento;\n\n"
        "INSERT INTO movia.medicao_item (id, empresa_id, medicao_id, ordem, descricao, valor, tipo_glosa)\n"
        f"SELECT i.id, '{EMPRESA_IML}', i.medicao_id, i.ordem, i.descricao, i.valor, i.tipo_glosa\n"
        "  FROM (VALUES\n"
        + valores(COLUNAS_ITEM, itens)
        + f"\n  ) AS i ({nomes(COLUNAS_ITEM)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    medicao_id = EXCLUDED.medicao_id, ordem = EXCLUDED.ordem, descricao = EXCLUDED.descricao,\n"
        "    valor = EXCLUDED.valor, tipo_glosa = EXCLUDED.tipo_glosa, abonados = 0;\n\n"
        "INSERT INTO movia.medicao_falha (id, empresa_id, medicao_id, viagem_id, tipo, atraso_min, motivo, glosa, abonavel)\n"
        f"SELECT f.id, '{EMPRESA_IML}', f.medicao_id, f.viagem_id, f.tipo, f.atraso_min, f.motivo, f.glosa, f.abonavel\n"
        "  FROM (VALUES\n"
        + valores(COLUNAS_FALHA, falhas)
        + f"\n  ) AS f ({nomes(COLUNAS_FALHA)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    medicao_id = EXCLUDED.medicao_id, viagem_id = EXCLUDED.viagem_id, tipo = EXCLUDED.tipo,\n"
        "    atraso_min = EXCLUDED.atraso_min, motivo = EXCLUDED.motivo, glosa = EXCLUDED.glosa,\n"
        "    abonavel = EXCLUDED.abonavel, abonada_em = NULL, abonada_por = NULL, abonada_por_id = NULL,\n"
        "    abono_justificativa = NULL;\n\n"
        "INSERT INTO movia.medicao_evento (id, empresa_id, medicao_id, quando, quem, o_que)\n"
        f"SELECT e.id, '{EMPRESA_IML}', e.medicao_id, (dia.d + e.quando) AT TIME ZONE 'America/Sao_Paulo', e.quem,\n"
        "       e.o_que\n"
        f"  FROM (SELECT {dia_d} AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + valores(COLUNAS_EVENTO, eventos)
        + f"\n  ) AS e ({nomes(COLUNAS_EVENTO)})\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    medicao_id = EXCLUDED.medicao_id, quando = EXCLUDED.quando, quem = EXCLUDED.quem,\n"
        "    o_que = EXCLUDED.o_que;\n\n"
        "-- O histórico volta ao da massa: saem as linhas que as ações da 026b registraram nas medições do seed.\n"
        "DELETE FROM movia.medicao_evento\n"
        " WHERE medicao_id IN (" + ", ".join(f"'{m['id']}'" for m in medicoes) + ")\n"
        "   AND id NOT IN (" + ", ".join(f"'{e['id']}'" for e in eventos) + ");\n\n"
        "-- As contas a receber lançadas pelas medições do seed saem (026c); a da NF da massa fica ligada à medição.\n"
        "DELETE FROM movia.conta_receber\n"
        " WHERE medicao_id IN (" + ", ".join(f"'{m['id']}'" for m in medicoes) + ")\n"
        "   AND id NOT IN (" + ", ".join(f"'{c}'" for c, _ in ligacoes) + ");\n\n"
        + "".join(
            f"UPDATE movia.conta_receber SET medicao_id = '{medicao}' WHERE id = '{conta}';\n"
            for conta, medicao in ligacoes
        )
        + "\nSELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(
        f"OK: {len(medicoes)} medições, {len(itens)} itens, {len(falhas)} falhas e {len(eventos)} eventos em "
        f"{SAIDA.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
