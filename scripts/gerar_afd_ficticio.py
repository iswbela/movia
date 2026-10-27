"""
Gera um arquivo AFD fictício (Portaria 671/2021, registros tipo 1, 7 e 9) com as batidas de setembro dos
motoristas da Irmãos Lessa, a partir das viagens do seed local (demanda 047a, "Dados de teste"):

  python scripts/gerar_afd_ficticio.py                  # D = 06/10/2026, o dia da massa (o dos testes)
  python scripts/gerar_afd_ficticio.py --dia 2026-10-23 # D = outro dia, para o ambiente local (seed com D = hoje)

Saída: backend/src/test/resources/ponto/AFD-ficticio-setembro.txt (ou --saida). Lê:
- backend/src/main/resources/db/seed-local/R__viagens_ficticias.sql: as viagens concluídas, com saída e chegada
  reais, de D-35 a D-6 (com D = 06/10/2026, de 01/09 a 30/09);
- backend/src/main/resources/db/seed-local/R__motoristas_ficticios.sql: o CPF fictício de cada motorista.

As batidas de um dia saem das viagens dele: entrada 15 min antes da saída real e saída 10 min depois da chegada
real; viagens a menos de 2 h uma da outra ficam no mesmo par. A ida de manhã e a volta de tarde dão dois pares (a
dupla pegada). Os casos da demanda (cada um impresso no fim, para os testes):
- jornada noturna: 21:00 às 05:30, num motorista sem viagem nesse dia nem no seguinte;
- batida faltando: um dia de dupla pegada sem a 2ª batida (3 batidas), antes de um dia de folga;
- viagem fora do ponto: um dia de dupla pegada em que a última saída foi batida 30 min antes da chegada;
- CPF desconhecido: ***.***.*89-00, fora do cadastro, com 2 batidas em cada dia útil (não reconhecido).
Os casos das infrações da jornada (demanda 047c):
- descanso curto: o Paulo Barbosa sai às 21:20 em D-7 e entra no horário de sempre em D-6 (com D = 06/10, 30/09):
  9:50 de descanso nas 24 horas antes da entrada, no período dos Alertas (os últimos 7 dias);
- intervalo curto: 05:00 às 08:50 e 09:30 às 12:40 (7:00 com 0:40 de intervalo), num dia de folga de outro motorista;
- extra acima de 2 h: 05:00 às 10:00 e 11:00 às 16:30 (10:30, 2:30 de extra), num dia de folga de outro motorista.
A direção contínua sai das viagens realizadas, que o AFD não cria: o teste do backend acrescenta as viagens.
O nº de série do relógio e o CNPJ são fictícios. Só dados fictícios (LGPD).
"""
import argparse
import re
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "backend/src/main/resources/db/seed-local"
SAIDA = ROOT / "backend/src/test/resources/ponto/AFD-ficticio-setembro.txt"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
DIA_DA_MASSA = date(2026, 10, 6)
SERIE = "00004004330003048"
CNPJ = "12345678000190"
RAZAO = "IRMAOS LESSA TRANSPORTES (FICTICIO)"
CNPJ_FABRICANTE = "98765432000110"
MODELO = "RELOGIO FICTICIO MOVIA"

ANTES = timedelta(minutes=15)
DEPOIS = timedelta(minutes=10)
MESMO_PAR = timedelta(hours=2)


def campos(linha):
    """Os valores de uma linha "(a, b, ...)" do VALUES, sem os "::tipo"; NULL vira None."""
    corpo = linha.strip().rstrip(",;").rstrip(")").lstrip("(")
    valores, atual, aspas, i = [], "", False, 0
    while i < len(corpo):
        c = corpo[i]
        if aspas:
            if c == "'" and i + 1 < len(corpo) and corpo[i + 1] == "'":
                atual += "'"
                i += 1
            elif c == "'":
                aspas = False
            else:
                atual += c
        elif c == "'":
            aspas = True
        elif c == ",":
            valores.append(atual.strip())
            atual = ""
        else:
            atual += c
        i += 1
    valores.append(atual.strip())
    limpos = []
    for v in valores:
        v = re.sub(r"::\w+$", "", v)
        limpos.append(None if v == "NULL" else v)
    return limpos


