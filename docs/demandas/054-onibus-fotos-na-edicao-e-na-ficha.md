---
id: 054
titulo: Enviar e excluir as fotos do ônibus na edição e mostrá-las na galeria da ficha
status: concluida
prioridade: MVP
depende_de: [037b, 011c, 006]
telas: ["Cadastros-Onibus.dc.html: galeria da ficha (Frente, Lateral, Interior; 037b)", "Painel Editar do ônibus (006, 011c), com um passo novo 'Fotos' no padrão do passo Documentos"]
perfis: [administrador, diretor, administrativo, trafego, manutencao]
criada_em: 2026-10-27
---

# 054 — Fotos do ônibus

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema
Pedido da Isabela (27/10/2026): "Na edição, galeria de fotos (envio e exclusão), no mesmo padrão dos documentos."

A ficha do ônibus já tem, no design, a galeria com três quadros: Frente (grande), Lateral e Interior (037b). Hoje eles mostram sempre "Sem foto" ("Sem fotos nesta fase", `ficha-do-onibus.ts`). Os documentos do ônibus são anexados no passo "Documentos" do painel Novo/Editar e gravados junto com o cadastro (ADR-026), com o arquivo no storage pela API (ADR-024).

## Objetivo
O administrador envia, troca e exclui as fotos de frente, lateral e interior do ônibus no painel Editar, e todos que veem a ficha passam a ver as fotos na galeria.

## Histórias
- Como administrador, quero pôr as fotos do ônibus no cadastro, para todos reconhecerem o veículo.
- Como tráfego, quero ver a foto do ônibus na ficha, para conferir qual é na garagem.

## Regras de negócio
- **RN-1** **Posições.** Cada ônibus tem até três fotos, uma em cada posição da galeria: **Frente**, **Lateral** e **Interior**. Enviar foto numa posição ocupada troca a foto dela. _(fonte: design da ficha, 037b; [DECISÃO] as três posições do design, sem fotos avulsas)_
- **RN-2** **Onde se envia.** No painel **Editar** do ônibus, o passo novo **"Fotos"**, depois de "Documentos", no mesmo padrão do passo Documentos (011c): uma linha por posição, com a miniatura (ou "Sem foto") e as ações "Enviar foto" (vazia), "Trocar" e "Excluir" (com foto). "Enviar" e "Trocar" abrem a área "Arraste a foto aqui, ou escolha um arquivo" (011a). O painel **Novo** não tem o passo: as fotos entram depois de o ônibus existir. _(fonte: pedido da Isabela, "na edição"; 011a; 011c)_
- **RN-3** **Arquivo:** JPG ou PNG, conferido pelo conteúdo e não só pela extensão, até 10 MB, como os documentos. Mensagens: "Envie uma foto (JPG ou PNG)." e "O arquivo passa de 10 MB. Envie um arquivo menor.". A tela confere antes de enviar, e a API de novo. _(fonte: 011a RN de tipos e tamanho)_
- **RN-4** **Gravado junto.** Envio, troca e exclusão ficam pendentes no painel (a miniatura nova aparece com o selo "Nova"; a excluída, com "Será excluída" e "Desfazer") e só valem ao clicar em "Salvar alterações", junto com o resto do cadastro, tudo ou nada. "Cancelar" descarta tudo. Storage fora do ar: 503, nada gravado, e o painel continua aberto com a mensagem "Não foi possível enviar as fotos agora. Tente de novo em alguns minutos." _(fonte: ADR-026; 046 CA-9)_
- **RN-5** **Nada se apaga.** Excluir ou trocar tira a foto da galeria, mas o arquivo continua guardado e registrado (como o logo, ADR-032); não há tela para recuperar a foto antiga nesta demanda. _(fonte: ADR-010; ADR-032)_
- **RN-6** **Galeria da ficha.** Os três quadros mostram a foto da posição, recortada para preencher o quadro sem deformar; sem foto, continua "Sem foto". Clicar numa foto abre o modal "Foto · <posição> · ônibus <prefixo>" com a foto inteira, "Enviada por <nome> em dd/mm/aaaa" e "Fechar" (Esc fecha). Carregando, os quadros mostram o esqueleto; se a foto não carregar, o quadro volta a "Sem foto" sem quebrar a ficha. _(fonte: design 037b; [HIPÓTESE] modal)_
- **RN-7** **Quem.** Veem as fotos todos que veem a ficha do ônibus; enviam, trocam e excluem só os que editam o ônibus (constante `SO_ADMINISTRADOR` do módulo; `editar_onibus` depois da 050a). Ônibus desativado: as fotos aparecem, e o painel não abre (006). _(fonte: 006; 050a)_
- **RN-8** **Isolamento e acesso ao arquivo:** a foto só sai pela API, para quem vê o ônibus, da empresa da sessão (ADR-024); de outra empresa, 404. Cache privado; o endereço muda quando a foto muda, para a troca aparecer na hora. _(fonte: ADR-024; ADR-032)_
- **RN-9** **Auditoria:** no histórico do ônibus (aba de histórico da ficha, 006), "Foto da frente enviada", "Foto da lateral trocada", "Foto do interior excluída", com quem e quando, sem o arquivo. _(fonte: 003; 006)_

