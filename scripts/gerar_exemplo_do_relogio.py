"""
Gera o arquivo de exemplo da importação do relógio (demanda 052, RN-7), o mesmo formato que o Ponto lê (047a, AFD da
Portaria 671/2021, registros tipo 1, 7 e 9): o cabeçalho, as batidas de um dia de dois trabalhadores fictícios e o
trailer.

  python scripts/gerar_exemplo_do_relogio.py

Saída: frontend/public/exemplo-arquivo-do-relogio.txt, que a tela oferece em "Baixar arquivo de exemplo". Os CPFs são
fictícios e não são de nenhum motorista da massa (os da massa começam por 0): importado, o arquivo passa na leitura e
as batidas aparecem como não reconhecidas, sem gravar nada. O nº de série do relógio e o CNPJ são fictícios, e o nº de
série é outro que o do AFD dos testes. Só dados fictícios (LGPD).
"""
from datetime import date, datetime, time
from pathlib import Path

from gerar_afd_ficticio import CNPJ, CNPJ_FABRICANTE, MODELO, ROOT

SAIDA = ROOT / "frontend/public/exemplo-arquivo-do-relogio.txt"
SERIE = "00004004330009999"
RAZAO = "EMPRESA DE EXEMPLO (FICTICIO)"
DIA = date(2026, 10, 1)
# Dois CPFs fictícios válidos, fora da massa: 700.000.001-59 e 700.000.002-30.
CPFS = ["70000000159", "70000000230"]
HORARIOS = [time(7), time(11), time(12), time(16)]


def main():
    gerado = datetime.combine(DIA, time(18))
    linhas = [
        "000000000" + "1" + "1" + CNPJ + " " * 14 + RAZAO.ljust(150) + SERIE + DIA.isoformat() + DIA.isoformat()
        + gerado.strftime("%Y-%m-%dT%H:%M:00-0300") + "003" + "1" + CNPJ_FABRICANTE + MODELO.ljust(30) + "0000"
    ]
    marcacoes = sorted((datetime.combine(DIA, h), cpf) for cpf in CPFS for h in HORARIOS)
    for nsr, (quando, cpf) in enumerate(marcacoes, start=1):
        marcada = quando.strftime("%Y-%m-%dT%H:%M:00-0300")
        linhas.append(f"{nsr:09d}7{marcada}{'0' + cpf}{marcada}01" + "0" + "0" * 64)
    linhas.append("999999999" + "0" * 9 * 6 + f"{len(marcacoes):09d}" + "9")
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    SAIDA.write_text("\r\n".join(linhas) + "\r\n", encoding="latin-1", newline="")
    print(f"{SAIDA}: {len(marcacoes)} marcações de {len(CPFS)} CPFs fictícios em {DIA:%d/%m/%Y}")


if __name__ == "__main__":
    main()
