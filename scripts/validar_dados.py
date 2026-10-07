#!/usr/bin/env python3
"""Checa a consistência interna de docs/design/dados-ficticios.json. Sai com código 1 se algo falhar."""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
d = json.loads((ROOT / "docs/design/dados-ficticios.json").read_text(encoding="utf-8"))
erros = []


def check(cond, msg):
    if not cond:
        erros.append(msg)


ids = lambda k, campo="id": {x[campo] for x in d[k]}
cli, ctr, lin = ids("clientes"), ids("contratos"), ids("linhas")
vei, mot, pto = ids("veiculos", "prefixo"), ids("motoristas"), ids("pontos_embarque")
oss = ids("ordens_servico")

for c in d["contratos"]:
    check(c["cliente_id"] in cli, f"contrato {c['id']} com cliente inexistente")
for l in d["linhas"]:
    check(l["contrato_id"] in ctr, f"linha {l['id']} com contrato inexistente")
    check(l["veiculo_padrao"] in vei, f"linha {l['id']} com veículo inexistente")
for p in d["pontos_embarque"]:
    check(p["linha_id"] in lin, f"ponto {p['id']} com linha inexistente")
for p in d["passageiros"]:
    check(p["linha_id"] in lin and p["ponto_id"] in pto, f"passageiro {p['id']} com referência inválida")

agora = datetime.fromisoformat(d["_meta"]["agora"])
for v in d["viagens_hoje"]:
    check(v["linha_id"] in lin, f"viagem {v['id']}: linha inválida")
    check(v["motorista_id"] in mot, f"viagem {v['id']}: motorista inválido")
    check(v["veiculo_prefixo"] in vei, f"viagem {v['id']}: veículo inválido")
    sp, cp = datetime.fromisoformat(v["saida_prevista"]), datetime.fromisoformat(v["chegada_prevista"])
    check(sp < cp, f"viagem {v['id']}: saída depois da chegada")
    if v["status"] == "concluida":
        check(v["chegada_real"] and datetime.fromisoformat(v["chegada_real"]) <= agora, f"viagem {v['id']}: concluída no futuro")
    if v["status"] == "programada":
        check(sp > agora, f"viagem {v['id']}: programada com saída no passado")
    if v["status"] == "em_andamento":
        check("posicao_atual" in v, f"viagem {v['id']}: em andamento sem posição")
    m = next(x for x in d["motoristas"] if x["id"] == v["motorista_id"])
    check(m["status"] == "ativo", f"viagem {v['id']}: motorista {m['nome']} está {m['status']}")
check(len({v["id"] for v in d["viagens_hoje"]}) == len(d["viagens_hoje"]), "ids de viagem duplicados")

viag = {v["id"] for v in d["viagens_hoje"]}
for cf in d["conflitos_escala"]:
    for vid in cf["viagens"]:
        check(vid in viag, f"conflito {cf['id']} aponta viagem inexistente {vid}")
for o in d["ocorrencias"]:
    check(o["viagem_id"] is None or o["viagem_id"] in viag, f"ocorrência {o['id']}: viagem inválida")
    check(o["os_id"] is None or o["os_id"] in oss, f"ocorrência {o['id']}: OS inválida")
for o in d["ordens_servico"]:
    check(o["veiculo_prefixo"] in vei, f"OS {o['id']}: veículo inválido")
for mu in d["multas"]:
    check(mu["motorista_sugerido_id"] in mot, f"multa {mu['id']}: motorista inválido")

# odômetro nunca anda para trás no mesmo veículo
for pref in vei:
    vs = sorted([x for x in d["viagens_hoje"] if x["veiculo_prefixo"] == pref and x["km_inicial"] is not None],
                key=lambda x: x["saida_real"])
    for a, b in zip(vs, vs[1:]):
        check(a["km_final"] is not None and b["km_inicial"] >= a["km_final"], f"odômetro do {pref} volta entre {a['id']} e {b['id']}")
    if vs:
        ult = vs[-1]
        km_atual = next(x["km_atual"] for x in d["veiculos"] if x["prefixo"] == pref)
        check((ult["km_final"] or ult["km_inicial"]) <= km_atual, f"odômetro do {pref} passa do km atual")