## Critérios de aceite
- **CA-1** (enviar) Dado a Marcela (Administrador) no painel Editar do ônibus 1005, Quando vai ao passo "Fotos", envia um JPG de 2 MB em Frente e clica em "Salvar alterações", Então o painel fecha, o quadro Frente da ficha mostra a foto, e Lateral e Interior continuam "Sem foto".
- **CA-2** (trocar e excluir) Dado o 1005 com foto de Frente e de Lateral, Quando a Marcela troca a de Frente, exclui a de Lateral e salva, Então a ficha mostra a foto nova na Frente e "Sem foto" na Lateral; o histórico mostra "Foto da frente trocada" e "Foto da lateral excluída", com o autor.
- **CA-3** (pendente até salvar) Dado o passo Fotos com uma foto nova e uma marcada "Será excluída", Quando a Marcela clica em "Cancelar", Então nada muda na ficha. Quando marca "Será excluída" e clica em "Desfazer", Então a foto volta ao normal.
- **CA-4** (arquivo inválido) Dado o passo Fotos, Quando escolhe um PDF ou um `.jpg` que na verdade é um texto, Então vê "Envie uma foto (JPG ou PNG)."; Quando escolhe uma foto de 12 MB, Então vê "O arquivo passa de 10 MB. Envie um arquivo menor."; pela API, 422 nos dois casos, e nada é gravado.
- **CA-5** (tudo ou nada) Dado o storage fora do ar, Quando a Marcela muda a placa do 1005 e envia uma foto, Então recebe a mensagem da RN-4, e nem a placa nem a foto mudam.
- **CA-6** (Novo sem fotos) Dado o painel "Novo ônibus", Então não há passo "Fotos".
- **CA-7** (ver e ampliar) Dado o Júlio (Tráfego) na ficha do 1005 com foto de Frente, Quando clica na foto, Então abre o modal com a foto inteira e "Enviada por Marcela Bastos em <data>"; Esc fecha. O Júlio não vê o passo Fotos (não abre o painel) e, pela API, enviar foto recebe 403.
- **CA-8** (falha ao carregar) Dado a imagem da Frente indisponível, Quando a ficha abre, Então o quadro mostra "Sem foto" e o resto da ficha funciona.
- **CA-9** (isolamento) Dado as empresas A e B, Quando um usuário de B pede a foto de um ônibus de A pela API, Então recebe 404.
- **CA-10** (desativado) Dado um ônibus desativado com foto, Quando o Sr. Lessa abre a ficha, Então vê a foto; "Editar" não aparece.

## Dados de teste
Massa da HML: ônibus 1005; Marcela Bastos (Administrador), Júlio Ramos (Tráfego), Sr. Lessa (Diretor). Fotos de teste: imagens fictícias geradas no teste (sem pessoas nem placas reais); storage fora do ar simulado como no `LogoComStorageForaDoArTest` (046).

## Fora do escopo
- Fotos avulsas além das três posições; reordenar fotos; legenda livre.
- Miniatura na coluna "Foto" da lista de ônibus (037a): fica para uma demanda curta depois desta.
- Fotos no painel Novo; recuperar foto excluída; fotos do motorista.

## Perguntas em aberto
- [x] (não bloqueante) Quantas fotos por ônibus? — [DECISÃO] as três do design (RN-1). Se precisar de mais, vira demanda com um visualizador de galeria.

## Notas do analista
- **Tamanho:** 2,5 a 3 dias.
- **Arquivos compartilhados:** `ficha-do-onibus.html` e `.ts` (a 058 troca o texto do botão, mesma trilha; a 050a troca `podeAdministrar`). O endpoint novo usa a constante de autorização do módulo de frota, para a 050a trocar num lugar só.

<!-- ===== Seções do DEV ===== -->

