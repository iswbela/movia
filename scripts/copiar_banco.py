#!/usr/bin/env python3
"""Leva os dados do Movia de um banco para outro (demanda 059), sem desligar nem contornar o RLS.

O destino precisa estar com as mesmas migrações da origem (suba o backend nele uma vez) e sem dados
próprios. As duas conexões usam o movia_owner. As tabelas isoladas são lidas e gravadas empresa por
empresa, com o contexto de cada uma (app.empresa_id), como a aplicação faz: o FORCE ROW LEVEL SECURITY
vale o tempo todo. A origem é lida num retrato só (REPEATABLE READ, só leitura) e o destino é gravado
numa transação só, conferida tabela por tabela antes do commit. Se algo não bater, nada é gravado.

Os gatilhos das tabelas do destino ficam desligados durante a carga: os dados já vêm prontos da origem, e
os gatilhos de inserção criariam de novo o que a origem já tem (cargos e perfis padrão de cada empresa).

Uso (a senha de cada banco é pedida sem eco, se não vier na conexão):

  py -3.13 scripts/copiar_banco.py "host=<origem> dbname=movia user=movia_owner sslmode=require" \\
      "host=<destino> dbname=movia user=movia_owner sslmode=require"

Com --conferir, só compara os dois bancos, tabela por tabela e empresa por empresa, sem gravar nada.
Saída: 0 quando tudo foi copiado (ou já está igual), 1 quando os bancos divergem, 2 em erro de uso.
"""

import argparse
import getpass
import sys
from collections import Counter
from dataclasses import dataclass, field

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo

SCHEMA = "movia"
SEM_EMPRESA = "sem empresa"


class Recusa(Exception):
    """Situação em que a cópia não pode seguir; a mensagem diz o porquê."""


@dataclass
class Tabela:
    nome: str
    isolada: bool
    colunas: list = field(default_factory=list)  # (nome, tipo) das colunas gravadas, sem as geradas
    identidades: list = field(default_factory=list)  # colunas GENERATED ... AS IDENTITY
    identidade_sempre: bool = False
    gatilhos: bool = False
    # Chaves estrangeiras para a própria tabela, não adiáveis: (colunas da filha, colunas referenciadas).
    autorreferencias: list = field(default_factory=list)

    @property
    def filtro(self):
        """Coluna que diz de qual empresa é a linha (só nas tabelas isoladas)."""
        if not self.isolada:
            return None
        if self.nome == "empresa":
            return "id"
        if any(nome == "empresa_id" for nome, _ in self.colunas):
            return "empresa_id"
        raise Recusa(f"A tabela {self.nome} tem RLS, mas não tem empresa_id.")


def conectar(rotulo, conninfo, *, leitura):
    if "password" not in conninfo_to_dict(conninfo):
        conninfo = make_conninfo(conninfo, password=getpass.getpass(f"Senha do banco de {rotulo}: "))
    conexao = psycopg.connect(conninfo)
    if leitura:
        conexao.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        conexao.read_only = True
    conexao.execute("SET TIME ZONE 'UTC'")
    return conexao


def descrever(conexao, rotulo):
    """Confere o papel e as migrações e devolve (host, versão, quantidade de migrações)."""
    dono = conexao.execute(
        "SELECT tableowner, current_user FROM pg_tables WHERE schemaname = %s AND tablename = 'empresa'",
        (SCHEMA,),
    ).fetchone()
    if dono is None:
        raise Recusa(f"O banco de {rotulo} ainda não tem as tabelas do Movia: suba o backend nele uma vez.")
    if dono[0] != dono[1]:
        raise Recusa(f"Conecte no banco de {rotulo} com o dono das tabelas ({dono[0]}), não com {dono[1]}.")
    falhas, quantidade, versao = conexao.execute(
        f"""SELECT count(*) FILTER (WHERE NOT success), count(*) FILTER (WHERE version IS NOT NULL),
                   (SELECT version FROM {SCHEMA}.flyway_schema_history
                     WHERE version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1)
              FROM {SCHEMA}.flyway_schema_history"""
    ).fetchone()
    if falhas:
        raise Recusa(f"O banco de {rotulo} tem migração com falha no flyway_schema_history.")
    return conexao.info.host, versao, quantidade


