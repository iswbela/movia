"""
Gera o seed local dos clientes, contratos e turnos da Irmãos Lessa a partir de
docs/design/dados-ficticios.json, a massa oficial (demanda 014a). Rode de novo sempre que o JSON
mudar:

  python scripts/gerar_seed_contratos.py

Saída: backend/src/main/resources/db/seed-local/R__empresas_ficticias_contratos.sql. O nome faz o
Flyway rodá-lo logo depois do seed das empresas (R__empresas_ficticias.sql), de que ele depende.

Demanda 014c: os dias viram dias da semana (1 = segunda ... 7 = domingo), o tipo exigido vira o conjunto de
tipos aceitos e o fixo mensal ganha os veículos contratados (tipo, quantidade e valor). A massa não tem a
quantidade: ela sai da medição de setembro/2026 da massa (026), ver QUANTIDADES.
"""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DADOS = ROOT / "docs/design/dados-ficticios.json"
SAIDA = ROOT / "backend/src/main/resources/db/seed-local/R__empresas_ficticias_contratos.sql"

# Mesma empresa do seed R__empresas_ficticias.sql (IML · Irmãos Lessa).
EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
# Ids estáveis: o mesmo id da massa gera sempre o mesmo id.
NAMESPACE = uuid.UUID("c7a3e9b1-5d24-4f6a-8b0e-2f9d1c4e7a35")


DIAS = {"segunda": 1, "terça": 2, "quarta": 3, "quinta": 4, "sexta": 5, "sábado": 6, "domingo": 7}

# Quantos veículos de cada tipo o contrato cobra no fixo mensal (014c, Dados de teste): 234.000 ÷ 58.500 = 4
# ônibus no CT-2024-007; 13.800 + 10.400 = 24.200 no CT-2025-009, 1 micro e 1 van.
QUANTIDADES = {"ctr_001": {"onibus": 4}, "ctr_004": {"micro": 1, "van": 1}}


def dias_da_semana(texto):
    """"todos os dias", "segunda a sexta", "segunda, quarta e sexta" em [1, ..., 7]."""
    t = texto.strip().lower()
    if t == "todos os dias":
        return list(range(1, 8))
    if " a " in t and "," not in t:
        de, ate = t.split(" a ")
        return list(range(DIAS[de], DIAS[ate] + 1))
    partes = [p.strip() for p in t.replace(" e ", ",").split(",") if p.strip()]
    return sorted({DIAS[p] for p in partes})


def tipos_aceitos(texto):
    """"onibus", "micro ou van" em ["onibus"], ["micro", "van"]; vazio = qualquer tipo."""
    if not texto:
        return []
    partes = [p.strip() for p in texto.lower().replace(" ou ", ",").replace("/", ",").split(",")]
    return sorted({p for p in partes if p in ("onibus", "micro", "van")})


def vetor(valores, tipo):
    return "'{" + ",".join(str(v) for v in valores) + "}'::" + tipo


def uid(chave):
    return str(uuid.uuid5(NAMESPACE, chave))


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def numero(valor):
    return "NULL" if valor is None else f"{valor:.2f}"