## Plano técnico
- **Migração `V76__fotos_do_onibus.sql`** (V72 a V75 são da 051a, 051b, 050a e 052): `movia.veiculo_foto` com `empresa_id`, RLS com `FORCE`, uma foto atual por posição (índice único parcial em `retirada_em IS NULL`), registro imutável (`UPDATE` só de `retirada_em`, sem `DELETE`). Reversível pelo `DROP TABLE` indicado.
- **Backend `frota`:** `FotosDoOnibus` (confere JPG/PNG pelo conteúdo e até 10 MB, grava o arquivo pelo `ArquivosDaEmpresa` do módulo de documentos, marca a retirada da anterior e registra "Foto da frente enviada/trocada/excluída" no histórico do ônibus); `ServicoDeOnibus.editar` aplica as fotos na mesma transação do cadastro (tudo ou nada; storage fora do ar vira 503 com a mensagem da RN-4); `OnibusController`: `fotosExcluidas` nos dados e as partes `foto.<posição>` no `POST /api/onibus/{id}/cadastro` (constante `SO_ADMINISTRADOR` já existente), `GET /api/onibus/{id}/fotos/{foto}` (404 de outra empresa, cache privado e longo) e `ficha.fotos` na ficha.
- **Limites de envio:** `max-request-size` do Spring e `client_max_body_size` do nginx sobem para 45 MB (três fotos de até 10 MB junto com o cadastro).
- **Frontend `frota`:** passo "3. Fotos" no painel Editar (`passo-fotos.*`), galeria da ficha com a foto, esqueleto e volta a "Sem foto" na falha, modal `modal-da-foto.ts`, linha do histórico.
- **Testes:** `FotosDoOnibusTest` e `FotosDoOnibusForaDoArTest` (Postgres e MinIO reais), `fotos-054.spec.ts` e e2e `onibus-054.spec.ts`.
## Notas do dev
**Como testar à mão** (seed local): entrar como `marcela.bastos@exemplo.com.br`, abrir a ficha do 1005 → "Editar" → "3. Fotos" → "Enviar foto" na Frente → escolher um JPG ou PNG → "Salvar alterações": o quadro Frente mostra a foto, e o histórico do Resumo diz "Foto da frente enviada". Clicar na foto abre "Foto · Frente · ônibus 1005" com "Enviada por Marcela Bastos em …"; Esc fecha. Um PDF ou uma foto de mais de 10 MB é recusado na linha.

**Testes por CA**
- CA-1: backend `FotosDoOnibusTest.ca1_…`; unitário `fotos-054.spec.ts` "CA-1/RN-4 …" e "CA-1/RN-2 e RN-4 …"; e2e `onibus-054.spec.ts` "CA-6, CA-4, CA-3, CA-1 e CA-2 …".
- CA-2: backend `ca2_ca5Rn5_…` (galeria, histórico com o autor e nada apagado); unitário "CA-2/RN-9 …"; e2e "CA-6, CA-4, CA-3, CA-1 e CA-2 …".
- CA-3: unitário "CA-3/RN-4 …" ("Será excluída" e "Desfazer"); e2e (a foto nova não vale ao fechar o painel).
- CA-4: backend `ca4_…` (422 nos dois casos, nada gravado); unitários "RN-3 …" e "CA-4/RN-3 …"; "CA-4: o 422 de uma foto leva ao passo Fotos …"; e2e.
- CA-5: backend `FotosDoOnibusForaDoArTest.ca5_…` (503, placa e foto não mudam); unitário "CA-5/RN-4 …".
- CA-6: unitário "CA-6 …"; e2e.
- CA-7: backend `ca7_…` (o tráfego vê a foto e recebe 403 ao enviar); e2e "CA-7 e CA-8 …" (modal com "Enviada por", Esc, sem "Editar").
- CA-8: e2e "CA-7 e CA-8 …" (foto indisponível → "Sem foto", resto da ficha de pé).
- CA-9: backend `ca9_isolamento_…` (404 de outra empresa, também com o id de um ônibus dela); `CatalogoRlsTest` confere o RLS da tabela nova.
- CA-10: backend `ca10_…` (desativado mostra a foto). "Editar" já não aparece no desativado (006).

**Decisões**
- [DECISÃO] Migração renumerada para V76 (V72 a V75 entraram com a 051a, a 051b, a 050a e a 052).
- [DECISÃO] A foto da galeria é servida com cache privado de um ano: o endereço tem o id da foto, que muda quando ela é trocada (RN-8).
- [DECISÃO] O passo Fotos aparece na barra de passos do Editar; "Salvar alterações" grava tudo em qualquer passo, como antes. Abrindo o painel pela lista (sem a ficha), o passo lê as fotos atuais ao entrar.
- [DECISÃO] A legenda do modal usa a data do envio em São Paulo (dd/mm/aaaa).
- [DECISÃO] Os limites de envio subiram para 45 MB (Spring e nginx), para três fotos de 10 MB irem junto com o cadastro (RN-4).
- O histórico grava "foto.<posição>" como campo alterado, sem o arquivo (RN-9).

**Débitos**
- Miniatura na lista de ônibus (fora do escopo) e recuperar foto excluída (fora do escopo).

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela. Backend (60 testes de frota, isolamento e módulos), lint, testes unitários, build e os e2e das telas tocadas (`onibus-054`, `cadastro-com-documentos`, `onibus-006`, `onibus-037b`, `documentos-onibus`, e, depois de trazer a 050a, a 051b e a 052, `reportar-058`, `casca-057`, `configuracoes-056` e `configuracoes`) verdes na branch.
