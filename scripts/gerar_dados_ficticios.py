#!/usr/bin/env python3
"""
Gera os dados fictícios do protótipo do Movia.

Saídas:
  docs/design/dados-ficticios.json          -> massa completa (mock do front e testes)
  docs/design/dados-ficticios-design.json   -> versão reduzida para anexar na ferramenta de design
  docs/design/_resumo-dados.md              -> seção 11 do prompt de design
  docs/design/_personagens.json             -> nomes usados nos placeholders {{...}} do prompt

Tudo aqui é FICTÍCIO: empresas clientes, pessoas, placas, valores e custos.
A empresa-piloto (Irmãos Lessa) aparece só como nome do tenant de demonstração.
Relógio da demo congelado em terça-feira, 06/10/2026, 06:40.
"""
import json
import random
from datetime import datetime, date, timedelta, time
from pathlib import Path

random.seed(20261006)
REF = datetime(2026, 10, 6, 6, 40)
HOJE = REF.date()
ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / "docs/design"

DIESEL = 6.19            # R$/litro (fictício)
CUSTO_MOTORISTA = 5300   # R$/mês por motorista, com encargos e benefícios (fictício)
CUSTO_VEICULO_MES = {"onibus": 7800, "micro": 4900, "van": 3300}   # seguro, licenciamento, rastreador, depreciação
CUSTO_MANUT_KM = {"onibus": 0.58, "micro": 0.45, "van": 0.38}
FATOR_OCIOSO = 1.30      # km de garagem/posicionamento além do km de linha
LIMITE_SEMANAL_H = 44


def t(s):
    h, m = map(int, s.split(":"))
    return time(h, m)


def at(d, s):
    return datetime.combine(d, t(s))


def iso(x):
    if x is None:
        return None
    if isinstance(x, datetime):
        return x.strftime("%Y-%m-%dT%H:%M")
    return x.isoformat()


def brl(v):
    s = f"{abs(v):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"-R$ {s}" if v < 0 else f"R$ {s}"


def milhar(n):
    return f"{n:,}".replace(",", ".")


def dec(x):
    return str(x).replace(".", ",")


def br_date(d):
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    return d.strftime("%d/%m/%Y")


def hhmm(x):
    if isinstance(x, str):
        x = datetime.fromisoformat(x)
    return x.strftime("%H:%M") if x else "—"


# ---------------------------------------------------------------- pessoas
MASC = ["José", "Antônio", "Carlos", "Paulo", "Marcos", "Luiz", "Ricardo", "Rodrigo", "Fernando", "Sérgio",
        "Wellington", "Adriano", "Gilberto", "Cláudio", "Edmilson", "Reginaldo", "Valdir", "Anderson", "Fábio", "Geraldo",
        "Márcio", "Rogério", "Wagner", "Jefferson", "Leandro", "Robson", "Sandro", "Wanderley", "Joaquim", "Hélio",
        "Bruno", "Diego", "Thiago", "Gustavo", "Rafael", "Lucas", "Mateus", "Vinícius", "Igor", "Caio",
        "Cícero", "Osvaldo", "Ronaldo", "Ademir", "Nilton"]
FEM = ["Ana", "Maria", "Juliana", "Patrícia", "Fernanda", "Aline", "Camila", "Débora", "Luciana", "Simone",
       "Vanessa", "Cristiane", "Elaine", "Priscila", "Tatiane", "Rosângela", "Kátia", "Michele", "Raquel", "Sabrina"]
SOBRENOMES = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Rodrigues", "Almeida", "Nascimento", "Lima",
              "Araújo", "Fernandes", "Carvalho", "Gomes", "Martins", "Rocha", "Ribeiro", "Alves", "Monteiro", "Mendes",
              "Barros", "Freitas", "Barbosa", "Pinto", "Cavalcante", "Dias", "Castro", "Campos", "Cardoso",
              "Teixeira", "Vieira", "Nogueira", "Correia", "Batista", "Fonseca", "Machado", "Rezende", "Tavares",
              "Bittencourt", "Quintino", "Assunção", "Valadares"]
# nomes de motoristas: primeiro nome e sobrenome únicos (evita confusão na demonstração)
_mot_primeiros, _mot_sobrenomes = set(), {"Moura", "Ramos", "Pires", "Duarte", "Lessa"}
_usados = set()


def nome_motorista():
    while True:
        p = random.choice(FEM) if random.random() < 0.1 else random.choice(MASC)
        s = random.choice(SOBRENOMES)
        if p not in _mot_primeiros and s not in _mot_sobrenomes:
            _mot_primeiros.add(p)
            _mot_sobrenomes.add(s)
            _usados.add(f"{p} {s}")
            return f"{p} {s}"


def nome_pessoa():
    while True:
        n = f"{random.choice(MASC + FEM)} {random.choice(SOBRENOMES)}"
        if n not in _usados:
            _usados.add(n)
            return n


def cpf_mascarado():
    return f"***.{random.randint(100, 999)}.{random.randint(100, 999)}-**"


def placa():
    L = "ABCDEFGHJKLMNOPQRSTUVWXYZ"
    return f"{random.choice('GHOPQR')}{random.choice(L)}{random.choice(L)}{random.randint(0, 9)}{random.choice(L)}{random.randint(10, 99)}"


# ---------------------------------------------------------------- empresa e usuários
empresa = {
    "id": "emp_lessa", "nome": "Irmãos Lessa",
    "observacao": "Tenant de demonstração (cliente-piloto). Demais dados da empresa são fictícios.",
    "cnpj": "12.345.678/0001-90", "cidade_base": "Contagem/MG (suposição)",
    "garagem": "Garagem Lessa — Av. Exemplo, 1000, Contagem/MG (fictício)", "plano": "Piloto",
}
usuarios = [
    {"id": "usr_dir", "nome": "Sr. Lessa", "perfil": "diretor", "email": "diretor@lessa.exemplo"},
    {"id": "usr_adm", "nome": "Patrícia Moura", "perfil": "administrativo", "email": "patricia@lessa.exemplo"},
    {"id": "usr_tra", "nome": "Júlio Ramos", "perfil": "trafego", "email": "julio@lessa.exemplo"},
    {"id": "usr_man", "nome": "Edson Pires", "perfil": "manutencao", "email": "edson@lessa.exemplo"},
    {"id": "usr_cli", "nome": "Renata Duarte", "perfil": "cliente", "cliente_id": "cli_pedra_alta",
     "email": "renata.duarte@pedraalta.exemplo"},
    # Admin da empresa (demanda 006, RN-32): fixa, sem sorteio, para não mudar o resto da massa.
    {"id": "usr_admin", "nome": "Marcela Bastos", "perfil": "administrador", "email": "marcela@lessa.exemplo"},
]

# ---------------------------------------------------------------- clientes e contratos
clientes = [
    {"id": "cli_pedra_alta", "nome": "Mineração Pedra Alta", "cnpj": "23.456.789/0001-01", "cidade": "Itabirito/MG",
     "contato": {"nome": "Renata Duarte", "cargo": "Analista de Facilities", "telefone": "(31) 90000-0101",
                 "email": "renata.duarte@pedraalta.exemplo"}},
    {"id": "cli_vertente", "nome": "Laticínios Vertente", "cnpj": "34.567.890/0001-12", "cidade": "Sete Lagoas/MG",
     "contato": {"nome": "Marcelo Antunes", "cargo": "Coordenador de RH", "telefone": "(31) 90000-0202",
                 "email": "marcelo.antunes@vertente.exemplo"}},
    {"id": "cli_ferrovale", "nome": "Metalúrgica Ferrovale", "cnpj": "45.678.901/0001-23", "cidade": "Betim/MG",
     "contato": {"nome": "Sílvia Rangel", "cargo": "Compras", "telefone": "(31) 90000-0303",
                 "email": "silvia.rangel@ferrovale.exemplo"}},
    {"id": "cli_atlas", "nome": "Atlas Log — Centro de Distribuição", "cnpj": "56.789.012/0001-34", "cidade": "Contagem/MG",
     "contato": {"nome": "Diego Furtado", "cargo": "Gerente Administrativo", "telefone": "(31) 90000-0404",
                 "email": "diego.furtado@atlaslog.exemplo"}},
    {"id": "cli_vida_plena", "nome": "Hospital Vida Plena", "cnpj": "67.890.123/0001-45", "cidade": "Belo Horizonte/MG",
     "contato": {"nome": "Enf. Cláudia Reis", "cargo": "Gestão de Pessoas", "telefone": "(31) 90000-0505",
                 "email": "claudia.reis@vidaplena.exemplo"}},
]
contratos = [
    {"id": "ctr_001", "cliente_id": "cli_pedra_alta", "numero": "CT-2024-007",
     "objeto": "Transporte de funcionários — 3 turnos, todos os dias",
     "vigencia_inicio": "2024-03-01", "vigencia_fim": "2027-02-28", "status": "ativo", "dias_operacao": "todos os dias",
     "turnos": [{"codigo": "A", "inicio": "06:00", "fim": "14:00"}, {"codigo": "B", "inicio": "14:00", "fim": "22:00"},
                {"codigo": "C", "inicio": "22:00", "fim": "06:00"}],
     "cobranca": {"modelo": "fixo_mensal_por_veiculo", "valor_mensal_por_veiculo": 58500.00,
                  "valor_viagem_extra": 890.00, "glosa_viagem_nao_realizada": 650.00, "glosa_atraso": 150.00},
     "tolerancia_atraso_min": 10, "reajuste": {"indice": "IPCA", "data_base": "01/03", "proximo": "2027-03-01"},
     "exigencias": {"idade_maxima_veiculo_anos": 8, "tipo_veiculo": "onibus", "ar_condicionado": True,
                    "outras": ["Cinto de segurança em todos os assentos",
                               "Motorista com curso de transporte coletivo válido",
                               "Relatório mensal de pontualidade e ocupação"]}},
    {"id": "ctr_002", "cliente_id": "cli_vertente", "numero": "CT-2025-002",
     "objeto": "Transporte de funcionários — 2 turnos, segunda a sábado",
     "vigencia_inicio": "2025-01-15", "vigencia_fim": "2026-12-31", "status": "ativo", "dias_operacao": "segunda a sábado",
     "turnos": [{"codigo": "1º", "inicio": "05:00", "fim": "13:20"}, {"codigo": "2º", "inicio": "13:20", "fim": "21:40"}],
     "cobranca": {"modelo": "por_viagem", "valor_por_viagem": 215.00, "valor_viagem_extra": 215.00},
     "tolerancia_atraso_min": 15, "reajuste": {"indice": "INPC", "data_base": "01/01", "proximo": "2027-01-01"},
     "exigencias": {"idade_maxima_veiculo_anos": 10, "tipo_veiculo": "micro", "ar_condicionado": False, "outras": []}},
    {"id": "ctr_003", "cliente_id": "cli_ferrovale", "numero": "CT-2023-011",
     "objeto": "Transporte de funcionários — 2 turnos, segunda a sexta",
     "vigencia_inicio": "2023-07-01", "vigencia_fim": "2028-06-30", "status": "ativo",
     "observacao": "Prorrogado por aditivo nº 2 até 30/06/2028", "dias_operacao": "segunda a sexta",
     "turnos": [{"codigo": "1º", "inicio": "06:00", "fim": "15:00"}, {"codigo": "2º", "inicio": "15:00", "fim": "23:48"}],
     "cobranca": {"modelo": "por_km", "valor_por_km": 13.60, "minimo_mensal": 80000.00},
     "tolerancia_atraso_min": 10, "reajuste": {"indice": "IPCA", "data_base": "01/07", "proximo": "2027-07-01"},
     "exigencias": {"idade_maxima_veiculo_anos": 10, "tipo_veiculo": "onibus", "ar_condicionado": False, "outras": []}},
    {"id": "ctr_004", "cliente_id": "cli_atlas", "numero": "CT-2025-009",
     "objeto": "Transporte do turno administrativo — segunda a sexta",
     "vigencia_inicio": "2025-11-01", "vigencia_fim": "2027-10-31", "status": "ativo", "dias_operacao": "segunda a sexta",
     "turnos": [{"codigo": "ADM", "inicio": "08:00", "fim": "18:00"}],
     "cobranca": {"modelo": "fixo_mensal_por_veiculo", "valores_por_tipo": {"micro": 13800.00, "van": 10400.00},
                  "valor_viagem_extra": 380.00},
     "tolerancia_atraso_min": 15, "reajuste": {"indice": "IPCA", "data_base": "01/11", "proximo": "2026-11-01"},
     "exigencias": {"idade_maxima_veiculo_anos": 6, "tipo_veiculo": "micro ou van", "ar_condicionado": True, "outras": []}},
    {"id": "ctr_005", "cliente_id": "cli_vida_plena", "numero": "CT-2026-001",
     "objeto": "Transporte de plantonistas — 12x36, todos os dias",
     "vigencia_inicio": "2026-02-01", "vigencia_fim": "2027-01-31", "status": "ativo", "dias_operacao": "todos os dias",
     "turnos": [{"codigo": "Diurno", "inicio": "07:00", "fim": "19:00"}, {"codigo": "Noturno", "inicio": "19:00", "fim": "07:00"}],
     "cobranca": {"modelo": "por_viagem", "valor_por_viagem": 180.00, "valor_viagem_extra": 180.00},
     "tolerancia_atraso_min": 10, "reajuste": {"indice": "IPCA", "data_base": "01/02", "proximo": "2027-02-01"},
     "exigencias": {"idade_maxima_veiculo_anos": 7, "tipo_veiculo": "van", "ar_condicionado": True, "outras": []}},
]
CTR = {c["id"]: c for c in contratos}
CLI = {c["id"]: c for c in clientes}