def instante(intervalo, d):
    """'-33 days 14:05' com D vira o datetime local (a hora pode passar de 24)."""
    m = re.fullmatch(r"(-?\d+) days (\d+):(\d+)", intervalo)
    dias, horas, minutos = int(m.group(1)), int(m.group(2)), int(m.group(3))
    return datetime.combine(d + timedelta(days=dias), time()) + timedelta(hours=horas, minutes=minutos)


def motoristas():
    texto = (SEED / "R__motoristas_ficticios.sql").read_text(encoding="utf-8")
    achados = re.findall(r"\('([0-9a-f-]{36})', '" + EMPRESA_IML + r"', '((?:[^']|'')*)', '(\d{11})'", texto)
    return {i: (nome.replace("''", "'"), cpf) for i, nome, cpf in achados}


def viagens(d):
    """motorista → [(saída, chegada)] das concluídas com horário real."""
    texto = (SEED / "R__viagens_ficticias.sql").read_text(encoding="utf-8")
    por_motorista = defaultdict(list)
    for linha in texto.splitlines():
        if not linha.startswith("    ('"):
            continue
        v = campos(linha)
        if len(v) < 23 or v[8] not in ("programada", "em_andamento", "concluida", "cancelada", "nao_realizada"):
            continue  # outro VALUES do arquivo (ex.: trechos)
        status, saida, chegada, motorista = v[8], v[11], v[12], v[14]
        if status != "concluida" or not saida or not chegada or not motorista:
            continue
        por_motorista[motorista].append((instante(saida, d), instante(chegada, d)))
    for lista in por_motorista.values():
        lista.sort()
    return por_motorista


def pares_do_dia(lista):
    """As viagens do dia em pares de batida (entrada, saída)."""
    blocos = []
    for saida, chegada in lista:
        if blocos and saida - blocos[-1][1] < MESMO_PAR:
            blocos[-1][1] = max(blocos[-1][1], chegada)
        else:
            blocos.append([saida, chegada])
    return [(a - ANTES, b + DEPOIS) for a, b in blocos]


def digitos_verificadores(nove):
    numeros = [int(c) for c in nove]
    for tamanho in (9, 10):
        soma = sum(n * p for n, p in zip(numeros, range(tamanho + 1, 1, -1)))
        resto = soma % 11
        numeros.append(0 if resto < 2 else 11 - resto)
    return "".join(str(n) for n in numeros[9:])


