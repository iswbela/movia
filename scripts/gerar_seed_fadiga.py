"""
Gera o seed local dos eventos de fadiga da Irmãos Lessa (demanda 045): cochilo, celular, bocejo e freada, com a
série de telemetria (velocidade e posição a cada meio segundo, 20 segundos em volta do evento) e os vídeos de
exemplo (sem arquivo: a tela os desenha, RN-9). Rode de novo sempre que mudar:

  python scripts/gerar_seed_fadiga.py

Saída: backend/src/main/resources/db/seed-local/R__viagens_ficticias_fadiga.sql. O nome faz o Flyway rodá-lo
depois do seed das viagens, que os eventos referenciam. A viagem, o ônibus e o motorista de cada evento vêm da
viagem da massa no dia e no nº (como a API faria pela viagem do ônibus no horário, RN-2).

Datas relativas a hoje: "D" é o dia de hoje em America/Sao_Paulo (${diaDaMassa}); cada evento é D + deslocamento,
com a hora. Ao reaplicar, a demonstração recomeça: os eventos da massa voltam ao original e o histórico deles é
apagado. Os eventos recebidos pela API ficam.
"""

import math
import random
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "backend/src/main/resources/db/seed-local/R__viagens_ficticias_fadiga.sql"

EMPRESA_IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001"
NAMESPACE = uuid.UUID("2f8e6c1a-4b7d-4e95-a3c0-5d1f9b2e7a46")
JULIO = ("7b3e9d10-5a1c-4c2e-8f00-000000000003", "Júlio Ramos")
TRECHO_S = 20
EVENTO_S = 10
PASSO_S = 0.5

# (chave, tipo, gravidade, deslocamento do dia, hora, nº da viagem e deslocamento do dia dela, local,
#  ponto de partida (lat, lon), rumo em graus, velocidade km/h, duração ms, velocidade final, g,
#  câmeras, situação, tratativa)
EVENTOS = [
    ("robson-freada", "freada", "leve", 0, "04:31:20", (1, 0), "Trevo da MG-424, sentido Laticínios Vertente",
     (-19.4706, -44.1690), 300, 46, 1600, 30, 0.28, ("frontal", "cabine"), "novo", None),
    ("paulo-freada", "freada", "grave", -1, "22:52:40", (46, -1), "Av. João César de Oliveira, 2500",
     (-19.9861, -44.0058), 145, 58, 2100, 6, 0.70, ("frontal", "cabine"), "novo", None),
    ("reginaldo-cochilo", "cochilo", "grave", -1, "22:41:05", (47, -1), "BR-040, perto do Trevo de Ouro Preto",
     (-20.0900, -43.9330), 140, 61, 2400, None, None, ("cabine",), "novo", None),
    ("reginaldo-bocejo", "bocejo", "leve", -1, "22:36:30", (47, -1), "Praça do Cardoso",
     (-20.0540, -43.9610), 140, 64, 4000, None, None, ("cabine",), "novo", None),
    ("leandro-celular", "celular", "media", -1, "12:58:12", (19, -1), "Bairro Jardim Arizona",
     (-19.4645, -44.1790), 300, 44, 6000, None, None, ("cabine",), "em_analise", None),
    ("sabrina-freada", "freada", "media", 0, "00:12:44", (50, -1), "Av. Juiz Marco Túlio Isaac, 1500",
     (-19.9687, -44.1810), 90, 42, 1800, 15, 0.43, ("frontal", "cabine"), "tratado",
     "Manobra correta: pedestre atravessou fora da faixa. Sem tratativa com a motorista."),
    ("caio-cochilo", "cochilo", "grave", -3, "21:58:30", (44, -3), "Trevo da MG-424",
     (-19.4710, -44.1677), 120, 38, 1600, None, None, ("cabine",), "tratado",
     "Conversamos com o Caio: noite mal dormida. Trocou para o turno da manhã nesta semana."),
]


def velocidade(tipo, v0, v1, duracao_ms, t, sorteio):
    if tipo != "freada":
        return max(0.0, v0 + math.sin(t * 0.7) * 1.2 + sorteio.uniform(-0.4, 0.4))
    duracao = duracao_ms / 1000
    if t < EVENTO_S:
        return v0 + math.sin(t * 0.7) * 1.0
    if t < EVENTO_S + duracao:
        return v0 - (v0 - v1) * ((t - EVENTO_S) / duracao)
    return max(0.0, v1 - (t - EVENTO_S - duracao) * 1.5)


def serie(e):
    chave, tipo, _, _, _, _, _, (lat, lon), rumo, v0, duracao, v1, _, _, _, _ = e
    sorteio = random.Random(chave)
    pontos, metros = [], 0.0
    passos = int(TRECHO_S / PASSO_S)
    for i in range(passos + 1):
        t = i * PASSO_S
        v = velocidade(tipo, v0, v1, duracao, t, sorteio)
        rad = math.radians(rumo)
        p_lat = lat + metros * math.cos(rad) / 111320
        p_lon = lon + metros * math.sin(rad) / (111320 * math.cos(math.radians(lat)))
        pontos.append(f'{{"t": {t:.1f}, "v": {v:.1f}, "lat": {p_lat:.6f}, "lon": {p_lon:.6f}}}')
        metros += v / 3.6 * PASSO_S
    return "[" + ", ".join(pontos) + "]"


def texto(v):
    return "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"