# ---------------------------------------------------------------- frota
modelos = {
    "onibus": [("Mercedes-Benz OF-1721 / Caio Apache Vip", 46), ("Volkswagen 17.230 OD / Marcopolo Torino", 44),
               ("Mercedes-Benz O-500 U / Caio Millennium", 46)],
    "micro": [("Volare W9 Fly", 30), ("Volare V8L", 32)],
    "van": [("Mercedes-Benz Sprinter 416 Executiva", 19), ("Renault Master Executive", 16)],
}
frota_def = [("1001", "onibus", 2019), ("1002", "onibus", 2018), ("1003", "onibus", 2021), ("1004", "onibus", 2022),
             ("1005", "onibus", 2020), ("1006", "onibus", 2019), ("1007", "onibus", 2023), ("1008", "onibus", 2016),
             ("1009", "onibus", 2017), ("1010", "onibus", 2024), ("1011", "onibus", 2018),
             ("1012", "micro", 2022), ("1013", "micro", 2019), ("1014", "micro", 2020), ("1015", "micro", 2021),
             ("1016", "van", 2023), ("1017", "van", 2021), ("1018", "van", 2024)]
consumo_ref = {"onibus": 2.6, "micro": 4.2, "van": 7.5}
ACESSIVEIS = {"1007", "1010", "1016", "1018"}
veiculos = []
for pref, tipo, ano in frota_def:
    modelo, cap = random.choice(modelos[tipo])
    km_ano = {"onibus": 82000, "micro": 61000, "van": 54000}[tipo]
    veiculos.append({
        "id": f"vei_{pref}", "prefixo": pref, "placa": placa(), "tipo": tipo, "modelo": modelo,
        "ano_fabricacao": ano, "idade_anos": 2026 - ano, "capacidade": cap,
        "km_atual": int((2026 - ano + 0.75) * km_ano * random.uniform(0.85, 1.1)),
        "ar_condicionado": tipo != "micro" or ano >= 2021,
        # Elevador para cadeirante: fixo, sem sorteio, para não mudar o resto da massa (demanda 005).
        "acessibilidade": pref in ACESSIVEIS,
        "status": "disponivel", "linha_padrao_id": None,
        "rastreador": f"RAS-{random.randint(100000, 999999)}",
        "consumo_medio_km_l_30d": round(consumo_ref[tipo] * random.uniform(0.96, 1.04), 2),
        "consumo_referencia_km_l": consumo_ref[tipo],
    })
VEI = {v["prefixo"]: v for v in veiculos}
VEI["1004"]["consumo_medio_km_l_30d"] = 2.13   # anomalia: queda de ~18%

# ---------------------------------------------------------------- linhas e pontos
linhas_def = [
    ("lin_101", "ctr_001", "101", "Contagem (Eldorado) → Mina Pedra Alta", 62, 75, "1001",
     ["Praça do Eldorado", "Av. João César de Oliveira, 2500", "Trevo do Riacho", "Posto da BR-040 (km 530)"]),
    ("lin_102", "ctr_001", "102", "BH (Barreiro) → Mina Pedra Alta", 48, 65, "1002",
     ["Estação Barreiro", "Av. Afonso Vaz de Melo, 900", "Praça do Cardoso", "Trevo de Ouro Preto"]),
    ("lin_103", "ctr_001", "103", "Nova Lima (Centro) → Mina Pedra Alta", 31, 45, "1003",
     ["Praça Bernardino de Lima", "Bairro Cristais", "Honório Bicalho"]),
    ("lin_104", "ctr_001", "104", "Itabirito (Centro) → Mina Pedra Alta", 14, 30, "1004",
     ["Rodoviária de Itabirito", "Praça da Matriz", "Bairro Santa Rita"]),
    ("lin_201", "ctr_002", "201", "Sete Lagoas (Centro) → Fábrica Vertente", 12, 30, "1013",
     ["Praça Tiradentes", "Bairro Progresso", "Av. Prefeito Alberto Moura, 3000"]),
    ("lin_202", "ctr_002", "202", "Prudente de Morais → Fábrica Vertente", 22, 35, "1014",
     ["Praça da Igreja (Prudente)", "Trevo da MG-424", "Bairro Jardim Arizona"]),
    ("lin_301", "ctr_003", "301", "Betim (Centro) → Ferrovale", 28, 40, "1005",
     ["Terminal Betim Centro", "Bairro Angola", "Av. Juiz Marco Túlio Isaac, 1500"]),
    ("lin_302", "ctr_003", "302", "Contagem (Cidade Industrial) → Ferrovale", 22, 40, "1009",
     ["Praça da CEMIG", "Av. Babita Camargos, 800", "Bairro Jardim Riacho", "Trevo de Betim"]),
    ("lin_303", "ctr_003", "303", "Igarapé → Ferrovale", 25, 40, "1006",
     ["Praça da Matriz (Igarapé)", "Bairro Pousada Del Rey", "Trevo da Fernão Dias"]),
    ("lin_401", "ctr_004", "401", "BH (Estação Vilarinho) → CD Atlas", 24, 45, "1012",
     ["Estação Vilarinho", "Av. Cristiano Machado, 7000", "Anel Rodoviário (km 15)"]),
    ("lin_402", "ctr_004", "402", "Contagem (Centro) → CD Atlas", 11, 25, "1016",
     ["Praça Silviano Brandão", "Bairro Bandeirantes"]),
    ("lin_501", "ctr_005", "501", "BH (Estação Central) → Hospital Vida Plena", 10, 35, "1017",
     ["Estação Central", "Praça Raul Soares", "Av. do Contorno, 9000"]),
]
destinos = {"ctr_001": (-20.2580, -43.8010), "ctr_002": (-19.4400, -44.2200), "ctr_003": (-19.9700, -44.1500),
            "ctr_004": (-19.8900, -44.0300), "ctr_005": (-19.9350, -43.9300)}
origens = {"lin_101": (-19.9420, -44.0390), "lin_102": (-19.9780, -44.0210), "lin_103": (-19.9850, -43.8460),
           "lin_104": (-20.2530, -43.8020), "lin_201": (-19.4660, -44.2470), "lin_202": (-19.4780, -44.1560),
           "lin_301": (-19.9680, -44.1980), "lin_302": (-19.9410, -44.0480), "lin_303": (-20.0710, -44.3010),
           "lin_401": (-19.8240, -43.9490), "lin_402": (-19.9180, -44.0840), "lin_501": (-19.9170, -43.9330)}
linhas, pontos = [], []
for lid, cid, cod, nome, km, dur, pref, pts in linhas_def:
    o, d = origens[lid], destinos[cid]
    n = len(pts)
    janela = int(dur * 0.55)
    for i, p in enumerate(pts):
        f = i / max(1, n)
        pontos.append({"id": f"pto_{cod}_{i + 1}", "linha_id": lid, "ordem": i + 1, "nome": p,
                       "minutos_antes_chegada": dur - int(janela * f) if i else dur,
                       "lat": round(o[0] + (d[0] - o[0]) * f * 0.55, 5), "lng": round(o[1] + (d[1] - o[1]) * f * 0.55, 5)})
    pontos.append({"id": f"pto_{cod}_dest", "linha_id": lid, "ordem": n + 1,
                   "nome": f"Portaria — {CLI[CTR[cid]['cliente_id']]['nome']}", "minutos_antes_chegada": 0,
                   "lat": d[0], "lng": d[1], "destino": True})
    linhas.append({"id": lid, "contrato_id": cid, "codigo": cod, "nome": nome, "km_por_viagem": km, "duracao_min": dur,
                   "veiculo_padrao": pref, "turnos": [tt["codigo"] for tt in CTR[cid]["turnos"]]})
    VEI[pref]["linha_padrao_id"] = lid
LIN = {l["id"]: l for l in linhas}

# ---------------------------------------------------------------- motoristas
motoristas = []


def novo_motorista(status="ativo", obs=None):
    i = len(motoristas) + 1
    adm = date(random.randint(2008, 2025), random.randint(1, 12), random.randint(1, 28))
    m = {"id": f"mot_{i:03d}", "nome": nome_motorista(), "cpf": cpf_mascarado(),
         "telefone": f"(31) 90000-{1000 + i:04d}", "admissao": adm.isoformat(), "status": status,
         "cnh": {"numero": f"*******{random.randint(1000, 9999)}", "categoria": random.choice(["D", "D", "E"]),
                 "validade": (HOJE + timedelta(days=random.randint(120, 1700))).isoformat(), "ear": True},
         "curso_transporte_coletivo_validade": (HOJE + timedelta(days=random.randint(90, 1500))).isoformat(),
         "toxicologico_validade": (HOJE + timedelta(days=random.randint(60, 850))).isoformat(),
         "jornada_semana": {"horas_trabalhadas": random.randint(36, 43), "limite_configurado": LIMITE_SEMANAL_H,
                            "intervalos_ok": True},
         "observacao": obs}
    motoristas.append(m)
    return m


escala_base = {}
for l in linhas:
    for tc in l["turnos"]:
        escala_base[(l["id"], tc)] = novo_motorista()["id"]
for _ in range(2):
    novo_motorista("folga", "Equipe 12x36 do Hospital Vida Plena — folga hoje")
folguista1 = novo_motorista("ativo", "Folguista / reserva — sem escala fixa")["id"]
folguista2 = novo_motorista("ativo", "Folguista / reserva — sem escala fixa")["id"]
m_ferias = novo_motorista("ferias", "Férias de 21/09 a 20/10/2026")
m_ferias["jornada_semana"]["horas_trabalhadas"] = 0
MOT = {m["id"]: m for m in motoristas}
for f in (folguista1, folguista2):
    MOT[f]["jornada_semana"]["horas_trabalhadas"] = random.randint(20, 30)

mot_toxico = escala_base[("lin_103", "C")]
MOT[mot_toxico]["toxicologico_validade"] = "2026-10-05"
mot_cnh = escala_base[("lin_301", "2º")]
MOT[mot_cnh]["cnh"]["validade"] = "2026-10-20"
mot_app = escala_base[("lin_401", "ADM")]          # personagem do app do motorista
MOT[mot_app]["curso_transporte_coletivo_validade"] = "2026-11-03"
mot_extra = escala_base[("lin_402", "ADM")]
MOT[mot_extra]["jornada_semana"].update({"horas_trabalhadas": 47, "intervalos_ok": False,
                                         "observacao": "Fez 3 viagens extras na semana; intervalo de 9h40 entre jornadas em 02/10"})

# ---------------------------------------------------------------- passageiros
passageiros, roster = [], {}
for l in linhas:
    cap = VEI[l["veiculo_padrao"]]["capacidade"]
    pts_l = [p for p in pontos if p["linha_id"] == l["id"] and not p.get("destino")]
    for tc in l["turnos"]:
        ids = []
        for _ in range(int(cap * random.uniform(0.70, 0.95))):
            pid = f"pas_{len(passageiros) + 1:04d}"
            passageiros.append({"id": pid, "nome": nome_pessoa(), "matricula": f"{random.randint(10000, 99999)}",
                                "cliente_id": CTR[l["contrato_id"]]["cliente_id"], "linha_id": l["id"], "turno": tc,
                                "ponto_id": random.choice(pts_l)["id"], "ativo": True})
            ids.append(pid)
        roster[(l["id"], tc)] = ids