def ler_tabelas(conexao):
    tabelas = {}
    for oid, nome, isolada in conexao.execute(
        """SELECT c.oid, c.relname, c.relrowsecurity FROM pg_class c
            WHERE c.relnamespace = %s::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
              AND c.relname <> 'flyway_schema_history'
            ORDER BY c.relname""",
        (SCHEMA,),
    ).fetchall():
        tabela = Tabela(nome, isolada)
        for coluna, tipo, identidade, gerada in conexao.execute(
            """SELECT attname, format_type(atttypid, atttypmod), attidentity, attgenerated FROM pg_attribute
                WHERE attrelid = %s AND attnum > 0 AND NOT attisdropped ORDER BY attnum""",
            (oid,),
        ).fetchall():
            if gerada:
                continue
            tabela.colunas.append((coluna, tipo))
            if identidade:
                tabela.identidades.append(coluna)
                tabela.identidade_sempre |= identidade == "a"
        tabela.gatilhos = conexao.execute(
            "SELECT exists (SELECT FROM pg_trigger WHERE tgrelid = %s AND NOT tgisinternal)", (oid,)
        ).fetchone()[0]
        tabela.autorreferencias = conexao.execute(
            """SELECT array(SELECT a.attname FROM unnest(k.conkey) WITH ORDINALITY c(n, i)
                              JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = c.n ORDER BY c.i),
                      array(SELECT a.attname FROM unnest(k.confkey) WITH ORDINALITY c(n, i)
                              JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = c.n ORDER BY c.i)
                 FROM pg_constraint k
                WHERE k.contype = 'f' AND k.conrelid = %s AND k.confrelid = %s AND NOT k.condeferrable
                ORDER BY k.conname""",
            (oid, oid),
        ).fetchall()
        tabelas[nome] = tabela
    return tabelas


def em_ordem_de_dependencia(conexao, tabelas):
    """Pais antes dos filhos, pelas chaves estrangeiras entre tabelas diferentes."""
    depende = {nome: set() for nome in tabelas}
    for filha, mae in conexao.execute(
        """SELECT f.relname, m.relname FROM pg_constraint k
             JOIN pg_class f ON f.oid = k.conrelid JOIN pg_class m ON m.oid = k.confrelid
            WHERE k.contype = 'f' AND k.connamespace = %s::regnamespace AND k.conrelid <> k.confrelid""",
        (SCHEMA,),
    ).fetchall():
        if filha in depende and mae in depende:
            depende[filha].add(mae)
    ordem, feitas, pendentes = [], set(), sorted(tabelas)
    while pendentes:
        prontas = [nome for nome in pendentes if depende[nome] <= feitas]
        if not prontas:
            raise Recusa(f"Dependência circular entre as tabelas: {', '.join(pendentes)}.")
        ordem += prontas
        feitas.update(prontas)
        pendentes = [nome for nome in pendentes if nome not in feitas]
    return [tabelas[nome] for nome in ordem]


def em_ordem_de_referencia(tabela, novas):
    """Nas tabelas que apontam para si mesmas (o ajuste do ponto que corrige outro), a linha apontada vem antes."""
    if not tabela.autorreferencias:
        return novas
    nomes = [nome for nome, _ in tabela.colunas]
    chaves = [([nomes.index(c) for c in filha], [nomes.index(c) for c in mae]) for filha, mae in tabela.autorreferencias]
    na_carga = [{tuple(linha[i] for i in mae) for linha in novas} for _, mae in chaves]
    gravadas = [set() for _ in chaves]

    def pronta(linha):
        for (filha, _), carga, ja in zip(chaves, na_carga, gravadas):
            alvo = tuple(linha[i] for i in filha)
            if None not in alvo and alvo in carga and alvo not in ja:
                return False
        return True

    ordem, pendentes = [], list(range(len(novas)))
    while pendentes:
        prontas = [n for n in pendentes if pronta(novas[n])]
        if not prontas:
            raise Recusa(f"Referência circular entre linhas da tabela {tabela.nome}.")
        for n in prontas:
            for (_, mae), ja in zip(chaves, gravadas):
                ja.add(tuple(novas[n][i] for i in mae))
        ordem += [novas[n] for n in prontas]
        pendentes = [n for n in pendentes if n not in set(prontas)]
    return ordem


