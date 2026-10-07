#!/usr/bin/env python3
"""Regenera os dados fictícios, valida e monta docs/design/PROMPT-DESIGN.md a partir do prompt-design.base.md."""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / "docs/design"
subprocess.run([sys.executable, str(ROOT / "scripts/gerar_dados_ficticios.py")], check=True, stdout=subprocess.DEVNULL)
subprocess.run([sys.executable, str(ROOT / "scripts/validar_dados.py")], check=True)

resumo = (DESIGN / "_resumo-dados.md").read_text(encoding="utf-8").strip()
# v1 (reunião): só as seções de dados usadas pelas 8 telas principais
SECOES_V1 = ("Relógio", "Painel do dia", "Linhas", "Frota", "Motoristas fora", "Viagens de hoje", "Conflitos",
             "Ocorrências", "Alertas", "Medição")
blocos = resumo.split("\n### ")
resumo_v1 = "\n### ".join(b for i, b in enumerate(blocos) if (b.lstrip("# ").startswith(SECOES_V1)))
resumo_v1 = "### " + resumo_v1.lstrip("# ")


def montar(base, saida, dados):
    texto = (DESIGN / base).read_text(encoding="utf-8")
    valores = json.loads((DESIGN / "_personagens.json").read_text(encoding="utf-8"))
    valores["DADOS"] = dados
    for chave, valor in valores.items():
        texto = texto.replace("{{" + chave + "}}", valor)
    sobrou = re.findall(r"\{\{[A-Z_0-9]+\}\}", texto)
    if sobrou:
        sys.exit(f"Placeholders sem valor em {base}: {sorted(set(sobrou))}")
    (DESIGN / saida).write_text(texto, encoding="utf-8")
    print(f"OK: docs/design/{saida} — {len(texto.split())} palavras")


montar("prompt-design.base.md", "PROMPT-DESIGN.md", resumo)
montar("prompt-design-v1.base.md", "PROMPT-DESIGN-v1.md", resumo_v1)