PAS = {p["id"]: p for p in passageiros}

# ---------------------------------------------------------------- viagens de hoje
viagens = []
dias_semana_ok = {"todos os dias": range(7), "segunda a sábado": range(6), "segunda a sexta": range(5)}


def add_viagem(l, tt, sentido, saida, chegada, tipo="regular", obs=None):
    v = {"id": None, "data": HOJE.isoformat(), "contrato_id": l["contrato_id"], "linha_id": l["id"],
         "turno": tt["codigo"], "sentido": sentido, "tipo": tipo,
         "saida_prevista": iso(saida), "chegada_prevista": iso(chegada), "saida_real": None, "chegada_real": None,
         "motorista_id": escala_base[(l["id"], tt["codigo"])], "veiculo_prefixo": l["veiculo_padrao"],
         "status": "programada", "atraso_min": 0, "passageiros_previstos": len(roster[(l["id"], tt["codigo"])]),
         "passageiros_embarcados": None, "km_previsto": l["km_por_viagem"], "km_inicial": None, "km_final": None,
         "checklist_ok": None, "ocorrencias": [], "conflitos": [], "observacao": obs}
    viagens.append(v)
    return v


for l in linhas:
    c = CTR[l["contrato_id"]]
    if HOJE.weekday() not in dias_semana_ok[c["dias_operacao"]]:
        continue
    dur = timedelta(minutes=l["duracao_min"])
    for tt in c["turnos"]:
        chegada_ida = at(HOJE, tt["inicio"]) - timedelta(minutes=10)
        add_viagem(l, tt, "ida", chegada_ida - dur, chegada_ida)
        saida_volta = at(HOJE, tt["fim"]) + timedelta(minutes=5)   # turno que cruza a meia-noite: volta do turno de ontem
        add_viagem(l, tt, "volta", saida_volta, saida_volta + dur)
viagens.sort(key=lambda v: v["saida_prevista"])
extra = add_viagem(LIN["lin_402"], CTR["ctr_004"]["turnos"][0], "volta", at(HOJE, "17:40"), at(HOJE, "18:20"), tipo="extra",
                   obs="Viagem extra solicitada pelo cliente (equipe de inventário) — e-mail de 05/10")
extra["passageiros_previstos"] = 12
extra["km_previsto"] = 14
for i, v in enumerate(viagens):
    v["id"] = f"V-{HOJE.strftime('%Y%m%d')}-{i + 1:03d}"


def viagem(linha, turno, sentido, tipo="regular"):
    return next(v for v in viagens if v["linha_id"] == linha and v["turno"] == turno and v["sentido"] == sentido
                and v["tipo"] == tipo)


for v in viagens:
    sp, cp = datetime.fromisoformat(v["saida_prevista"]), datetime.fromisoformat(v["chegada_prevista"])
    if cp <= REF:
        v["status"] = "concluida"
        v["saida_real"] = iso(sp + timedelta(minutes=random.choice([-2, 0, 1, 2, 3])))
        v["chegada_real"] = iso(cp + timedelta(minutes=random.choice([-3, -1, 0, 2, 4])))
    elif sp <= REF:
        v["status"] = "em_andamento"
        v["saida_real"] = iso(sp + timedelta(minutes=random.choice([0, 1, 3])))
    if v["status"] != "programada":
        v["checklist_ok"] = True
        v["passageiros_embarcados"] = v["passageiros_previstos"] - random.randint(0, 4 if v["status"] == "concluida" else 3)

v_falta = next(v for v in viagens if v["linha_id"] == "lin_201" and v["turno"] == "1º" and v["sentido"] == "ida")
v_falta["passageiros_embarcados"] = min(v_falta["passageiros_embarcados"], v_falta["passageiros_previstos"] - 1)

# ---------------------------------------------------------------- histórias da manhã
ocorrencias = []


def oc(tipo, gravidade, quando, desc, status, viagem=None, veiculo=None, motorista=None, os_id=None, historico=None):
    o = {"id": None, "tipo": tipo, "gravidade": gravidade, "data_hora": iso(quando), "descricao": desc, "status": status,
         "viagem_id": viagem, "veiculo_prefixo": veiculo, "motorista_id": motorista, "os_id": os_id,
         "registrado_por": "motorista (app)" if viagem else "tráfego", "responsavel": "Júlio Ramos (tráfego)",
         "historico": historico or [{"quando": iso(quando), "quem": "motorista (app)" if viagem else "Júlio Ramos",
                                     "o_que": "Ocorrência registrada"}]}
    ocorrencias.append(o)
    return o


# 1) atraso de 14 min na linha 102 (ida turno A), acima da tolerância de 10 min
v = viagem("lin_102", "A", "ida")
cp = datetime.fromisoformat(v["chegada_prevista"])
v["chegada_real"], v["atraso_min"] = iso(cp + timedelta(minutes=14)), 14
oc("atraso", "media", cp + timedelta(minutes=14), "Trânsito intenso no Anel Rodoviário (acidente na pista). "
   "Chegada 14 min após o previsto — acima da tolerância do contrato (10 min).", "aberta",
   viagem=v["id"], veiculo="1002", motorista=v["motorista_id"])

# 2) quebra do 1009 na linha 302 (ida 1º turno), socorro com o reserva 1007 — viagem em dois trechos
v007 = viagem("lin_302", "1º", "ida")
sp = datetime.fromisoformat(v007["saida_prevista"])
cp = datetime.fromisoformat(v007["chegada_prevista"])
v007.update({"saida_real": iso(sp), "chegada_real": iso(cp + timedelta(minutes=41)), "atraso_min": 41,
             "veiculo_prefixo": "1007", "veiculo_original_prefixo": "1009",
             "observacao": "O 1009 quebrou no ponto 2 (Av. Babita Camargos, 800) às 05:28. "
                           "Passageiros seguiram no reserva 1007, que chegou ao ponto às 06:05."})
oc("quebra", "alta", at(HOJE, "05:28"), "Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 "
   "(Av. Babita Camargos, 800). 14 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados "
   "nos pontos 3 e 4. Guincho acionado.", "em_tratamento", viagem=v007["id"], veiculo="1009",
   motorista=v007["motorista_id"], os_id="OS-0241",
   historico=[{"quando": "2026-10-06T05:29", "quem": "motorista (app)", "o_que": "Ocorrência de quebra registrada (um toque)"},
              {"quando": "2026-10-06T05:33", "quem": "Júlio Ramos", "o_que": "Reserva 1007 enviado da garagem"},
              {"quando": "2026-10-06T05:40", "quem": "Edson Pires", "o_que": "OS-0241 aberta"},
              {"quando": "2026-10-06T06:05", "quem": "motorista (app)", "o_que": "Passageiros transferidos para o 1007"}])
VEI["1009"]["status"] = "manutencao"

# 3) passageiro não estava no ponto
v = viagem("lin_201", "1º", "ida")
oc("passageiro", "baixa", at(HOJE, "04:31"), "Passageiro da lista não estava no ponto Bairro Progresso. "
   "Motorista aguardou 3 min e seguiu.", "aberta", viagem=v["id"], veiculo="1013", motorista=v["motorista_id"])
oc("objeto_esquecido", "baixa", datetime(2026, 10, 5, 22, 41), "Mochila preta esquecida no ônibus 1003 (linha 103). "
   "Guardada na garagem.", "resolvida", veiculo="1003")
oc("avaria", "media", datetime(2026, 10, 3, 14, 12), "Retrovisor direito quebrado em manobra no pátio do cliente "
   "(Ferrovale).", "resolvida", veiculo="1006", os_id="OS-0235")
oc("atraso", "media", datetime(2026, 10, 1, 6, 18), "Chuva forte na BR-040, atraso de 22 min (linha 101).",
   "resolvida", veiculo="1001")
for i, o in enumerate(sorted(ocorrencias, key=lambda x: x["data_hora"])):
    o["id"] = f"OC-{401 + i:04d}"
for v in viagens:
    v["ocorrencias"] = [o["id"] for o in ocorrencias if o["viagem_id"] == v["id"]]
OC_QUEBRA = next(o["id"] for o in ocorrencias if o["tipo"] == "quebra")

# ---------------------------------------------------------------- odômetros coerentes por veículo
for v in viagens:
    if v["status"] == "em_andamento":
        sp, cp = datetime.fromisoformat(v["saida_real"]), datetime.fromisoformat(v["chegada_prevista"])
        v["_frac"] = (REF - sp) / (cp - sp)
# trechos da viagem 007
km_1009_fim = VEI["1009"]["km_atual"]
trecho1_km = 7
trecho2_km = 16
v007["trechos"] = [
    {"veiculo_prefixo": "1009", "inicio": v007["saida_real"], "fim": "2026-10-06T05:28",
     "km_inicial": km_1009_fim - trecho1_km, "km_final": km_1009_fim, "observacao": "Quebrou no ponto 2"},
    {"veiculo_prefixo": "1007", "inicio": "2026-10-06T06:05", "fim": v007["chegada_real"],
     "km_inicial": VEI["1007"]["km_atual"] - trecho2_km, "km_final": VEI["1007"]["km_atual"],
     "observacao": "Saiu da garagem às 05:35 (16 km vazio até o ponto 2), seguiu até a portaria"},
]
v007["km_percorrido_com_passageiros"] = trecho1_km + trecho2_km
for pref, vei in VEI.items():
    vs = sorted([v for v in viagens if v["veiculo_prefixo"] == pref and v["status"] != "programada" and "trechos" not in v],
                key=lambda v: v["saida_real"])
    km = vei["km_atual"]
    for v in reversed(vs):
        if v["status"] == "em_andamento":
            rodado = round(v["km_previsto"] * v["_frac"])
            v["km_inicial"] = km - rodado
        else:
            v["km_final"] = km
            v["km_inicial"] = km - v["km_previsto"] - random.randint(0, 2)
        km = v["km_inicial"] - random.randint(0, 3)   # pequeno deslocamento entre viagens
for v in viagens:
    v.pop("_frac", None)

# status dos veículos e posição GPS
for v in viagens:
    if v["status"] == "em_andamento":
        VEI[v["veiculo_prefixo"]]["status"] = "em_viagem"
VEI["1015"]["status"] = "manutencao"
VEI["1011"]["status"] = "parado_documento"
for v in viagens:
    if v["status"] == "em_andamento":
        pts = [p for p in pontos if p["linha_id"] == v["linha_id"]]
        sp, cp = datetime.fromisoformat(v["saida_real"]), datetime.fromisoformat(v["chegada_prevista"])
        frac = (REF - sp) / (cp - sp)
        a, b = (pts[-1], pts[0]) if v["sentido"] == "volta" else (pts[0], pts[-1])
        v["posicao_atual"] = {"lat": round(a["lat"] + (b["lat"] - a["lat"]) * frac, 5),
                              "lng": round(a["lng"] + (b["lng"] - a["lng"]) * frac, 5),
                              "atualizado_em": "2026-10-06T06:39", "velocidade_kmh": random.randint(38, 72),
                              "eta": iso(cp + timedelta(minutes=random.choice([0, 2, 4]))),
                              "percentual_trajeto": round(frac * 100)}

# detalhes para as telas de viagem (A4) e do app (M1–M3)
checklist_modelo = [
    {"item": "Pneus (calibragem e desgaste)", "grave": True}, {"item": "Freios", "grave": True},
    {"item": "Luzes (faróis, setas, freio)", "grave": True}, {"item": "Portas e saída de emergência", "grave": True},
    {"item": "Extintor", "grave": True}, {"item": "Cintos de segurança", "grave": False},
    {"item": "Limpeza interna", "grave": False}, {"item": "Ar-condicionado", "grave": False},
    {"item": "Documentos do veículo a bordo", "grave": False},
]


