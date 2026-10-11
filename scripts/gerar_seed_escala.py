"""
Gera o seed local das ausências dos motoristas da Irmãos Lessa (folga e férias) a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 015a, RN-7). Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_escala.py

Saída: backend/src/main/resources/db/seed-local/R__motoristas_ficticios_ausencias.sql. O nome faz o Flyway
rodá-lo depois do seed dos motoristas (R__motoristas_ficticios.sql), que as ausências referenciam pelos ids
uuid5 da 013a.

Fonte: motoristas[].status ("folga" = folga em D; "ferias" = o período da observação, "Férias de 21/09 a
20/10/2026"). Datas relativas a hoje (plano acelerado, seção 4): o dia da massa, 06/10/2026, vira "D", o
dia de hoje em America/Sao_Paulo, e cada data entra como D + (data - 06/10/2026). D é o placeholder
${diaDaMassa} (018b, RN-18), que os testes fixam no dia da massa. Como o Flyway calcula o checksum
depois de trocar o placeholder, o seed só é reaplicado quando o conteúdo muda ou na primeira subida de
um dia novo (upsert pelo id). Ao reaplicar, apaga as ausências registradas na tela e as entradas delas
no histórico dos motoristas (só na IML) e desfaz o cancelamento das da massa (034).
"""
import json
import re
import uuid
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__motoristas_ficticios_ausencias.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
NAMESPACE_MOTORISTAS = uuid.UUID("6d2e4b10-8c3a-4e7f-b1d5-2a9c0f4e7b13")  # gerar_seed_motoristas.py
NAMESPACE_AUSENCIAS = uuid.UUID("2c8e5a17-4b6d-4f3a-9e1c-7d5b3a9f1e42")

PERIODO = re.compile(r"(\d{2})/(\d{2})(?:/(\d{4}))? a (\d{2})/(\d{2})/(\d{4})")


def texto(v):
    return "NULL::text" if v is None else "'" + str(v).replace("'", "''") + "'::text"


def periodo(observacao):
    """'Férias de 21/09 a 20/10/2026' vira (21/09/2026, 20/10/2026)."""
    m = PERIODO.search(observacao or "")
    if not m:
        raise SystemExit(f"Período não encontrado em: {observacao!r}")
    d1, m1, a1, d2, m2, a2 = m.groups()
    fim = date(int(a2), int(m2), int(d2))
    return date(int(a1 or a2), int(m1), int(d1)), fim


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    linhas = []
    for m in dados["motoristas"]:
        if m["status"] == "folga":
            inicio = fim = DIA_DA_MASSA
        elif m["status"] == "ferias":
            inicio, fim = periodo(m["observacao"])
        else:
            continue
        linhas.append(
            f"    ('{uuid.uuid5(NAMESPACE_AUSENCIAS, m['id'] + ':' + m['status'])}'::uuid, "
            f"'{uuid.uuid5(NAMESPACE_MOTORISTAS, m['id'])}'::uuid, '{m['status']}'::text, "
            f"{(inicio - DIA_DA_MASSA).days}, {(fim - DIA_DA_MASSA).days}, {texto(m['observacao'])})"
        )

    sql = (
        "-- Gerado por scripts/gerar_seed_escala.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Folgas e férias dos motoristas fictícios da Irmãos Lessa, só no perfil \"local\" (015a), com as datas\n"
        "-- relativas ao dia de hoje. Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "-- Na virada do dia a demonstração recomeça (ADR-030, demanda 034): as ausências registradas na tela\n"
        "-- saem, com as entradas delas no histórico dos motoristas, e as da massa voltam ao original.\n"
        "DELETE FROM movia.historico\n"
        " WHERE entidade = 'motorista'\n"
        "   AND detalhe->>'acao' IN ('ausencia_registrada', 'ausencia_alterada', 'ausencia_cancelada');\n"
        "DELETE FROM movia.ausencia_motorista WHERE registrada_por_nome IS NOT NULL;\n\n"
        "INSERT INTO movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim, observacao)\n"
        f"SELECT a.id, '{EMPRESA_IML}', a.motorista_id, a.tipo, dia.d + a.inicio, dia.d + a.fim, a.observacao\n"
        "  FROM (SELECT '${diaDaMassa}'::date AS d) dia\n"
        "  CROSS JOIN (VALUES\n"
        + ",\n".join(linhas)
        + "\n  ) AS a (id, motorista_id, tipo, inicio, fim, observacao)\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    motorista_id = EXCLUDED.motorista_id, tipo = EXCLUDED.tipo, inicio = EXCLUDED.inicio,\n"
        "    fim = EXCLUDED.fim, observacao = EXCLUDED.observacao, versao = 0, cancelada_em = NULL,\n"
        "    cancelada_por_id = NULL, cancelada_por_nome = NULL, motivo_cancelamento = NULL;\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"{len(linhas)} ausências em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