for x in d["viagens_hoje"]:
    for tr in x.get("trechos", []):
        check(tr["veiculo_prefixo"] in vei and tr["km_final"] > tr["km_inicial"], f"viagem {x['id']}: trecho inválido")

# nomes de motoristas únicos (primeiro nome e sobrenome)
prim = [m["nome"].split()[0] for m in d["motoristas"]]
sobr = [m["nome"].split()[-1] for m in d["motoristas"]]
check(len(set(prim)) == len(prim) and len(set(sobr)) == len(sobr), "nomes de motoristas repetidos")

# veículos em manutenção ou parados não podem estar em viagem agora
em_viagem = {v["veiculo_prefixo"] for v in d["viagens_hoje"] if v["status"] == "em_andamento"}
for v in d["veiculos"]:
    if v["status"] in ("manutencao", "parado_documento"):
        check(v["prefixo"] not in em_viagem, f"veículo {v['prefixo']} indisponível mas em viagem")

# painel bate com as listas
p = d["painel"]
check(p["viagens_hoje"]["total"] == len(d["viagens_hoje"]), "painel: total de viagens")
check(p["escala"]["conflitos"] == len(d["conflitos_escala"]), "painel: conflitos")
check(sum(p["alertas"].values()) == len(d["alertas"]), "painel: alertas")
check(abs(p["mes_anterior"]["valor_medido"] - sum(m["valor_total"] for m in d["medicoes"])) < 0.01, "painel: valor medido")
check(p["frota"]["aptos"] + p["frota"]["em_manutencao"] + p["frota"]["parados_documento"] == p["frota"]["total"], "painel: frota não fecha")
mo = p["motoristas"]
check(mo["escalados_hoje"] + mo["reserva"] + mo["folga"] + mo["ferias"] == mo["total"], "painel: motoristas não fecham")
check(abs(sum(r["custos"]["manutencao"] for r in d["rentabilidade"]) - d["kpis_manutencao"]["custo_total_mes"]) < 0.01, "KPI de manutenção ≠ rentabilidade")
# OS com impede_rodar aberta => veículo indisponível
for o in d["ordens_servico"]:
    if o["status"] not in ("concluida", "cancelada") and (o["impede_rodar"] or o["status"] == "em_execucao"):
        st = next(x["status"] for x in d["veiculos"] if x["prefixo"] == o["veiculo_prefixo"])
        check(st == "manutencao", f"{o['id']} impede rodar mas o {o['veiculo_prefixo']} está '{st}'")
for m in d["medicoes"]:
    check(abs(sum(i["valor"] for i in m["itens"]) - m["valor_total"]) < 0.01, f"medição {m['id']}: itens não somam o total")
    nr = len([f for f in m["falhas"] if f["tipo"] == "nao_realizada"])
    at = len([f for f in m["falhas"] if f["tipo"] == "atraso"])
    check(nr == m["viagens_nao_realizadas"] and at == m["atrasos_acima_tolerancia"], f"medição {m['id']}: falhas ≠ contagens")
    check(m["viagens_realizadas"] + m["viagens_nao_realizadas"] == m["viagens_previstas"], f"medição {m['id']}: previstas ≠ realizadas + não realizadas")

if erros:
    print("FALHOU:\n- " + "\n- ".join(erros))
    sys.exit(1)
print(f"OK: {len(d['viagens_hoje'])} viagens, {len(d['veiculos'])} veículos, {len(d['motoristas'])} motoristas, "
      f"{len(d['passageiros'])} passageiros, {len(d['alertas'])} alertas — tudo consistente.")