def detalhar(v, problema=None):
    pts = [p for p in pontos if p["linha_id"] == v["linha_id"]]
    cp = datetime.fromisoformat(v["chegada_prevista"])
    v["pontos_previstos"] = [{"ponto_id": p["id"], "nome": p["nome"],
                              "horario_previsto": iso(cp - timedelta(minutes=p["minutos_antes_chegada"]))} for p in pts]
    v["lista_passageiros"] = [{"passageiro_id": pid, "nome": PAS[pid]["nome"], "matricula": PAS[pid]["matricula"],
                               "ponto_id": PAS[pid]["ponto_id"], "embarcou": None}
                              for pid in roster[(v["linha_id"], v["turno"])]]
    v["checklist"] = [{"item": c["item"], "grave": c["grave"], "resultado": "ok" if c["item"] != problema else "problema"}
                      for c in checklist_modelo]


detalhar(v007)
for i, p in enumerate(v007["lista_passageiros"]):
    p["embarcou"] = i < v007["passageiros_embarcados"]
    p["meio"] = "QR do crachá" if i % 5 else "lista (manual)"
antes_quebra = len([p for p in v007["lista_passageiros"] if p["embarcou"] and p["ponto_id"] in ("pto_302_1", "pto_302_2")])
oq = next(o for o in ocorrencias if o["id"] == OC_QUEBRA)
oq["descricao"] = oq["descricao"].replace("14 passageiros já embarcados", f"{antes_quebra} passageiros já embarcados")
v007["historico"] = [
    {"quando": "2026-10-06T05:02", "quem": "motorista (app)", "o_que": "Checklist concluído — tudo ok"},
    {"quando": "2026-10-06T05:10", "quem": "motorista (app)", "o_que": "Viagem iniciada com o 1009"},
    {"quando": "2026-10-06T05:28", "quem": "motorista (app)", "o_que": f"Ocorrência {OC_QUEBRA} (quebra)"},
    {"quando": "2026-10-06T05:33", "quem": "Júlio Ramos", "o_que": "Veículo trocado: 1009 → 1007"},
    {"quando": "2026-10-06T06:31", "quem": "motorista (app)", "o_que": "Chegada à portaria (atraso de 41 min)"},
]
v_app = viagem("lin_401", "ADM", "ida")
detalhar(v_app)

# ---------------------------------------------------------------- conflitos da escala
conflitos = []
afetadas_1009 = [v["id"] for v in viagens if v["veiculo_prefixo"] == "1009" and v["status"] == "programada"]
conflitos.append({"id": "CF-1", "tipo": "veiculo_indisponivel", "severidade": "bloqueante",
                  "mensagem": f"Ônibus 1009 está em manutenção (OS-0241) e continua escalado em {len(afetadas_1009)} viagens da linha 302.",
                  "viagens": afetadas_1009,
                  "sugestao": f"Trocar para o ônibus 1007 (reserva, {VEI['1007']['capacidade']} lugares, 2023 — atende a idade máxima de 10 anos do contrato).",
                  "acao": "trocar_veiculo"})
em_curso_tox = [v["id"] for v in viagens if v["motorista_id"] == mot_toxico and v["status"] == "em_andamento"]
eta_tox = hhmm(next(v for v in viagens if v["id"] in em_curso_tox)["posicao_atual"]["eta"])
futuras_tox = [v for v in viagens if v["motorista_id"] == mot_toxico and v["status"] == "programada"]
noite_tox = hhmm(futuras_tox[0]["saida_prevista"])
conflitos.append({"id": "CF-2", "tipo": "documento_vencido", "severidade": "bloqueante",
                  "mensagem": f"{MOT[mot_toxico]['nome']} está com o exame toxicológico vencido desde 05/10/2026, "
                              f"está dirigindo agora (volta do turno C, linha 103, chegada prevista às {eta_tox}) e está escalado hoje às {noite_tox}.",
                  "viagens": em_curso_tox + [v["id"] for v in futuras_tox],
                  "sugestao": f"Viagem em curso: não dá para trocar no meio do trajeto — confirmar a chegada e afastar até o exame. "
                              f"Viagem das {noite_tox}: escalar o folguista {MOT[folguista1]['nome']}.",
                  "acao": "trocar_motorista"})
v_adm_402 = viagem("lin_402", "ADM", "volta")
conflitos.append({"id": "CF-3", "tipo": "sobreposicao", "severidade": "bloqueante",
                  "mensagem": f"{MOT[mot_extra]['nome']} e a van 1016 estão em duas viagens ao mesmo tempo: "
                              "a extra das 17:40–18:20 e a volta regular das 18:05.",
                  "viagens": [extra["id"], v_adm_402["id"]],
                  "sugestao": f"Fazer a extra com a van 1018 (reserva) e o folguista {MOT[folguista2]['nome']}.",
                  "acao": "trocar_veiculo_e_motorista"})
conflitos.append({"id": "CF-4", "tipo": "idade_veiculo", "severidade": "aviso", "viagens": [], "veiculo_prefixo": "1002",
                  "mensagem": "Ônibus 1002 (2018) completa 8 anos — limite do contrato CT-2024-007 (Mineração Pedra Alta). "
                              "Planejar substituição até 31/12/2026 (regra a confirmar no contrato).",
                  "sugestao": "Avaliar o 1010 (2024) para a linha 102.", "acao": "nenhuma_hoje"})
for cf in conflitos:
    for vid in cf["viagens"]:
        next(v for v in viagens if v["id"] == vid)["conflitos"].append(cf["id"])

# ---------------------------------------------------------------- documentos
def doc(dono_tipo, dono_id, tipo, venc, numero=None):
    return {"dono_tipo": dono_tipo, "dono_id": dono_id, "tipo": tipo, "numero": numero, "vencimento": venc,
            "arquivo": f"{tipo.split(' (')[0].lower().replace(' ', '_').replace('/', '_')}.pdf"}


documentos = []
for v in veiculos:
    documentos += [
        doc("veiculo", v["prefixo"], "CRLV (licenciamento 2026)", (HOJE + timedelta(days=random.randint(90, 330))).isoformat()),
        doc("veiculo", v["prefixo"], "Seguro APP/RC", (HOJE + timedelta(days=random.randint(60, 360))).isoformat(),
            f"AP-{random.randint(100000, 999999)}"),
        doc("veiculo", v["prefixo"], "Licença/vistoria de fretamento (órgão estadual — a confirmar)",
            (HOJE + timedelta(days=random.randint(45, 300))).isoformat()),
        doc("veiculo", v["prefixo"], "Aferição do cronotacógrafo", (HOJE + timedelta(days=random.randint(40, 700))).isoformat()),
    ]


def set_venc(dono, tipo_prefix, venc):
    for d in documentos:
        if d["dono_id"] == dono and d["tipo"].startswith(tipo_prefix):
            d["vencimento"] = venc


set_venc("1011", "Licença/vistoria", "2026-09-30")
set_venc("1003", "Seguro", "2026-10-15")
set_venc("1006", "Aferição", "2026-10-28")
set_venc("1014", "CRLV", "2026-10-31")
for m in motoristas:
    documentos += [doc("motorista", m["id"], "CNH", m["cnh"]["validade"], m["cnh"]["numero"]),
                   doc("motorista", m["id"], "Curso de transporte coletivo de passageiros", m["curso_transporte_coletivo_validade"]),
                   doc("motorista", m["id"], "Exame toxicológico", m["toxicologico_validade"])]
documentos += [
    doc("empresa", "emp_lessa", "Registro/licença de fretamento (órgão estadual — a confirmar)", "2026-11-30"),
    doc("empresa", "emp_lessa", "Alvará de funcionamento", "2027-03-31"),
    doc("empresa", "emp_lessa", "Certidão de regularidade do FGTS (CRF)", "2026-10-18"),
    doc("empresa", "emp_lessa", "Certidão negativa de débitos federais (CND)", "2026-12-02"),
    doc("empresa", "emp_lessa", "Certidão negativa de débitos trabalhistas (CNDT)", "2027-03-29"),
]
for c in contratos:
    documentos.append(doc("contrato", c["id"], "Contrato assinado", c["vigencia_fim"], c["numero"]))
for i, d in enumerate(documentos):
    d["id"] = f"doc_{i + 1:04d}"
    dias = (date.fromisoformat(d["vencimento"]) - HOJE).days
    d["dias_para_vencer"] = dias
    d["situacao"] = "vencido" if dias < 0 else "critico" if dias <= 15 else "atencao" if dias <= 30 else "ok"

# ---------------------------------------------------------------- manutenção
planos = []
itens_plano = [("Troca de óleo do motor e filtros", 15000, 180), ("Lubrificação geral", 10000, None),
               ("Revisão de freios", 30000, None), ("Alinhamento e balanceamento", 20000, None),
               ("Revisão do ar-condicionado", None, 180)]
for v in veiculos:
    for item, km_int, dias_int in itens_plano:
        if item.startswith("Revisão do ar") and not v["ar_condicionado"]:
            continue
        p = {"veiculo_prefixo": v["prefixo"], "item": item, "intervalo_km": km_int, "intervalo_dias": dias_int}
        if km_int:
            ult = v["km_atual"] - random.randint(int(km_int * 0.1), int(km_int * 0.85))
            p.update({"ultimo_km": ult, "proximo_km": ult + km_int, "faltam_km": ult + km_int - v["km_atual"]})
        if dias_int:
            ud = HOJE - timedelta(days=random.randint(20, 150))
            p.update({"ultima_data": ud.isoformat(), "proxima_data": (ud + timedelta(days=dias_int)).isoformat()})
        planos.append(p)


def ajusta_plano(pref, item_prefix, faltam_km):
    for p in planos:
        if p["veiculo_prefixo"] == pref and p["item"].startswith(item_prefix):
            p["proximo_km"] = VEI[pref]["km_atual"] + faltam_km
            p["ultimo_km"] = p["proximo_km"] - p["intervalo_km"]
            p["faltam_km"] = faltam_km


ajusta_plano("1005", "Troca de óleo", 420)
ajusta_plano("1003", "Alinhamento", -1200)
ajusta_plano("1015", "Revisão de freios", -150)   # é a OS-0238 em execução
for p in planos:
    fk, pd = p.get("faltam_km"), p.get("proxima_data")
    dd = (date.fromisoformat(pd) - HOJE).days if pd else None
    if (fk is not None and fk < 0) or (dd is not None and dd < 0):
        p["situacao"] = "vencida"
    elif (fk is not None and fk <= 1000) or (dd is not None and dd <= 15):
        p["situacao"] = "proxima"
    else:
        p["situacao"] = "em_dia"