def main():
    linhas = []
    videos = []
    historicos = []
    ids = []
    for e in EVENTOS:
        (chave, tipo, gravidade, desloc, hora, (numero, desloc_viagem), local, (lat, lon), _, v0, duracao, v1, g,
         cameras, situacao, tratativa) = e
        id_ = uuid.uuid5(NAMESPACE, chave)
        ids.append(f"'{id_}'")
        linhas.append(
            f"    ('{id_}', 'massa-{chave}', '{tipo}', '{gravidade}', {desloc}, time '{hora}', {desloc_viagem}, {numero}, "
            f"{texto(local)}, {lat}, {lon}, {v0}, {duracao}, {'NULL' if v1 is None else v1}, "
            f"{'NULL' if g is None else g}, '{situacao}', {texto(tratativa)}, '{serie(e)}')"
        )
        for camera in cameras:
            videos.append(f"    ('{uuid.uuid5(NAMESPACE, chave + ':' + camera)}', '{id_}', '{camera}')")
        if situacao != "novo":
            historicos.append(
                f"    ('{uuid.uuid5(NAMESPACE, chave + ':historico')}', '{id_}', {desloc}, time '{hora}', "
                f"'{situacao}', {texto(tratativa)})"
            )

    sql = f"""-- Gerado por scripts/gerar_seed_fadiga.py. Não edite à mão.
-- Eventos de fadiga fictícios da Irmãos Lessa (demanda 045), só no perfil "local", com as datas relativas ao dia
-- de hoje: ${{diaDaMassa}}
-- Ao reaplicar, os eventos da massa voltam ao original e o histórico deles é apagado. Os recebidos pela API ficam.

SELECT set_config('app.empresa_id', '{EMPRESA_IML}', true);

DELETE FROM movia.historico WHERE entidade = 'fadiga_evento' AND registro_id IN ({", ".join(ids)});

INSERT INTO movia.fadiga_evento (id, empresa_id, referencia, tipo, gravidade, ocorrido_em, veiculo_id, motorista_id,
                                 viagem_id, local, latitude, longitude, velocidade_kmh, duracao_ms,
                                 velocidade_final_kmh, desaceleracao_g, inicio_do_trecho, serie, situacao, tratativa,
                                 versao, recebido_em)
SELECT e.id::uuid, '{EMPRESA_IML}', e.referencia, e.tipo, e.gravidade,
       ((dia.d + e.desloc) + e.hora) AT TIME ZONE 'America/Sao_Paulo', v.veiculo_id, v.motorista_id, v.id, e.local,
       e.latitude, e.longitude, e.velocidade, e.duracao, e.velocidade_final, e.g,
       ((dia.d + e.desloc) + e.hora - interval '{EVENTO_S} seconds') AT TIME ZONE 'America/Sao_Paulo',
       e.serie::jsonb, e.situacao, e.tratativa, 0,
       ((dia.d + e.desloc) + e.hora + interval '40 seconds') AT TIME ZONE 'America/Sao_Paulo'
  FROM (SELECT '${{diaDaMassa}}'::date AS d) dia
 CROSS JOIN (VALUES
{",\n".join(linhas)}
  ) AS e (id, referencia, tipo, gravidade, desloc, hora, desloc_viagem, numero, local, latitude, longitude,
          velocidade, duracao, velocidade_final, g, situacao, tratativa, serie)
  JOIN movia.viagem v ON v.data = dia.d + e.desloc_viagem AND v.numero = e.numero
ON CONFLICT (id) DO UPDATE SET
    referencia = EXCLUDED.referencia, tipo = EXCLUDED.tipo, gravidade = EXCLUDED.gravidade,
    ocorrido_em = EXCLUDED.ocorrido_em, veiculo_id = EXCLUDED.veiculo_id, motorista_id = EXCLUDED.motorista_id,
    viagem_id = EXCLUDED.viagem_id, local = EXCLUDED.local, latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude, velocidade_kmh = EXCLUDED.velocidade_kmh, duracao_ms = EXCLUDED.duracao_ms,
    velocidade_final_kmh = EXCLUDED.velocidade_final_kmh, desaceleracao_g = EXCLUDED.desaceleracao_g,
    inicio_do_trecho = EXCLUDED.inicio_do_trecho, serie = EXCLUDED.serie, situacao = EXCLUDED.situacao,
    tratativa = EXCLUDED.tratativa, versao = 0, recebido_em = EXCLUDED.recebido_em;

-- Vídeos de exemplo (RN-9): sem arquivo.
INSERT INTO movia.fadiga_video (id, empresa_id, evento_id, camera, exemplo)
SELECT v.id::uuid, '{EMPRESA_IML}', v.evento_id::uuid, v.camera, true
  FROM (VALUES
{",\n".join(videos)}
  ) AS v (id, evento_id, camera)
ON CONFLICT (id) DO NOTHING;

-- Quem mudou a situação dos eventos que não estão como novos (RN-3).
INSERT INTO movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_id, autor_nome, entidade, registro_id,
                             operacao, alteracoes, motivo)
SELECT h.id::uuid, '{EMPRESA_IML}', ((dia.d + h.desloc) + h.hora + interval '9 hours') AT TIME ZONE 'America/Sao_Paulo',
       'usuario', '{JULIO[0]}', '{JULIO[1]}', 'fadiga_evento', h.evento_id::uuid, 'alteracao',
       jsonb_build_array(jsonb_build_object('campo', 'situacao', 'antes', 'novo', 'depois', h.situacao,
                                            'sensivel', false)),
       h.motivo
  FROM (SELECT '${{diaDaMassa}}'::date AS d) dia
 CROSS JOIN (VALUES
{",\n".join(historicos)}
  ) AS h (id, evento_id, desloc, hora, situacao, motivo);
"""
    SAIDA.write_text(sql, encoding="utf-8", newline="\n")
    print(f"OK: {len(EVENTOS)} eventos, {len(videos)} vídeos de exemplo e {len(historicos)} entradas de histórico em {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