def com_contexto(cursor, empresa):
    cursor.execute("SELECT set_config('app.empresa_id', %s, true)", (empresa or "",))


def linhas(cursor, tabela, empresa):
    """As linhas como texto (a saída do próprio Postgres, sem perda), de uma empresa ou das sem empresa."""
    consulta = sql.SQL("SELECT {} FROM {}.{}").format(
        sql.SQL(", ").join(sql.SQL("{}::text").format(sql.Identifier(nome)) for nome, _ in tabela.colunas),
        sql.Identifier(SCHEMA),
        sql.Identifier(tabela.nome),
    )
    parametros = ()
    if tabela.filtro:
        if empresa is None:
            consulta += sql.SQL(" WHERE {} IS NULL").format(sql.Identifier(tabela.filtro))
        else:
            consulta += sql.SQL(" WHERE {} = %s::uuid").format(sql.Identifier(tabela.filtro))
            parametros = (empresa,)
    return Counter(cursor.execute(consulta, parametros).fetchall())


def insercao(tabela):
    return sql.SQL("INSERT INTO {}.{} ({}) {}VALUES ({})").format(
        sql.Identifier(SCHEMA),
        sql.Identifier(tabela.nome),
        sql.SQL(", ").join(sql.Identifier(nome) for nome, _ in tabela.colunas),
        sql.SQL("OVERRIDING SYSTEM VALUE " if tabela.identidade_sempre else ""),
        # O tipo vem do catálogo do destino (format_type), não de quem roda o script.
        sql.SQL(", ").join(sql.SQL("%s::" + tipo) for _, tipo in tabela.colunas),
    )


def gatilhos(cursor, tabelas, acao):
    for tabela in tabelas:
        if tabela.gatilhos:
            cursor.execute(
                sql.SQL("ALTER TABLE {}.{} {} TRIGGER USER").format(
                    sql.Identifier(SCHEMA), sql.Identifier(tabela.nome), sql.SQL(acao)
                )
            )


def acertar_identidades(cursor, tabela, maiores):
    for coluna in tabela.identidades:
        if maiores.get(coluna) is not None:
            cursor.execute(
                "SELECT setval(pg_get_serial_sequence(%s, %s), %s)",
                (f"{SCHEMA}.{tabela.nome}", coluna, maiores[coluna]),
            )


def comparar(origem, destino, tabelas, empresas, *, gravar):
    """Compara (e, com gravar, completa) o destino. Devolve o resumo por tabela e as divergências."""
    resumo, divergencias = [], []
    for tabela in tabelas:
        contextos = [(codigo, empresa) for codigo, empresa in empresas] if tabela.isolada else [("", None)]
        if tabela.isolada:
            contextos.append((SEM_EMPRESA, None))
        total = existentes = copiadas = 0
        maiores = {}
        for codigo, empresa in contextos:
            com_contexto(origem, empresa)
            com_contexto(destino, empresa)
            na_origem, no_destino = linhas(origem, tabela, empresa), linhas(destino, tabela, empresa)
            total += sum(na_origem.values())
            existentes += sum(no_destino.values())
            sobram = no_destino - na_origem
            faltam = na_origem - no_destino
            onde = f"{tabela.nome} ({codigo})" if codigo else tabela.nome
            if sobram:
                divergencias.append(f"{onde}: {sum(sobram.values())} linha(s) só no destino")
                continue
            if not faltam:
                continue
            if not gravar:
                divergencias.append(f"{onde}: faltam {sum(faltam.values())} linha(s) no destino")
                continue
            if tabela.isolada and empresa is None:
                # O RLS não deixa gravar linha sem empresa; essas só vêm das migrações.
                divergencias.append(f"{onde}: {sum(faltam.values())} linha(s) sem empresa que o destino não tem")
                continue
            destino.executemany(insercao(tabela), em_ordem_de_referencia(tabela, list(faltam.elements())))
            copiadas += sum(faltam.values())
            for coluna in tabela.identidades:
                posicao = [nome for nome, _ in tabela.colunas].index(coluna)
                valores = [int(linha[posicao]) for linha in na_origem if linha[posicao] is not None]
                if valores:
                    maiores[coluna] = max(maiores.get(coluna) or 0, *valores)
        if gravar:
            acertar_identidades(destino, tabela, maiores)
        resumo.append((tabela.nome, total, existentes, copiadas))
    com_contexto(destino, None)
    return resumo, divergencias