ordens = [
    {"id": "OS-0241", "veiculo_prefixo": "1009", "tipo": "corretiva", "origem": f"ocorrência {OC_QUEBRA} (quebra em viagem)",
     "descricao": "Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa.",
     "status": "em_diagnostico", "oficina": "Própria", "responsavel": "Edson Pires",
     "abertura": "2026-10-06T05:40", "previsao": "2026-10-07T12:00", "conclusao": None,
     "custo_pecas": None, "custo_mao_obra": None, "retrabalho": False, "impede_rodar": True},
    {"id": "OS-0240", "veiculo_prefixo": "1005", "tipo": "preventiva", "origem": "plano (troca de óleo — faltam 420 km)",
     "descricao": "Troca de óleo do motor e filtros (15.000 km). Agendada para quinta, sem viagens do 1005 no horário.",
     "status": "aberta", "oficina": "Própria", "responsavel": "Edson Pires", "abertura": "2026-10-05T16:10",
     "previsao": "2026-10-08T09:00", "conclusao": None, "custo_pecas": None, "custo_mao_obra": None,
     "retrabalho": False, "impede_rodar": False},
    {"id": "OS-0239", "veiculo_prefixo": "1017", "tipo": "corretiva", "origem": "checklist do motorista",
     "descricao": "Ar-condicionado do salão gelando pouco.", "status": "aberta",
     "oficina": "Terceirizada — Refrigeração Frio Bom (fictícia)", "responsavel": "Edson Pires",
     "abertura": "2026-10-05T19:55", "previsao": "2026-10-09T18:00", "conclusao": None,
     "custo_pecas": None, "custo_mao_obra": None, "retrabalho": False, "impede_rodar": False},
    {"id": "OS-0238", "veiculo_prefixo": "1015", "tipo": "preventiva", "origem": "plano (revisão de freios — vencida há 150 km)",
     "descricao": "Revisão de freios + lubrificação geral.", "status": "em_execucao", "oficina": "Própria",
     "responsavel": "Edson Pires", "abertura": "2026-10-05T08:00", "previsao": "2026-10-06T17:00", "conclusao": None,
     "custo_pecas": 1840.00, "custo_mao_obra": None, "retrabalho": False, "impede_rodar": True},
    {"id": "OS-0236", "veiculo_prefixo": "1008", "tipo": "corretiva", "origem": "tráfego",
     "descricao": "Ruído na suspensão traseira (não impede rodar). Bucha da barra estabilizadora.",
     "status": "aguardando_peca", "oficina": "Terceirizada — Oficina Diesel Forte (fictícia)", "responsavel": "Edson Pires",
     "abertura": "2026-10-02T10:20", "previsao": "2026-10-09T18:00", "conclusao": None,
     "custo_pecas": 1290.00, "custo_mao_obra": None, "retrabalho": False, "impede_rodar": False},
    {"id": "OS-0235", "veiculo_prefixo": "1006", "tipo": "corretiva", "origem": "ocorrência OC-0402 (avaria no pátio do cliente)",
     "descricao": "Troca do retrovisor direito.", "status": "concluida", "oficina": "Própria", "responsavel": "Edson Pires",
     "abertura": "2026-10-03T15:00", "previsao": "2026-10-04T12:00", "conclusao": "2026-10-04T10:30",
     "custo_pecas": 680.00, "custo_mao_obra": 120.00, "retrabalho": False, "impede_rodar": False},
    {"id": "OS-0233", "veiculo_prefixo": "1003", "tipo": "corretiva", "origem": "checklist do motorista",
     "descricao": "Pneu dianteiro esquerdo com desgaste irregular — troca de 2 pneus.", "status": "concluida",
     "oficina": "Própria", "responsavel": "Edson Pires", "abertura": "2026-10-01T07:30", "previsao": "2026-10-01T15:00",
     "conclusao": "2026-10-01T13:10", "custo_pecas": 4600.00, "custo_mao_obra": 150.00, "retrabalho": False,
     "impede_rodar": False, "observacao": "Alinhamento do 1003 está vencido (−1.200 km) — provável causa."},
    {"id": "OS-0231", "veiculo_prefixo": "1008", "tipo": "corretiva", "origem": "tráfego",
     "descricao": "Freio traseiro chiando — reaberta 2 dias após a conclusão.", "status": "concluida",
     "oficina": "Terceirizada — Oficina Diesel Forte (fictícia)", "responsavel": "Edson Pires",
     "abertura": "2026-09-26T09:00", "previsao": "2026-09-27T18:00", "conclusao": "2026-09-30T16:00",
     "custo_pecas": 950.00, "custo_mao_obra": 600.00, "retrabalho": True, "impede_rodar": True},
    {"id": "OS-0230", "veiculo_prefixo": "1012", "tipo": "preventiva", "origem": "plano (lubrificação)",
     "descricao": "Lubrificação geral.", "status": "cancelada", "oficina": "Própria", "responsavel": "Edson Pires",
     "abertura": "2026-09-25T08:00", "previsao": None, "conclusao": None, "custo_pecas": None, "custo_mao_obra": None,
     "retrabalho": False, "impede_rodar": False, "motivo_cancelamento": "Duplicada (feita junto com a OS-0228)."},
]
transicoes_os = {
    "aberta": ["em_diagnostico", "em_execucao", "cancelada"],
    "em_diagnostico": ["aguardando_peca", "em_execucao", "cancelada"],
    "aguardando_peca": ["em_execucao", "cancelada"],
    "em_execucao": ["aguardando_peca", "concluida"],
    "concluida": ["em_diagnostico"],   # reabrir: volta para diagnóstico e marca RETRABALHO
    "cancelada": [],
}
regras_os = {
    "concluir_exige": ["custo_pecas", "custo_mao_obra", "km_do_veiculo"],
    "veiculo_indisponivel_quando": "existe OS com impede_rodar = true em qualquer status aberto, ou OS em execução",
    "mensagem_transicao_invalida": "Antes de concluir, a OS precisa passar por Em execução.",
    "mensagem_campos_faltando": "Para concluir, informe custo de peças, mão de obra e o km do veículo.",
}

# ---------------------------------------------------------------- multas
multas = [
    {"id": "MUL-031", "veiculo_prefixo": "1004", "data_hora_infracao": "2026-09-18T13:22",
     "local": "BR-040, km 562 (fictício)", "descricao": "Velocidade até 20% acima da máxima", "valor": 130.16, "pontos": 4,
     "motorista_sugerido_id": escala_base[("lin_104", "B")],
     "como_sugerido": "Escala de 18/09: ida do turno B da linha 104 (13:20–13:50) com o 1004",
     "prazo_indicacao_condutor": "2026-10-20", "status": "aguardando_indicacao"},
    {"id": "MUL-030", "veiculo_prefixo": "1013", "data_hora_infracao": "2026-09-09T04:41",
     "local": "Av. Prefeito Alberto Moura (fictício)", "descricao": "Avançar sinal vermelho", "valor": 293.47, "pontos": 7,
     "motorista_sugerido_id": escala_base[("lin_201", "1º")],
     "como_sugerido": "Escala de 09/09: ida do 1º turno da linha 201 (04:20–04:50) com o 1013",
     "prazo_indicacao_condutor": "2026-10-09", "status": "aguardando_indicacao"},
    {"id": "MUL-027", "veiculo_prefixo": "1001", "data_hora_infracao": "2026-08-14T15:40",
     "local": "Anel Rodoviário (fictício)", "descricao": "Estacionar em local proibido", "valor": 195.23, "pontos": 5,
     "motorista_sugerido_id": escala_base[("lin_101", "A")], "como_sugerido": "Escala de 14/08",
     "prazo_indicacao_condutor": "2026-09-15", "status": "condutor_indicado"},
]
regra_sugestao_multa = "Motorista escalado no veículo entre 30 min antes da saída e 30 min depois da chegada da viagem."

# ---------------------------------------------------------------- medição de setembro/2026
SET_INI = date(2026, 9, 1)
FERIADOS = {date(2026, 9, 7)}


def dias_lista(contrato):
    ok = dias_semana_ok[contrato["dias_operacao"]]
    return [SET_INI + timedelta(days=i) for i in range(30)
            if (SET_INI + timedelta(days=i)).weekday() in ok
            and not (contrato["dias_operacao"] == "segunda a sexta" and SET_INI + timedelta(days=i) in FERIADOS)]


def plano_do_dia(d):
    itens = []
    for l in linhas:
        c = CTR[l["contrato_id"]]
        if d.weekday() not in dias_semana_ok[c["dias_operacao"]]:
            continue
        if c["dias_operacao"] == "segunda a sexta" and d in FERIADOS:
            continue
        dur = timedelta(minutes=l["duracao_min"])
        for tt in c["turnos"]:
            chegada = at(d, tt["inicio"]) - timedelta(minutes=10)
            itens.append((chegada - dur, l["id"], tt["codigo"], "ida"))
            itens.append((at(d, tt["fim"]) + timedelta(minutes=5), l["id"], tt["codigo"], "volta"))
    itens.sort(key=lambda x: x[0])
    return itens


def sorteia_viagem(d, ls):
    plano = plano_do_dia(d)
    idx = random.choice([i for i, x in enumerate(plano) if x[1] in {l["id"] for l in ls}])
    _, lid, tc, sent = plano[idx]
    return f"V-{d.strftime('%Y%m%d')}-{idx + 1:03d}", LIN[lid]["codigo"], tc, sent


ajustes_medicao = {"ctr_001": (4, 3, 7), "ctr_002": (1, 2, 2), "ctr_003": (0, 0, 3), "ctr_004": (0, 1, 0), "ctr_005": (0, 4, 1)}
status_medicao = {"ctr_001": ("em_conferencia", None), "ctr_002": ("enviada_ao_cliente", None), "ctr_003": ("aprovada", None),
                  "ctr_004": ("faturada", "NF 1.284"), "ctr_005": ("rascunho", None)}
motivos_nr = ["Quebra do veículo sem reserva disponível a tempo", "Motorista faltou sem aviso",
              "Pneu furado na saída da garagem", "Via interditada pela polícia (manifestação)"]
motivos_atr = ["Trânsito intenso", "Chuva forte", "Acidente na via", "Bloqueio na via (obra) autorizado pelo cliente",
               "Saída atrasada da garagem", "Passageiro passou mal no trajeto", "Desvio por obra"]
medicoes, rentabilidade = [], []
for c in contratos:
    ls = [l for l in linhas if l["contrato_id"] == c["id"]]
    dl = dias_lista(c)
    prev = sum(len(l["turnos"]) * 2 for l in ls) * len(dl)
    nr, ex, atr = ajustes_medicao[c["id"]]
    real = prev - nr
    km_linha = round((real + ex) * sum(l["km_por_viagem"] for l in ls) / len(ls))
    cob = c["cobranca"]
    itens = []
    if cob["modelo"] == "fixo_mensal_por_veiculo":
        if "valor_mensal_por_veiculo" in cob:
            itens.append({"descricao": f"Valor mensal — {len(ls)} veículos × {brl(cob['valor_mensal_por_veiculo'])}",
                          "valor": len(ls) * cob["valor_mensal_por_veiculo"]})
        else:
            for l in ls:
                tp = VEI[l["veiculo_padrao"]]["tipo"]
                itens.append({"descricao": f"Valor mensal — veículo {l['veiculo_padrao']} ({tp}), linha {l['codigo']}",
                              "valor": cob["valores_por_tipo"][tp]})
        if ex:
            itens.append({"descricao": f"Viagens extras — {ex} × {brl(cob['valor_viagem_extra'])}", "valor": ex * cob["valor_viagem_extra"]})
        if nr and cob.get("glosa_viagem_nao_realizada"):
            itens.append({"descricao": f"Glosa — {nr} viagens não realizadas × {brl(cob['glosa_viagem_nao_realizada'])}",
                          "valor": -nr * cob["glosa_viagem_nao_realizada"]})
        if atr and cob.get("glosa_atraso"):
            itens.append({"descricao": f"Glosa — {atr} atrasos acima da tolerância × {brl(cob['glosa_atraso'])}",
                          "valor": -atr * cob["glosa_atraso"]})
    elif cob["modelo"] == "por_viagem":
        itens.append({"descricao": f"Viagens realizadas — {real} × {brl(cob['valor_por_viagem'])}", "valor": real * cob["valor_por_viagem"]})
        if ex:
            itens.append({"descricao": f"Viagens extras — {ex} × {brl(cob['valor_viagem_extra'])}", "valor": ex * cob["valor_viagem_extra"]})
    else:
        bruto = round(km_linha * cob["valor_por_km"], 2)
        itens.append({"descricao": f"Km rodados em linha — {milhar(km_linha)} km × {brl(cob['valor_por_km'])}", "valor": bruto})
        if bruto < cob["minimo_mensal"]:
            itens.append({"descricao": "Complemento ao mínimo mensal", "valor": round(cob["minimo_mensal"] - bruto, 2)})
    total = round(sum(i["valor"] for i in itens), 2)
    falhas = []
    for i in range(nr):
        d = random.choice(dl)
        vid, lc, tc, sent = sorteia_viagem(d, ls)
        falhas.append({"tipo": "nao_realizada", "viagem_id": vid,
                       "data": d.isoformat(), "linha": lc, "turno": tc,
                       "sentido": sent, "motivo": motivos_nr[i % len(motivos_nr)],
                       "glosa": cob.get("glosa_viagem_nao_realizada", 0), "abonavel": False})
    for i in range(atr):
        d = random.choice(dl)
        vid, lc, tc, sent = sorteia_viagem(d, ls)
        m = motivos_atr[i % len(motivos_atr)]
        falhas.append({"tipo": "atraso", "viagem_id": vid,
                       "data": d.isoformat(), "linha": lc, "turno": tc,
                       "sentido": sent,
                       "atraso_min": random.randint(c["tolerancia_atraso_min"] + 2, c["tolerancia_atraso_min"] + 30),
                       "motivo": m, "glosa": cob.get("glosa_atraso", 0), "abonavel": "autorizado" in m})
    falhas.sort(key=lambda f: f["data"])
    st, nf = status_medicao[c["id"]]
    medicoes.append({
        "id": f"MED-{c['numero']}-2026-09", "contrato_id": c["id"], "competencia": "2026-09", "dias_operacao": len(dl),
        "viagens_previstas": prev, "viagens_realizadas": real, "viagens_nao_realizadas": nr, "viagens_extras": ex,
        "atrasos_acima_tolerancia": atr, "pontualidade_pct": round(100 * (1 - atr / real), 1), "km_em_linha": km_linha,
        "itens": itens, "valor_total": total, "status": st, "nota_fiscal": nf, "falhas": falhas,
        "historico": [{"quando": "2026-10-01T08:00", "quem": "sistema", "o_que": "Medição gerada a partir das viagens do mês"}],
    })
    km_total = km_linha * FATOR_OCIOSO
    comb = manut = cust_vei = 0
    for l in ls:
        tp = VEI[l["veiculo_padrao"]]["tipo"]
        comb += km_total / len(ls) / consumo_ref[tp] * DIESEL
        manut += km_total / len(ls) * CUSTO_MANUT_KM[tp]
        cust_vei += CUSTO_VEICULO_MES[tp]
    n_mot = len([k for k in escala_base if LIN[k[0]]["contrato_id"] == c["id"]])
    n_mot += {"ctr_001": 2, "ctr_005": 2}.get(c["id"], 0)    # folguistas (24/7) e equipes 12x36 de folga
    custos = {"combustivel": round(comb, 2), "motoristas": round(n_mot * CUSTO_MOTORISTA, 2),
              "manutencao": round(manut, 2), "veiculos_seguro_depreciacao": round(cust_vei, 2)}
    ct = round(sum(custos.values()), 2)
    rentabilidade.append({"contrato_id": c["id"], "competencia": "2026-09", "receita": total, "custos": custos,
                          "custo_total": ct, "margem": round(total - ct, 2), "margem_pct": round(100 * (total - ct) / total, 1),
                          "motoristas_alocados": n_mot, "km_total_estimado": round(km_total),
                          "aviso": "Custos estimados — regras de rateio a confirmar"})