def cpf_desconhecido(conhecidos):
    """Um CPF válido terminado em 89-00 (mascarado ***.***.*89-00) fora do cadastro."""
    for base in range(1000, 10**7):
        nove = f"{base:07d}89"
        if digitos_verificadores(nove) == "00":
            cpf = nove + "00"
            if cpf not in conhecidos and len(set(cpf)) > 1:
                return cpf
    raise SystemExit("Nenhum CPF fictício disponível")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dia", default=DIA_DA_MASSA.isoformat(), help="o D do seed (AAAA-MM-DD)")
    parser.add_argument("--saida", default=str(SAIDA))
    args = parser.parse_args()
    d = date.fromisoformat(args.dia)
    inicio, fim = d - timedelta(days=35), d - timedelta(days=6)

    cadastro = motoristas()
    por_motorista = viagens(d)
    batidas = defaultdict(list)  # motorista → [datetime]
    dias = defaultdict(dict)  # motorista → dia → [(entrada, saída)]
    for motorista, lista in por_motorista.items():
        por_dia = defaultdict(list)
        for saida, chegada in lista:
            if inicio <= saida.date() <= fim:
                por_dia[saida.date()].append((saida, chegada))
        for dia, doDia in por_dia.items():
            dias[motorista][dia] = pares_do_dia(doDia)

    ordem = sorted(dias, key=lambda m: cadastro[m][0])
    casos = {}

    def dupla(m, dia):
        return len(dias[m].get(dia, [])) == 2

    # Jornada noturna: 21:00 às 05:30, num dia sem viagem do motorista, nem no seguinte, e com o anterior acabando
    # antes das 10:00 ou sem viagem.
    for m in ordem:
        for k in range((fim - inicio).days):
            dia = inicio + timedelta(days=k)
            if dia in dias[m] or dia + timedelta(days=1) in dias[m]:
                continue
            anterior = dias[m].get(dia - timedelta(days=1))
            if anterior and anterior[-1][1] > datetime.combine(dia, time(10)):
                continue
            dias[m][dia] = [(datetime.combine(dia, time(21)), datetime.combine(dia + timedelta(days=1), time(5, 30)))]
            casos["noturna"] = (m, dia)
            break
        if "noturna" in casos:
            break

    # Batida faltando e viagem fora do ponto: dias de dupla pegada de outros motoristas.
    usados = {casos["noturna"][0]}
    for m in ordem:
        if m in usados:
            continue
        for dia in sorted(dias[m]):
            seguinte = dia + timedelta(days=1)
            if "incompleto" not in casos and dupla(m, dia) and seguinte not in dias[m] and inicio < dia < fim:
                casos["incompleto"] = (m, dia)
                usados.add(m)
                break
        if "incompleto" in casos:
            break
    for m in ordem:
        if m in usados:
            continue
        for dia in sorted(dias[m]):
            if dupla(m, dia) and inicio < dia < fim:
                casos["fora"] = (m, dia)
                usados.add(m)
                break
        if "fora" in casos:
            break
    for m in ordem:
        if m in usados:
            continue
        for dia in sorted(dias[m]):
            if dupla(m, dia):
                casos["dupla"] = (m, dia)
                break
        if "dupla" in casos:
            break
    usados.add(casos["dupla"][0])

    # Descanso curto (047c): o Paulo Barbosa, o do design, fica até 21:20 em D-7 e entra no horário de sempre em D-6.
    # O intervalo da dupla pegada de D-7 também cai nas 24 horas antes da entrada: ele não pode passar de 9:50.
    curto = timedelta(hours=9, minutes=50)
    paulo = next((m for m in ordem if cadastro[m][0] == "Paulo Barbosa"), None)
    antes, depois = fim - timedelta(days=1), fim
    if paulo is None or paulo in usados or antes not in dias[paulo] or depois not in dias[paulo]:
        raise SystemExit("O Paulo Barbosa precisa trabalhar em D-7 e D-6 para o caso do descanso curto")
    pares_antes = dias[paulo][antes]
    saida = dias[paulo][depois][0][0] - curto
    if saida <= pares_antes[-1][0] or any(b[0] - a[1] > curto for a, b in zip(pares_antes, pares_antes[1:])):
        raise SystemExit("Os horários do Paulo Barbosa não dão o descanso curto de 9:50")
    # A batida muda de hora, mas guarda o NSR da de antes (ver a numeração abaixo).
    deslocada = (pares_antes[-1][1], cadastro[paulo][1], saida)
    casos["descanso"] = (paulo, depois)
    usados.add(paulo)

    # Intervalo curto e extra acima de 2 h (047c): num dia de folga (sem viagem, nem no dia anterior), fora do
    # domingo, de motoristas ainda não usados.
    def folga(m, dia):
        return dia not in dias[m] and dia - timedelta(days=1) not in dias[m] and dia.weekday() != 6

    jornadas_047c = {
        "intervalo": [(time(5), time(8, 50)), (time(9, 30), time(12, 40))],
        "extra": [(time(5), time(10)), (time(11), time(16, 30))],
    }
    extras = []  # (quando, cpf) das marcações novas da 047c
    for caso, horarios in jornadas_047c.items():
        for m in ordem:
            if m in usados:
                continue
            achado = next((inicio + timedelta(days=k) for k in range(1, (fim - inicio).days)
                           if folga(m, inicio + timedelta(days=k))), None)
            if achado:
                for a, b in horarios:
                    extras.append((datetime.combine(achado, a), cadastro[m][1]))
                    extras.append((datetime.combine(achado, b), cadastro[m][1]))
                dias[m][achado] = []  # o dia deixa de ser folga para o caso seguinte
                casos[caso] = (m, achado)
                usados.add(m)
                break

    for m, dia_pares in dias.items():
        for dia, pares in dia_pares.items():
            lista = [b for par in pares for b in par]
            if casos.get("incompleto") == (m, dia):
                del lista[1]
            if casos.get("fora") == (m, dia):
                ultima_chegada = max(c for s, c in por_motorista[m] if s.date() == dia)
                lista[-1] = ultima_chegada - timedelta(minutes=30)
            batidas[m].extend(lista)

    desconhecido = cpf_desconhecido({cpf for _, cpf in cadastro.values()})
    marcacoes = []
    for m, lista in batidas.items():
        marcacoes.extend((b, cadastro[m][1]) for b in lista)
    estranhas = 0
    for k in range((fim - inicio).days + 1):
        dia = inicio + timedelta(days=k)
        if dia.weekday() < 5:
            marcacoes.append((datetime.combine(dia, time(6)), desconhecido))
            marcacoes.append((datetime.combine(dia, time(14)), desconhecido))
            estranhas += 2
    marcacoes.sort()
    # A numeração (NSR) das marcações da 047a não muda, para o arquivo novo não duplicar batidas num banco que já
    # importou o antigo (a chave é o nº de série + NSR): a batida do descanso curto troca só a hora, e as marcações
    # novas da 047c entram no fim, com os NSRs seguintes.
    marcacoes = [(deslocada[2], cpf) if (quando, cpf) == deslocada[:2] else (quando, cpf) for quando, cpf in marcacoes]
    marcacoes.extend(sorted(extras))

    gerado = datetime.combine(fim + timedelta(days=3), time(8, 12))
    linhas = [
        "000000000" + "1" + "1" + CNPJ + " " * 14 + RAZAO.ljust(150) + SERIE + inicio.isoformat() + fim.isoformat()
        + gerado.strftime("%Y-%m-%dT%H:%M:00-0300") + "003" + "1" + CNPJ_FABRICANTE + MODELO.ljust(30) + "0000"
    ]
    for nsr, (quando, cpf) in enumerate(marcacoes, start=1):
        marcada = quando.strftime("%Y-%m-%dT%H:%M:00-0300")
        linhas.append(f"{nsr:09d}7{marcada}{'0' + cpf}{marcada}01" + "0" + "0" * 64)
    linhas.append("999999999" + "0" * 9 * 6 + f"{len(marcacoes):09d}" + "9")
    Path(args.saida).parent.mkdir(parents=True, exist_ok=True)
    Path(args.saida).write_text("\r\n".join(linhas) + "\r\n", encoding="latin-1", newline="")

    reconhecidas = len(marcacoes) - estranhas
    print(f"{args.saida}: {len(marcacoes)} marcações ({reconhecidas} de motoristas do cadastro, {estranhas} do CPF "
          f"desconhecido ***.***.*{desconhecido[7:9]}-{desconhecido[9:]}), de {inicio:%d/%m} a {fim:%d/%m}")
    for caso, (m, dia) in sorted(casos.items()):
        print(f"  {caso}: {cadastro[m][0]} em {dia:%d/%m/%Y}")


if __name__ == "__main__":
    main()