def main():
    dados = json.loads(DADOS.read_text(encoding="utf-8"))
    clientes = []
    for c in dados["clientes"]:
        contato = c.get("contato") or {}
        clientes.append(
            "    ({id}, '{empresa}', {nome}, {cnpj}, {cidade}, {cn}, {cc}, {ct}, {ce})".format(
                id=texto(uid(c["id"])),
                empresa=EMPRESA_IML,
                nome=texto(c["nome"]),
                cnpj=texto(c.get("cnpj")),
                cidade=texto(c.get("cidade")),
                cn=texto(contato.get("nome")),
                cc=texto(contato.get("cargo")),
                ct=texto(contato.get("telefone")),
                ce=texto(contato.get("email")),
            )
        )

    contratos = []
    turnos = []
    veiculos = []
    for k in dados["contratos"]:
        cob = k["cobranca"]
        por_tipo = cob.get("valores_por_tipo") or {}
        exig = k.get("exigencias") or {}
        reaj = k.get("reajuste") or {}
        outras = "\n".join(exig.get("outras") or []) or None
        contratos.append(
            "    ({id}, '{empresa}', {cliente}, {numero_}, {objeto}, {ini}, {fim}, {dias}, {tol}, {modelo}, "
            "{vmv}, {vmicro}, {vvan}, {vviagem}, {vkm}, {minimo}, {extra}, {glosa_nr}, {glosa_at}, "
            "{indice}, {base}, {proximo}, {idade}, {tipo}, {ar}, {outras}, {dias_semana}, {tipos})".format(
                id=texto(uid(k["id"])),
                empresa=EMPRESA_IML,
                cliente=texto(uid(k["cliente_id"])),
                numero_=texto(k["numero"]),
                objeto=texto(k.get("objeto")),
                ini=texto(k["vigencia_inicio"]),
                fim=texto(k["vigencia_fim"]),
                dias=texto(k["dias_operacao"]),
                tol=k["tolerancia_atraso_min"],
                modelo=texto(cob["modelo"]),
                vmv=numero(cob.get("valor_mensal_por_veiculo")),
                vmicro=numero(por_tipo.get("micro")),
                vvan=numero(por_tipo.get("van")),
                vviagem=numero(cob.get("valor_por_viagem")),
                vkm=numero(cob.get("valor_por_km")),
                minimo=numero(cob.get("minimo_mensal")),
                extra=numero(cob.get("valor_viagem_extra")),
                glosa_nr=numero(cob.get("glosa_viagem_nao_realizada")),
                glosa_at=numero(cob.get("glosa_atraso")),
                indice=texto(reaj.get("indice")),
                base=texto(reaj.get("data_base")),
                proximo=texto(reaj.get("proximo")),
                idade=exig.get("idade_maxima_veiculo_anos") or "NULL",
                tipo=texto(exig.get("tipo_veiculo")),
                ar="true" if exig.get("ar_condicionado") else "false",
                outras=texto(outras),
                dias_semana=vetor(dias_da_semana(k["dias_operacao"]), "smallint[]"),
                tipos=vetor(tipos_aceitos(exig.get("tipo_veiculo")), "varchar(10)[]"),
            )
        )
        if cob["modelo"] == "fixo_mensal_por_veiculo":
            valores = dict(por_tipo)
            if cob.get("valor_mensal_por_veiculo") is not None:
                tipo_unico = exig.get("tipo_veiculo") if exig.get("tipo_veiculo") in ("micro", "van") else "onibus"
                valores[tipo_unico] = cob["valor_mensal_por_veiculo"]
            for ordem, tipo in enumerate(t for t in ("onibus", "micro", "van") if t in valores):
                veiculos.append(
                    "    ({id}, '{empresa}', {contrato}, '{tipo}', {qtd}, {valor}, {ordem})".format(
                        id=texto(uid(k["id"] + ":veiculo:" + tipo)),
                        empresa=EMPRESA_IML,
                        contrato=texto(uid(k["id"])),
                        tipo=tipo,
                        qtd=QUANTIDADES[k["id"]][tipo],
                        valor=numero(valores[tipo]),
                        ordem=ordem + 1,
                    )
                )
        for ordem, t in enumerate(k["turnos"], start=1):
            turnos.append(
                "    ({id}, '{empresa}', {contrato}, {codigo}, {ini}, {fim}, {ordem})".format(
                    id=texto(uid(k["id"] + ":" + t["codigo"])),
                    empresa=EMPRESA_IML,
                    contrato=texto(uid(k["id"])),
                    codigo=texto(t["codigo"]),
                    ini=texto(t["inicio"]),
                    fim=texto(t["fim"]),
                    ordem=ordem,
                )
            )

    sql = (
        "-- Gerado por scripts/gerar_seed_contratos.py a partir de docs/design/dados-ficticios.json. Não edite à mão.\n"
        "-- Clientes, contratos e turnos fictícios da Irmãos Lessa, só no perfil \"local\" (014a).\n\n"
        f"SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);\n\n"
        "INSERT INTO movia.cliente (id, empresa_id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone,\n"
        "                           contato_email) VALUES\n"
        + ",\n".join(clientes)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "INSERT INTO movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,\n"
        "                            dias_operacao, tolerancia_atraso_min, cobranca_modelo, valor_mensal_por_veiculo,\n"
        "                            valor_mensal_micro, valor_mensal_van, valor_por_viagem, valor_por_km, minimo_mensal,\n"
        "                            valor_viagem_extra, glosa_viagem_nao_realizada, glosa_atraso, reajuste_indice,\n"
        "                            reajuste_data_base, reajuste_proximo, idade_maxima_veiculo_anos, tipo_veiculo_exigido,\n"
        "                            ar_condicionado_exigido, outras_exigencias, dias_semana, tipos_aceitos) VALUES\n"
        + ",\n".join(contratos)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "INSERT INTO movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem) VALUES\n"
        + ",\n".join(turnos)
        + "\nON CONFLICT (id) DO NOTHING;\n\n"
        "-- Veículos contratados no fixo mensal (014c). Num banco que já tinha os contratos, a V70 os converteu com\n"
        "-- quantidade 1 (a V18 não tinha o campo): aqui eles ganham a quantidade da massa.\n"
        "INSERT INTO movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem) VALUES\n"
        + ",\n".join(veiculos)
        + "\nON CONFLICT (empresa_id, contrato_id, tipo) DO UPDATE SET quantidade = EXCLUDED.quantidade\n"
        "    WHERE movia.contrato_veiculo.quantidade = 1 AND EXCLUDED.quantidade <> 1;\n\n"
        "SELECT set_config('app.empresa_id', '', true);\n"
    )
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(clientes)} clientes, {len(contratos)} contratos, {len(turnos)} turnos e {len(veiculos)} veículos em {SAIDA.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