MED = {m["contrato_id"]: m for m in medicoes}

km_frota_set = sum(r["km_total_estimado"] for r in rentabilidade)
manut_set = round(sum(r["custos"]["manutencao"] for r in rentabilidade), 2)
kpis_manutencao = {
    "competencia": "2026-09", "disponibilidade_fisica_pct": 93.8,
    "mkbf_km": 18400, "frase_mkbf": "1 quebra a cada 18.400 km rodados",
    "mttr_horas": 7.2, "frase_mttr": "cada conserto deixou o veículo parado 7,2 h em média",
    "preventivas_no_prazo_pct": 86.0, "frase_preventivas": "86% das preventivas feitas no prazo",
    "retrabalho_pct": 4.8, "custo_total_mes": manut_set, "km_frota_mes": km_frota_set,
    "custo_manutencao_por_km": round(manut_set / km_frota_set, 2),
}

# ---------------------------------------------------------------- financeiro
c1 = CTR["ctr_001"]["cobranca"]
valor_ago = {
    "ctr_001": 4 * c1["valor_mensal_por_veiculo"] + 2 * c1["valor_viagem_extra"] - 2 * c1["glosa_viagem_nao_realizada"] - 5 * c1["glosa_atraso"],
    "ctr_002": (MED["ctr_002"]["viagens_realizadas"] + MED["ctr_002"]["viagens_extras"] + 3) * CTR["ctr_002"]["cobranca"]["valor_por_viagem"],
    "ctr_003": round((MED["ctr_003"]["km_em_linha"] - 120) * CTR["ctr_003"]["cobranca"]["valor_por_km"], 2),
    "ctr_004": sum(CTR["ctr_004"]["cobranca"]["valores_por_tipo"].values()),
    "ctr_005": (MED["ctr_005"]["viagens_realizadas"] + MED["ctr_005"]["viagens_extras"] + 2) * CTR["ctr_005"]["cobranca"]["valor_por_viagem"],
}
valor_jul_c1 = 4 * c1["valor_mensal_por_veiculo"] + 4 * c1["valor_viagem_extra"] - 1 * c1["glosa_viagem_nao_realizada"] - 3 * c1["glosa_atraso"]
contas_receber = []
for i, (cid, venc, st) in enumerate([("ctr_001", "2026-10-10", "a_receber"), ("ctr_003", "2026-10-15", "a_receber"),
                                     ("ctr_002", "2026-10-20", "a_receber"), ("ctr_004", "2026-09-30", "atrasado"),
                                     ("ctr_005", "2026-10-12", "a_receber")]):
    c = CTR[cid]
    contas_receber.append({"id": f"CR-{1279 + i}", "cliente_id": c["cliente_id"], "descricao": f"NF {milhar(1279 + i)} — medição ago/2026",
                           "valor": float(valor_ago[cid]), "vencimento": venc, "status": st})
contas_receber.append({"id": "CR-1284", "cliente_id": "cli_atlas", "descricao": "NF 1.284 — medição set/2026",
                       "valor": MED["ctr_004"]["valor_total"], "vencimento": "2026-10-31", "status": "a_receber"})
contas_receber.append({"id": "CR-1276", "cliente_id": "cli_pedra_alta", "descricao": "NF 1.276 — medição jul/2026",
                       "valor": float(valor_jul_c1), "vencimento": "2026-09-10",
                       "status": "recebido", "recebido_em": "2026-09-10"})
custo_motoristas_mes = len(motoristas) * CUSTO_MOTORISTA
contas_pagar = [
    {"id": "CP-0901", "fornecedor": f"Folha de pagamento — setembro ({len(motoristas)} motoristas + 7 escritório/oficina)",
     "categoria": "Pessoal", "valor": 143900.00, "vencimento": "2026-10-07", "status": "a_pagar"},
    {"id": "CP-0902", "fornecedor": "FGTS — setembro", "categoria": "Encargos", "valor": 13700.00, "vencimento": "2026-10-07", "status": "a_pagar"},
    {"id": "CP-0903", "fornecedor": "Distribuidora de diesel (fictícia)", "categoria": "Combustível", "valor": 59800.00, "vencimento": "2026-10-08", "status": "a_pagar"},
    {"id": "CP-0904", "fornecedor": "Rastreamento — mensalidade 18 veículos", "categoria": "Frota", "valor": 1620.00, "vencimento": "2026-10-10", "status": "a_pagar"},
    {"id": "CP-0905", "fornecedor": "Escritório de contabilidade (fictício)", "categoria": "Administrativo", "valor": 2800.00, "vencimento": "2026-10-10", "status": "a_pagar"},
    {"id": "CP-0906", "fornecedor": "Financiamento ônibus 1010 — parcela 14/48", "categoria": "Frota", "valor": 9870.00, "vencimento": "2026-10-15", "status": "a_pagar"},
    {"id": "CP-0907", "fornecedor": "INSS — setembro", "categoria": "Encargos", "valor": 42600.00, "vencimento": "2026-10-20", "status": "a_pagar"},
    {"id": "CP-0908", "fornecedor": "Seguro da frota — parcela 7/12", "categoria": "Frota", "valor": 12300.00, "vencimento": "2026-10-20", "status": "a_pagar"},
    {"id": "CP-0909", "fornecedor": "Oficina Diesel Forte (fictícia) — OS-0231 e OS-0236", "categoria": "Manutenção", "valor": 2840.00, "vencimento": "2026-10-25", "status": "a_pagar"},
    {"id": "CP-0910", "fornecedor": "Pneus — 6 unidades (fictício)", "categoria": "Manutenção", "valor": 13800.00, "vencimento": "2026-10-30", "status": "a_pagar"},
    {"id": "CP-0895", "fornecedor": "Distribuidora de diesel (fictícia)", "categoria": "Combustível", "valor": 61950.00, "vencimento": "2026-09-23", "status": "pago", "pago_em": "2026-09-23"},
]
saldo_bancario = {"data": HOJE.isoformat(), "valor": 248400.00, "observacao": "Saldo consolidado das contas (fictício)"}

# ---------------------------------------------------------------- importação de lista de passageiros (B4)
r401 = roster[("lin_401", "ADM")]
PTO = {p["id"]: p["nome"] for p in pontos}
importacao_exemplo = {
    "arquivo": "lista_ADM_outubro_AtlasLog.xlsx", "linha": "401", "turno": "ADM", "enviado_por": "Diego Furtado (cliente)",
    "colunas_encontradas": ["Nome completo", "Matrícula", "Endereço", "Ponto", "Setor"],
    "novos": [{"nome": nome_pessoa(), "matricula": str(random.randint(10000, 99999)), "ponto": "Estação Vilarinho"} for _ in range(3)],
    "sairam": [{"nome": PAS[p]["nome"], "matricula": PAS[p]["matricula"]} for p in r401[:2]],
    "mudaram_de_ponto": [{"nome": PAS[p]["nome"], "de": PTO[PAS[p]["ponto_id"]],
                          "para": next(n for n in ["Estação Vilarinho", "Av. Cristiano Machado, 7000", "Anel Rodoviário (km 15)"]
                                       if n != PTO[PAS[p]["ponto_id"]])} for p in r401[2:6]],
    "sem_ponto_reconhecido": [{"nome": PAS[r401[6]]["nome"], "ponto_na_planilha": "perto da padaria do Zé"}],
}

# ---------------------------------------------------------------- alertas
alertas = []
for d in documentos:
    if d["situacao"] != "ok":
        dono = {"veiculo": lambda i: f"Veículo {i}", "motorista": lambda i: MOT[i]["nome"],
                "contrato": lambda i: f"Contrato {CTR[i]['numero']}", "empresa": lambda i: "Empresa"}[d["dono_tipo"]](d["dono_id"])
        alertas.append({"categoria": "documento", "severidade": d["situacao"], "titulo": f"{d['tipo']} — {dono}",
                        "vencimento": d["vencimento"], "dias": d["dias_para_vencer"], "ref": d["id"]})
for p in planos:
    if p["situacao"] != "em_dia":
        fk = p.get("faltam_km")
        det = (f"faltam {milhar(fk)} km" if fk >= 0 else f"vencida há {milhar(-fk)} km") if fk is not None \
            else f"próxima em {br_date(p['proxima_data'])}"
        alertas.append({"categoria": "preventiva", "severidade": "vencido" if p["situacao"] == "vencida" else "atencao",
                        "titulo": f"{p['item']} — veículo {p['veiculo_prefixo']} ({det})",
                        "vencimento": None if fk is not None else p.get("proxima_data"), "dias": None, "ref": p["veiculo_prefixo"]})
for m in motoristas:
    j = m["jornada_semana"]
    if j["horas_trabalhadas"] > j["limite_configurado"] or not j["intervalos_ok"]:
        alertas.append({"categoria": "jornada", "severidade": "atencao",
                        "titulo": f"Jornada de {m['nome']}: {j['horas_trabalhadas']} h na semana (limite {j['limite_configurado']} h) e intervalo curto entre jornadas",
                        "vencimento": None, "dias": None, "ref": m["id"]})
alertas += [
    {"categoria": "contrato", "severidade": "atencao", "titulo": "Reajuste anual (IPCA) do contrato CT-2025-009 — Atlas Log",
     "vencimento": "2026-11-01", "dias": (date(2026, 11, 1) - HOJE).days, "ref": "ctr_004"},
    {"categoria": "contrato", "severidade": "aviso", "titulo": "Contrato CT-2025-002 — Laticínios Vertente vence: iniciar renovação",
     "vencimento": "2026-12-31", "dias": (date(2026, 12, 31) - HOJE).days, "ref": "ctr_002"},
    {"categoria": "frota", "severidade": "aviso", "titulo": "Ônibus 1002 atinge a idade máxima do contrato CT-2024-007 (8 anos)",
     "vencimento": "2026-12-31", "dias": (date(2026, 12, 31) - HOJE).days, "ref": "1002"},
    {"categoria": "consumo", "severidade": "aviso", "titulo": "Consumo do ônibus 1004 caiu 18% nos últimos 30 dias (2,13 km/l; referência 2,6)",
     "vencimento": None, "dias": None, "ref": "1004"},
]
for mu in multas:
    if mu["status"] == "aguardando_indicacao":
        dias = (date.fromisoformat(mu["prazo_indicacao_condutor"]) - HOJE).days
        alertas.append({"categoria": "multa", "severidade": "critico" if dias <= 15 else "atencao",
                        "titulo": f"Indicar condutor da multa {mu['id']} (veículo {mu['veiculo_prefixo']})",
                        "vencimento": mu["prazo_indicacao_condutor"], "dias": dias, "ref": mu["id"]})