def imprimir(resumo, gravar):
    largura = max(len(nome) for nome, *_ in resumo)
    cabecalho = f"{'tabela':<{largura}}  {'origem':>8}  {'destino':>8}"
    print(cabecalho + (f"  {'copiadas':>8}" if gravar else ""))
    for nome, total, existentes, copiadas in resumo:
        linha = f"{nome:<{largura}}  {total:>8}  {existentes:>8}"
        print(linha + (f"  {copiadas:>8}" if gravar else ""))


def main():
    argumentos = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    argumentos.add_argument("origem", help="conexão do banco de onde os dados saem (libpq)")
    argumentos.add_argument("destino", help="conexão do banco para onde os dados vão (libpq)")
    argumentos.add_argument("--conferir", action="store_true", help="só compara, sem gravar nada")
    opcoes = argumentos.parse_args()
    gravar = not opcoes.conferir

    try:
        with conectar("origem", opcoes.origem, leitura=True) as origem, conectar(
            "destino", opcoes.destino, leitura=not gravar
        ) as destino:
            host_origem, versao_origem, migracoes_origem = descrever(origem, "origem")
            host_destino, versao_destino, migracoes_destino = descrever(destino, "destino")
            print(f"Origem:  {host_origem}, migração {versao_origem} ({migracoes_origem} versões)")
            print(f"Destino: {host_destino}, migração {versao_destino} ({migracoes_destino} versões)")
            if (versao_origem, migracoes_origem) != (versao_destino, migracoes_destino):
                raise Recusa("Os dois bancos estão em migrações diferentes: suba no destino o mesmo backend da origem.")

            tabelas_origem = ler_tabelas(origem)
            tabelas = ler_tabelas(destino)
            diferentes = sorted(
                nome
                for nome in tabelas.keys() | tabelas_origem.keys()
                if nome not in tabelas or nome not in tabelas_origem or tabelas[nome] != tabelas_origem[nome]
            )
            if diferentes:
                raise Recusa(f"As tabelas não são iguais nos dois bancos: {', '.join(diferentes)}.")
            ordem = em_ordem_de_dependencia(destino, tabelas)
            # A empresa tem a política de leitura privilegiada do dono: ele vê todas.
            empresas = origem.execute(f"SELECT codigo, id::text FROM {SCHEMA}.empresa ORDER BY codigo").fetchall()
            print(f"Empresas na origem: {', '.join(codigo for codigo, _ in empresas) or 'nenhuma'}\n")

            with origem.cursor() as leitura, destino.cursor() as escrita:
                if gravar:
                    escrita.execute("SET CONSTRAINTS ALL DEFERRED")
                    gatilhos(escrita, ordem, "DISABLE")
                resumo, divergencias = comparar(leitura, escrita, ordem, empresas, gravar=gravar)
                imprimir(resumo, gravar)
                if gravar and not divergencias:
                    gatilhos(escrita, ordem, "ENABLE")
                    # A conferência roda de novo sobre o que acabou de ser gravado, antes do commit.
                    _, divergencias = comparar(leitura, escrita, ordem, empresas, gravar=False)
            print()
            if divergencias:
                destino.rollback()
                print("Os bancos divergem" + (" e nada foi gravado:" if gravar else ":"))
                for divergencia in divergencias:
                    print(f"  - {divergencia}")
                return 1
            if gravar:
                destino.commit()
                print(f"Pronto: {sum(c for *_, c in resumo)} linha(s) copiadas, e o destino confere com a origem.")
            else:
                print("Os dois bancos têm os mesmos dados.")
            return 0
    except Recusa as recusa:
        print(f"\n{recusa}", file=sys.stderr)
        return 2
    except psycopg.Error as erro:
        print(f"\nErro do banco, nada foi gravado: {erro}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
