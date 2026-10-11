"""
Gera o seed local do aviso do 1009 (demanda 016c, RN-12) a partir de docs/design/dados-ficticios.json, a
massa oficial: a quebra da OC-0405, ligada à ocorrência e à OS dela. Rode de novo sempre que o JSON mudar:

  python scripts/gerar_seed_pendencias.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_pendencias.sql. O nome faz o Flyway
rodá-lo depois dos seeds da manutenção (R__veiculos_ficticios_manutencao.sql) e das ocorrências
(R__viagens_ficticias_ocorrencias.sql), que ele referencia pelos ids uuid5 deles.

A massa não tem pendências: o aviso é o da RN-12 ([HIPÓTESE] no autor e na hora, porque o "registrado
por" da massa é "motorista (app)", que não é usuário). Avisado por Júlio Ramos em D às 05:29, com o
Tráfego · Júlio Ramos cuidando (Em andamento). Sem histórico: ao reaplicar (dia novo ou conteúdo novo), o
aviso volta a este estado e o histórico dele é apagado, como o das viagens da massa (ADR-030).
"""
import json
import uuid
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__viagens_ficticias_pendencias.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
# Namespaces dos outros seeds: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE_VEICULOS = uuid.UUID("3b8f6c1e-0d2a-4f5b-9a7c-5e1d2c3b4a59")  # gerar_seed_veiculos.py
NAMESPACE_OCORRENCIAS = uuid.UUID("5e7a1c3b-2d4f-4a6e-8b9c-0f1e2d3c4b5a")  # gerar_seed_ocorrencias.py
NAMESPACE_MANUTENCAO = uuid.UUID("5f0b7d3a-2c4e-4a1b-8d6f-9e3c1a7b2d48")  # gerar_seed_manutencao.py
NAMESPACE_PENDENCIAS = uuid.UUID("2c9e5a71-4b3d-4f6a-9e1c-7d8b0a2f3e64")
# Júlio Ramos (tráfego) em R__usuarios_ficticios.sql.
JULIO_RAMOS = "7b3e9d10-5a1c-4c2e-8f00-000000000003"

OCORRENCIA = "OC-0405"
AVISADA_EM = "2026-10-06T05:29"
OBSERVACAO = "Pane elétrica: não ligou após a parada no ponto 2 (Av. Babita Camargos, 800)."


def texto(v):
    return "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"


def relativo(instante):
    """'2026-10-06T05:29' vira o intervalo '0 days 05:29' a partir de D (0h)."""
    t = datetime.fromisoformat(instante)
    return f"{(t.date() - DIA_DA_MASSA).days} days {t.strftime('%H:%M')}"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    oc = next(o for o in dados["ocorrencias"] if o["id"] == OCORRENCIA)
    pendencia = uuid.uuid5(NAMESPACE_PENDENCIAS, f"{oc['veiculo_prefixo']}:{OCORRENCIA}")
    veiculo = uuid.uuid5(NAMESPACE_VEICULOS, oc["veiculo_prefixo"])
    ocorrencia = uuid.uuid5(NAMESPACE_OCORRENCIAS, OCORRENCIA)
    os_id = uuid.uuid5(NAMESPACE_MANUTENCAO, oc["os_id"])

    sql = (
        "-- Gerado por scripts/gerar_seed_pendencias.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        f"-- O aviso do {oc['veiculo_prefixo']} (016c, RN-12), só no perfil \"local\": quebrou, não roda, Em andamento com o\n"
        f"-- Tráfego · Júlio Ramos, ligado à {OCORRENCIA} e à {oc['os_id']}, com a hora relativa ao dia de hoje.\n"
        "-- Reaplicado só quando o conteúdo ou o dia (D) muda: ${diaDaMassa}\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "-- Ao reaplicar, o aviso volta ao estado da massa, sem histórico (como as viagens, ADR-030).\n"
        f"DELETE FROM movia.historico WHERE entidade = 'pendencia' AND registro_id = '{pendencia}';\n\n"
        "INSERT INTO movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, motorista_id, impede_rodar,\n"
        "                             observacao, responsavel_papel, responsavel_id, responsavel_nome, prazo, status,\n"
        "                             avisada_por, avisada_por_nome, avisada_em, versao, ocorrencia_id, os_id,\n"
        "                             encerrada_por, encerrada_por_nome, encerrada_em, encerramento,\n"
        "                             solucao_aplicada_em)\n"
        f"SELECT '{pendencia}', '{EMPRESA_IML}', 'problema', 'manual', 'quebrou', '{veiculo}', NULL, true,\n"
        f"       {texto(OBSERVACAO)}, 'trafego', '{JULIO_RAMOS}', 'Júlio Ramos', NULL,\n"
        f"       'em_andamento', '{JULIO_RAMOS}', 'Júlio Ramos',\n"
        f"       ('${{diaDaMassa}}'::date + interval '{relativo(AVISADA_EM)}') AT TIME ZONE 'America/Sao_Paulo', 0,\n"
        f"       '{ocorrencia}', '{os_id}', NULL, NULL, NULL, NULL, NULL\n"
        "ON CONFLICT (id) DO UPDATE SET\n"
        "    tipo = EXCLUDED.tipo, origem = EXCLUDED.origem, categoria = EXCLUDED.categoria,\n"
        "    veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id, impede_rodar = EXCLUDED.impede_rodar,\n"
        "    observacao = EXCLUDED.observacao, responsavel_papel = EXCLUDED.responsavel_papel,\n"
        "    responsavel_id = EXCLUDED.responsavel_id, responsavel_nome = EXCLUDED.responsavel_nome,\n"
        "    prazo = EXCLUDED.prazo, status = EXCLUDED.status, avisada_por = EXCLUDED.avisada_por,\n"
        "    avisada_por_nome = EXCLUDED.avisada_por_nome, avisada_em = EXCLUDED.avisada_em, versao = EXCLUDED.versao,\n"
        "    ocorrencia_id = EXCLUDED.ocorrencia_id, os_id = EXCLUDED.os_id, encerrada_por = EXCLUDED.encerrada_por,\n"
        "    encerrada_por_nome = EXCLUDED.encerrada_por_nome, encerrada_em = EXCLUDED.encerrada_em,\n"
        "    encerramento = EXCLUDED.encerramento, solucao_aplicada_em = EXCLUDED.solucao_aplicada_em;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: o aviso do {oc['veiculo_prefixo']} em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