ordem_sev = {"vencido": 0, "critico": 1, "atencao": 2, "aviso": 3}
alertas.sort(key=lambda a: (ordem_sev[a["severidade"]], a["dias"] if a["dias"] is not None else 999))
for i, a in enumerate(alertas):
    a["id"] = f"AL-{i + 1:03d}"
regras_severidade = {
    "vencido": "documento vencido, preventiva vencida (vermelho)",
    "critico": "documento ou prazo legal em até 15 dias (laranja)",
    "atencao": "documento ou prazo em até 30 dias; preventiva próxima; jornada acima do limite (amarelo)",
    "aviso": "planejamento: mais de 30 dias ou itens sem data (renovação de contrato, idade de veículo, consumo) (cinza-azulado)",
}

# ---------------------------------------------------------------- painel
def cont(st):
    return len([v for v in viagens if v["status"] == st])


tot_real = sum(m["viagens_realizadas"] for m in medicoes)
tot_atr = sum(m["atrasos_acima_tolerancia"] for m in medicoes)
n_sev = {s: len([a for a in alertas if a["severidade"] == s]) for s in ordem_sev}
em_viagem_n = len([v for v in veiculos if v["status"] == "em_viagem"])
livres_n = len([v for v in veiculos if v["status"] == "disponivel"])
painel = {
    "agora": iso(REF),
    "viagens_hoje": {"total": len(viagens), "concluidas": cont("concluida"), "em_andamento": cont("em_andamento"),
                     "programadas": cont("programada"),
                     "atrasadas_hoje": len([v for v in viagens if v["atraso_min"] > CTR[v["contrato_id"]]["tolerancia_atraso_min"]])},
    "escala": {"conflitos": len(conflitos), "bloqueantes": len([c for c in conflitos if c["severidade"] == "bloqueante"]),
               "avisos": len([c for c in conflitos if c["severidade"] == "aviso"])},
    "frota": {"total": len(veiculos), "aptos": em_viagem_n + livres_n, "em_viagem": em_viagem_n, "livres": livres_n,
              "em_manutencao": len([v for v in veiculos if v["status"] == "manutencao"]),
              "parados_documento": len([v for v in veiculos if v["status"] == "parado_documento"])},
    "motoristas": {"total": len(motoristas), "escalados_hoje": len(set(v["motorista_id"] for v in viagens)),
                   "reserva": 2, "folga": len([m for m in motoristas if m["status"] == "folga"]),
                   "ferias": len([m for m in motoristas if m["status"] == "ferias"])},
    "ocorrencias_abertas": len([o for o in ocorrencias if o["status"] != "resolvida"]),
    "alertas": n_sev,
    "mes_anterior": {"competencia": "2026-09", "valor_medido": round(sum(m["valor_total"] for m in medicoes), 2),
                     "medicoes_faturadas": len([m for m in medicoes if m["status"] == "faturada"]),
                     "medicoes_total": len(medicoes), "pontualidade_pct": round(100 * (1 - tot_atr / tot_real), 1)},
    "proximos_30_dias": {"a_receber": round(sum(c["valor"] for c in contas_receber if c["status"] == "a_receber"), 2),
                         "em_atraso": round(sum(c["valor"] for c in contas_receber if c["status"] == "atrasado"), 2),
                         "a_pagar": round(sum(c["valor"] for c in contas_pagar if c["status"] == "a_pagar"), 2)},
}

personagens = {
    "MOT_TOXICO": MOT[mot_toxico]["nome"], "FOLGUISTA1": MOT[folguista1]["nome"], "FOLGUISTA2": MOT[folguista2]["nome"],
    "MOT_APP": MOT[mot_app]["nome"], "MOT_CNH": MOT[mot_cnh]["nome"], "MOT_EXTRA": MOT[mot_extra]["nome"],
    "HORA_NOITE_TOX": noite_tox, "VIAGEM_APP": v_app["id"][-3:], "HORA_APP": hhmm(v_app["saida_prevista"]),
    "VIAGEM_QUEBRA": v007["id"][-3:], "OC_QUEBRA": OC_QUEBRA,
}

dados = {
    "_meta": {"aviso": "TODOS OS DADOS SÃO FICTÍCIOS. Nomes, placas, CPFs, contratos, valores e custos foram inventados "
                       "para o protótipo. O tamanho da frota e a região são suposições.",
              "agora": iso(REF), "dia_da_semana": "terça-feira", "gerado_por": "scripts/gerar_dados_ficticios.py"},
    "empresa": empresa, "usuarios": usuarios, "clientes": clientes, "contratos": contratos, "linhas": linhas,
    "pontos_embarque": pontos, "veiculos": veiculos, "motoristas": motoristas, "passageiros": passageiros,
    "viagens_hoje": viagens, "conflitos_escala": conflitos, "ocorrencias": ocorrencias, "documentos": documentos,
    "planos_preventiva": planos, "ordens_servico": ordens, "transicoes_os": transicoes_os, "regras_os": regras_os,
    "checklist_modelo": checklist_modelo, "kpis_manutencao": kpis_manutencao, "multas": multas,
    "regra_sugestao_multa": regra_sugestao_multa, "medicoes": medicoes, "rentabilidade": rentabilidade,
    "contas_receber": contas_receber, "contas_pagar": contas_pagar, "saldo_bancario": saldo_bancario,
    "importacao_exemplo": importacao_exemplo, "alertas": alertas, "regras_severidade": regras_severidade, "painel": painel,
}
(DESIGN / "dados-ficticios.json").write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")

# versão reduzida para anexar na ferramenta de design
chave_mot = {mot_toxico, mot_cnh, mot_app, mot_extra, folguista1, folguista2, v007["motorista_id"]}
reduzido = dict(dados)
reduzido["_meta"] = dict(dados["_meta"], versao="reduzida para design — a seção 11 do prompt prevalece em caso de divergência")
reduzido["passageiros"] = [p for p in passageiros if (p["linha_id"], p["turno"]) in {("lin_302", "1º"), ("lin_401", "ADM")}]
reduzido["documentos"] = [d for d in documentos if d["situacao"] != "ok" or d["dono_id"] in {"1009", "1004"} | chave_mot]
reduzido["planos_preventiva"] = [p for p in planos if p["veiculo_prefixo"] in {"1003", "1005", "1009", "1015"}]
(DESIGN / "dados-ficticios-design.json").write_text(json.dumps(reduzido, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
(DESIGN / "_personagens.json").write_text(json.dumps(personagens, ensure_ascii=False, indent=2), encoding="utf-8")

# ---------------------------------------------------------------- resumo em markdown (seção 11 do prompt)
STATUS_V = {"concluida": "Concluída", "em_andamento": "Em andamento", "programada": "Programada"}
STATUS_VEI = {"disponivel": "Disponível", "em_viagem": "Em viagem", "manutencao": "Em manutenção",
              "parado_documento": "Parado — documento vencido"}
STATUS_MED = {"rascunho": "Rascunho", "em_conferencia": "Em conferência", "enviada_ao_cliente": "Enviada ao cliente",
              "aprovada": "Aprovada pelo cliente", "faturada": "Faturada"}
SEV = {"vencido": "Vencido", "critico": "Crítico (≤15 dias)", "atencao": "Atenção (≤30 dias)", "aviso": "Aviso (planejamento)"}
md = []
w = md.append
p = painel
w("### Relógio da demonstração\n")
w("Terça-feira, **06/10/2026, 06:40**. Todas as telas refletem esse momento.\n")
w("### Painel do dia — rótulos e números exatos\n")
w(f"- **Viagens hoje:** {p['viagens_hoje']['total']} — {p['viagens_hoje']['concluidas']} concluídas · "
  f"{p['viagens_hoje']['em_andamento']} em andamento · {p['viagens_hoje']['programadas']} programadas · "
  f"{p['viagens_hoje']['atrasadas_hoje']} com atraso acima da tolerância")
w(f"- **Escala:** {p['escala']['conflitos']} conflitos ({p['escala']['bloqueantes']} bloqueantes, {p['escala']['avisos']} aviso)")
w(f"- **Frota:** {p['frota']['aptos']} de {p['frota']['total']} aptos ({p['frota']['em_viagem']} em viagem, {p['frota']['livres']} livres agora) · "
  f"{p['frota']['em_manutencao']} em manutenção · {p['frota']['parados_documento']} parado por documento")
w(f"- **Motoristas:** {p['motoristas']['total']} — {p['motoristas']['escalados_hoje']} escalados · {p['motoristas']['reserva']} reserva · "
  f"{p['motoristas']['folga']} folga · {p['motoristas']['ferias']} férias")
w(f"- **Ocorrências abertas:** {p['ocorrencias_abertas']}")
w(f"- **Alertas:** {n_sev['vencido']} vencidos · {n_sev['critico']} críticos · {n_sev['atencao']} atenção · {n_sev['aviso']} avisos")
w(f"- **Setembro/2026:** valor medido {brl(p['mes_anterior']['valor_medido'])} ({p['mes_anterior']['medicoes_faturadas']} de "
  f"{p['mes_anterior']['medicoes_total']} medições faturada) · pontualidade {dec(p['mes_anterior']['pontualidade_pct'])}%")
w(f"- **Próximos 30 dias:** a receber {brl(p['proximos_30_dias']['a_receber'])} (+ {brl(p['proximos_30_dias']['em_atraso'])} em atraso) · "
  f"a pagar {brl(p['proximos_30_dias']['a_pagar'])} · saldo hoje {brl(saldo_bancario['valor'])}\n")

w("### Clientes e contratos\n")
w("| Contrato | Cliente | Turnos | Dias | Cobrança | Tolerância | Idade máx. | Vigência | Reajuste |")
w("|---|---|---|---|---|---|---|---|---|")
for c in contratos:
    cob = c["cobranca"]
    if cob["modelo"] == "fixo_mensal_por_veiculo":
        cs = (f"Fixo mensal por veículo: {brl(cob['valor_mensal_por_veiculo'])}" if "valor_mensal_por_veiculo" in cob
              else f"Fixo mensal: micro {brl(cob['valores_por_tipo']['micro'])} / van {brl(cob['valores_por_tipo']['van'])}")
        cs += f"; extra {brl(cob['valor_viagem_extra'])}"
        if cob.get("glosa_viagem_nao_realizada"):
            cs += f"; glosa {brl(cob['glosa_viagem_nao_realizada'])}/viagem não realizada e {brl(cob['glosa_atraso'])}/atraso"
    elif cob["modelo"] == "por_viagem":
        cs = f"Por viagem: {brl(cob['valor_por_viagem'])}"
    else:
        cs = f"Por km: {brl(cob['valor_por_km'])}/km, mínimo {brl(cob['minimo_mensal'])}/mês"
    tur = ", ".join(f"{x['codigo']} {x['inicio']}–{x['fim']}" for x in c["turnos"])
    w(f"| {c['numero']} | {CLI[c['cliente_id']]['nome']} | {tur} | {c['dias_operacao']} | {cs} | {c['tolerancia_atraso_min']} min | "
      f"{c['exigencias']['idade_maxima_veiculo_anos']} anos | {br_date(c['vigencia_inicio'])} a {br_date(c['vigencia_fim'])} | "
      f"{c['reajuste']['indice']} em {c['reajuste']['data_base']} |")
w("\n### Linhas\n")
w("| Linha | Nome | Contrato | km | Duração | Veículo padrão | Pontos (+ portaria) | Motorista por turno |")
w("|---|---|---|---|---|---|---|---|")
for l in linhas:
    npts = len([x for x in pontos if x["linha_id"] == l["id"] and not x.get("destino")])
    mots = "; ".join(f"{tc}: {MOT[escala_base[(l['id'], tc)]]['nome']}" for tc in l["turnos"])
    w(f"| {l['codigo']} | {l['nome']} | {CTR[l['contrato_id']]['numero']} | {l['km_por_viagem']} | {l['duracao_min']} min | "
      f"{l['veiculo_padrao']} | {npts} | {mots} |")
w(f"\n### Frota ({len(veiculos)} veículos)\n")
w("| Prefixo | Placa | Tipo | Modelo | Ano | Lugares | km atual | Consumo 30d (km/l) | Status agora | Linha padrão |")
w("|---|---|---|---|---|---|---|---|---|---|")
for v in veiculos:
    w(f"| {v['prefixo']} | {v['placa']} | {v['tipo']} | {v['modelo']} | {v['ano_fabricacao']} | {v['capacidade']} | "
      f"{milhar(v['km_atual'])} | {dec(v['consumo_medio_km_l_30d'])} | {STATUS_VEI[v['status']]} | "
      f"{LIN[v['linha_padrao_id']]['codigo'] if v['linha_padrao_id'] else 'reserva'} |")
w("\n### Motoristas fora da escala de hoje\n")
for m in motoristas:
    if m["id"] not in escala_base.values():
        w(f"- {m['nome']} — {m['status']} ({m['observacao']})")
w(f"\nPersonagens: **{personagens['MOT_APP']}** é o motorista do app (linha 401, viagem {personagens['VIAGEM_APP']} às "
  f"{personagens['HORA_APP']}, micro 1012; curso de transporte coletivo vence em 03/11/2026). "
  f"**{personagens['MOT_EXTRA']}** está com {MOT[mot_extra]['jornada_semana']['horas_trabalhadas']} h na semana (limite {LIMITE_SEMANAL_H} h).\n")
w("### Viagens de hoje que já começaram ou têm problema\n")
w("| Viagem | Linha | Turno | Sentido | Saída prev. | Chegada prev. | Real | Veículo | Motorista | Status | Pass. | Observação |")
w("|---|---|---|---|---|---|---|---|---|---|---|---|")
for v in viagens:
    if v["status"] == "programada" and not v["conflitos"] and v["tipo"] == "regular" and v["id"] != v_app["id"]:
        continue
    real = f"{hhmm(v['saida_real'])}→{hhmm(v['chegada_real']) if v['chegada_real'] else '—'}" if v["saida_real"] else "—"
    pas = f"{v['passageiros_embarcados']}/{v['passageiros_previstos']}" if v["passageiros_embarcados"] is not None else f"—/{v['passageiros_previstos']}"
    obs = []
    if v["atraso_min"]:
        obs.append(f"atraso {v['atraso_min']} min")
    if v.get("veiculo_original_prefixo"):
        obs.append(f"começou no {v['veiculo_original_prefixo']}, terminou no {v['veiculo_prefixo']}")
    if v["conflitos"]:
        obs.append("conflito " + ", ".join(v["conflitos"]))
    if v["tipo"] == "extra":
        obs.append("EXTRA")
    if v.get("posicao_atual"):
        obs.append(f"{v['posicao_atual']['percentual_trajeto']}% do trajeto, chega às {hhmm(v['posicao_atual']['eta'])}")
    if v["id"] == v_app["id"]:
        obs.append("viagem do app do motorista")
    w(f"| {v['id'][-3:]} | {LIN[v['linha_id']]['codigo']} | {v['turno']} | {v['sentido']} | {hhmm(v['saida_prevista'])} | "
      f"{hhmm(v['chegada_prevista'])} | {real} | {v['veiculo_prefixo']} | {MOT[v['motorista_id']]['nome']} | "
      f"{STATUS_V[v['status']]} | {pas} | {'; '.join(obs)} |")
resto = len([v for v in viagens if v["status"] == "programada" and not v["conflitos"] and v["tipo"] == "regular" and v["id"] != v_app["id"]])
w(f"\nAs demais {resto} viagens de hoje estão programadas e sem problema (lista completa no JSON).\n")
w(f"Viagem {personagens['VIAGEM_QUEBRA']} em dois trechos: 1009 de {hhmm(v007['saida_real'])} a 05:28 ({trecho1_km} km, quebrou no ponto 2); "
  f"1007 de 06:05 a {hhmm(v007['chegada_real'])} ({trecho2_km} km). Aparece no histórico dos dois veículos.\n")
w("### Conflitos da escala de hoje\n")
for cf in conflitos:
    w(f"- **{cf['id']} — {cf['tipo']} ({cf['severidade']})**: {cf['mensagem']} Sugestão do sistema: {cf['sugestao']}")
w("\n### Ocorrências\n")
w("| Nº | Quando | Tipo | Gravidade | Veículo | Status | Descrição |")
w("|---|---|---|---|---|---|---|")
for o in sorted(ocorrencias, key=lambda x: x["data_hora"], reverse=True):
    w(f"| {o['id']} | {datetime.fromisoformat(o['data_hora']).strftime('%d/%m %H:%M')} | {o['tipo']} | {o['gravidade']} | "
      f"{o['veiculo_prefixo'] or '—'} | {o['status']} | {o['descricao']} |")
w("\n### Alertas (central de vencimentos)\n")
w("| Severidade | Alerta | Vence em | Dias |")
w("|---|---|---|---|")
for a in alertas:
    w(f"| {SEV[a['severidade']]} | {a['titulo']} | {br_date(a['vencimento']) if a['vencimento'] else '—'} | "
      f"{a['dias'] if a['dias'] is not None else '—'} |")
w("\n### Ordens de serviço (manutenção)\n")
w("| OS | Veículo | Tipo | Status | Impede rodar | Oficina | Abertura | Previsão | Descrição |")
w("|---|---|---|---|---|---|---|---|---|")
for o in ordens:
    pr = datetime.fromisoformat(o["previsao"]).strftime("%d/%m %H:%M") if o["previsao"] else "—"
    w(f"| {o['id']} | {o['veiculo_prefixo']} | {o['tipo']} | {o['status']}{' (RETRABALHO)' if o['retrabalho'] else ''} | "
      f"{'sim' if o['impede_rodar'] else 'não'} | {o['oficina']} | {datetime.fromisoformat(o['abertura']).strftime('%d/%m %H:%M')} | "
      f"{pr} | {o['descricao']} |")
k = kpis_manutencao
w(f"\nIndicadores de manutenção de **setembro/2026** (mostrar como frases): {k['frase_mkbf']}; {k['frase_mttr']}; "
  f"{k['frase_preventivas']}. Em \"ver mais\": disponibilidade física {dec(k['disponibilidade_fisica_pct'])}%, retrabalho "
  f"{dec(k['retrabalho_pct'])}%, custo {brl(k['custo_total_mes'])} ({brl(k['custo_manutencao_por_km'])}/km). "
  f"Agora: {len([o for o in ordens if o['status'] not in ('concluida', 'cancelada')])} OS abertas.\n")
w("### Medição de setembro/2026\n")
w("| Contrato | Cliente | Previstas | Realizadas | Não realiz. | Extras | Atrasos | Pontualidade | Valor | Status |")
w("|---|---|---|---|---|---|---|---|---|---|")
for m in medicoes:
    c = CTR[m["contrato_id"]]
    w(f"| {c['numero']} | {CLI[c['cliente_id']]['nome']} | {m['viagens_previstas']} | {m['viagens_realizadas']} | "
      f"{m['viagens_nao_realizadas']} | {m['viagens_extras']} | {m['atrasos_acima_tolerancia']} | {dec(m['pontualidade_pct'])}% | "
      f"{brl(m['valor_total'])} | {STATUS_MED[m['status']]}{' (' + m['nota_fiscal'] + ')' if m['nota_fiscal'] else ''} |")
m1 = MED["ctr_001"]
w(f"\nDetalhe da medição {CTR['ctr_001']['numero']} (em conferência):\n")
for it in m1["itens"]:
    w(f"- {it['descricao']}: {brl(it['valor'])}")
w(f"- **Total: {brl(m1['valor_total'])}**\n")
w("Viagens que geraram glosa (clicáveis no detalhe):\n")
for f in m1["falhas"]:
    w(f"- {br_date(f['data'])} — {f['viagem_id']} — linha {f['linha']}, turno {f['turno']}, {f['sentido']} — "
      f"{'não realizada' if f['tipo'] == 'nao_realizada' else 'atraso de ' + str(f['atraso_min']) + ' min'} — {f['motivo']} — "
      f"glosa {brl(f['glosa'])}{' — **pode ser abonada**' if f['abonavel'] else ''}")
ab = next(f for f in m1["falhas"] if f["abonavel"])
w(f"\nNo fluxo 4, abone a glosa de {br_date(ab['data'])}: o total passa de {brl(m1['valor_total'])} para "
  f"**{brl(m1['valor_total'] + ab['glosa'])}**. A próxima nota fiscal é a **NF 1.285**.\n")
w("### Rentabilidade por contrato — setembro/2026 (custos estimados, tudo fictício)\n")
w("| Contrato | Receita | Combustível | Motoristas | Manutenção | Veículos | Margem | Margem % |")
w("|---|---|---|---|---|---|---|---|")
for r in rentabilidade:
    c, cu = CTR[r["contrato_id"]], r["custos"]
    w(f"| {c['numero']} — {CLI[c['cliente_id']]['nome']} | {brl(r['receita'])} | {brl(cu['combustivel'])} | "
      f"{brl(cu['motoristas'])} ({r['motoristas_alocados']} mot.) | {brl(cu['manutencao'])} | {brl(cu['veiculos_seguro_depreciacao'])} | "
      f"{brl(r['margem'])} | {dec(r['margem_pct'])}% |")
alocados = sum(r["motoristas_alocados"] for r in rentabilidade)
w(f"\nCusto de motorista usado: {brl(CUSTO_MOTORISTA)}/mês com encargos. A rentabilidade rateia {alocados} dos {len(motoristas)} motoristas "
  f"({brl(alocados * CUSTO_MOTORISTA)}); o motorista de férias fica no custo geral. A folha + FGTS + INSS das contas a pagar "
  "inclui também escritório e oficina.\n")
w("### Multas aguardando indicação de condutor\n")
for mu in multas:
    if mu["status"] == "aguardando_indicacao":
        w(f"- {mu['id']} — veículo {mu['veiculo_prefixo']}, {datetime.fromisoformat(mu['data_hora_infracao']).strftime('%d/%m/%Y %H:%M')}, "
          f"{mu['descricao']}, {brl(mu['valor'])}, {mu['pontos']} pontos. Sugerido pela escala: **{MOT[mu['motorista_sugerido_id']]['nome']}** "
          f"({mu['como_sugerido']}). Prazo: {br_date(mu['prazo_indicacao_condutor'])}.")
w(f"\nRegra da sugestão: {regra_sugestao_multa}\n")
w("### Contas\n")
w(f"Saldo em conta hoje: {brl(saldo_bancario['valor'])}.\n")
w("A receber:\n")
for c in contas_receber:
    if c["status"] != "recebido":
        w(f"- {c['descricao']} — {CLI[c['cliente_id']]['nome']} — {brl(c['valor'])} — vence {br_date(c['vencimento'])}"
          f"{' — **EM ATRASO**' if c['status'] == 'atrasado' else ''}")
w("\nA pagar:\n")
for c in contas_pagar:
    if c["status"] == "a_pagar":
        w(f"- {c['fornecedor']} ({c['categoria']}) — {brl(c['valor'])} — vence {br_date(c['vencimento'])}")
w("\n### Importação de lista de passageiros (B4)\n")
ie = importacao_exemplo
w(f"Planilha \"{ie['arquivo']}\" (linha {ie['linha']}, turno {ie['turno']}): {len(ie['novos'])} novos, {len(ie['sairam'])} saíram, "
  f"{len(ie['mudaram_de_ponto'])} mudaram de ponto, 1 com ponto não reconhecido (\"{ie['sem_ponto_reconhecido'][0]['ponto_na_planilha']}\").")
(DESIGN / "_resumo-dados.md").write_text("\n".join(md) + "\n", encoding="utf-8")

print(f"OK: dados-ficticios.json ({(DESIGN / 'dados-ficticios.json').stat().st_size // 1024} KB), "
      f"dados-ficticios-design.json ({(DESIGN / 'dados-ficticios-design.json').stat().st_size // 1024} KB), _resumo-dados.md")
print(f"veiculos={len(veiculos)} motoristas={len(motoristas)} viagens={len(viagens)} alertas={len(alertas)} {n_sev}")
for r in rentabilidade:
    print(r["contrato_id"], brl(r["receita"]), brl(r["custo_total"]), f"{r['margem_pct']}%")
print(personagens)
