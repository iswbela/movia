# QA da demanda 011a: documentos do ônibus com validade, anexo e "Parado (documento)"

- **Demanda:** `docs/demandas/011a-onibus-documentos-com-validade-anexo-e-parado.md`
- **Código verificado:**
  - 1ª rodada: branch `demanda/011a-onibus-documentos-com-validade-anexo-e-parado` no commit `ce02b28` (PR #14);
  - 2ª rodada: a mesma branch no commit `3c6d078`, com as correções `84cf890`, `00286b5` e `e520527`.
  - Branch do QA: `qa/011a-documentos`.
- **Data:** 08/10/2026 (as duas rodadas)
- **Veredito:**
  - 1ª rodada: **reprovada** (1 defeito médio e 2 baixos);
  - 2ª rodada: **aprovada**. Os três defeitos e a O-4 foram corrigidos e conferidos, e os 28 critérios continuam passando. Ficam só observações, sem defeito aberto.

## 2ª rodada (commit `3c6d078`)

1. **O que mudou:**
   - D-1: o link do arquivo comum abre pela API, como o "Abrir". Com o storage fora do ar, a API responde 503 "Não foi possível abrir o arquivo agora. Tente de novo.", e a leitura do protegido não fica gravada;
   - D-2: "Remover arquivo" e "Continuar sem arquivo";
   - D-3: o modal não fecha enquanto salva, e "Cancelar" fica desabilitado;
   - O-4: o arquivo protegido sai com o nome genérico.

   Li o diff das correções e dos testes novos do dev.
2. **Sondagens viraram verificações** em `documentos-011a-escrita-qa.spec.ts`:
   - **"011a D-1":** com o MinIO parado, o clique no `licenca-1011.pdf` recebe 503. A linha mostra "Não foi possível abrir o arquivo agora. Tente de novo.", a aba aberta no clique é fechada, e nenhuma página de erro fica para trás. A API, chamada direto, responde com esse mesmo título. Com o MinIO de volta, o mesmo clique abre o arquivo e a mensagem some. Print: `qa011a-r2-arquivo-comum-storage-fora.png`;
   - **"011a CA-21" (ampliado):** com o MinIO parado, o "Abrir" do CRLV protegido recebe 503 com a mesma mensagem na linha, e o número de leituras não muda. **O-4:** o `Content-Disposition` traz `documento.jpg`, sem `crlv-1019`;
   - **"011a CA-20" (ampliado):** o arquivo comum abre numa aba `blob:` e mantém o nome `licenca-1011.pdf` no cabeçalho;
   - **"011a D-2":**
     - com `planilha.xlsx` recusado, "Continuar sem arquivo" tira a mensagem e libera o botão;
     - com um PDF escolhido, "Remover arquivo" volta a área ao estado vazio;
     - salvar só a validade grava 15/05/2028 sem arquivo: "nenhum arquivo", aviso de sucesso e uma entrada no histórico;
   - **"011a D-3":**
     - com o envio falhando, o Esc não fecha durante o "Salvando…" e volta a fechar depois do erro, sem gravar nada;
     - com a resposta lenta, "Cancelar" fica desabilitado, e o Esc e o clique fora não fecham o modal;
     - quando a resposta chega, o modal fecha, o aviso aparece e a linha mostra 28/08/2029, igual ao banco, com uma entrada no histórico.
3. **Regressão do zero:**

   | Suíte | Resultado |
   |---|---|
   | Backend `clean verify` | 143/143 (inclui `ArmazenamentoForaDoArTest.qaD1_…` e os 2 do QA) |
   | Frontend lint | limpo |
   | Frontend testes | 202/202 |
   | Frontend build | sem aviso |
   | Ponta a ponta do repositório (banco novo) | 21/21 |
   | Ponta a ponta do QA (banco novo) | 26/26 (9 de leitura e 17 de escrita) |

4. **Continuam como observação:** a O-1 (erro interno vira 403) aparece de novo na falha fechada do CA-21, que segue atendida. A O-3 é decisão do analista. As duas o dev deixou registradas nas notas da demanda.

O restante deste relatório é a 1ª rodada. Os defeitos estão marcados como corrigidos.

## Como foi verificado

1. **Leitura do código e dos testes** contra as RN-1 a RN-31 e os CA-1 a CA-28, com as decisões de 08/10/2026 (P-1 a P-6). Arquivos lidos: V16, módulo `documentos` (serviço, cálculo, conferência do arquivo, `ArmazenamentoS3`, erros), `DocumentosDoOnibusController`, `OnibusController`, aba, modal, ficha e lista, seed e script.
2. **Suítes do zero, nesta máquina:**
   - backend `./mvnw clean verify`: 140 testes, nenhuma falha (`DocumentosDoOnibusTest` 19, `ArmazenamentoForaDoArTest` 1, `SeedLocalTest` 3, `CatalogoRlsTest` 3);
   - frontend: `npm run lint` limpo, `npm test` com 198 testes em 22 arquivos e `npm run build` sem aviso.
3. **Teste de backend do QA** `QaDocumentosRelogioEIsolamentoTest` (2 testes, passam), com um relógio da aplicação ajustável:
   - CA-10 na virada do dia em São Paulo;
   - isolamento A/B além do teste do dev.
4. **Ponta a ponta do QA**, num banco local novo, com o backend no perfil local e o MinIO do worktree (relógio real, 08/10/2026):
   - `frontend/e2e-qa/documentos-011a-leitura-qa.spec.ts`: 9 testes;
   - `frontend/e2e-qa/documentos-011a-escrita-qa.spec.ts`: 17 testes;
   - os 26 passam na rodada final. Os testes de escrita seguem uma ordem e partem do seed. Quatro deles são sondagens: registram o comportamento (defeitos D-1 a D-3 e a O-1) sem falhar.
5. **Relógio:** o ambiente local usa o relógio real, e a demanda fala em 06/10/2026 (P-6). Os testes de ponta a ponta calculam os dias a partir de hoje (08/10/2026: 1011 "vencido há 8 dias", 1003 "vence em 7 dias", 1006 "vence em 20 dias"). Os horários exatos do CA-10 foram conferidos no teste de backend com o relógio ajustável.
6. **Layout (CA-4):** prints em 1440 px da aba, do Resumo, da lista e do modal, comparados com o HTML de `Cadastros-Onibus.dc.html` (barra `TABS`, tabela da aba, `DST`, `btnBg`, modal `anexar`, `counters`).
7. **Regressão:** ponta a ponta do repositório 21/21 num banco novo (entrar 6, ônibus 2, ônibus-006 3, motoristas 8, documentos-onibus 2), já com o commit `ce02b28`.

## Critérios de aceite

| CA | Resultado | Evidência |
|---|---|---|
| CA-1 | passou | No banco local novo: IML e Expresso Vale Sereno com os 7 tipos da RN-4 (ordem, dono, obrigatório e abertura registrada iguais à tabela) e faixas 15/30 em todas as empresas. Backend `ca1_…`: faixas 30/15 recusadas por `faixa_severidade_coerente`. |
| CA-2 | passou | Backend `ca2_…`. E2e QA "CA-2 (tela)": na EVS com faixas 7/20, aferição inativa e "Vistoria do cliente" opcional, o ônibus 2001 mostra CRLV, Seguro APP/RC, Licença de fretamento e "Vistoria do cliente (opcional)", sem aferição. O seguro aparece com "!vence em 10 dias" (classe `atencao`) e a vistoria com "×vencido há 3 dias". O chip fica "●Na frota", e o quadro não é vermelho. |
| CA-3 | passou | `CatalogoRlsTest` agora exige `tipo_documento`, `faixa_severidade` e `documento`: RLS habilitado e forçado, política por `empresa_atual()` e índice começando por `empresa_id`. |
| CA-4 | passou | Checklist com os prints de 1440 px. Seguem o design: a barra de abas em pílula com a aba ativa grafite e só Resumo e Documentos, e o selo de 20 px (vermelho `#e23a2b` com vencido, laranja `#e0702a` nos demais). A tabela tem as colunas Documento · Validade · Situação · Arquivo e o botão à direita (grafite fora de "em dia", claro em "em dia"). Os chips têm as cores da RN-8. A nota fica abaixo da tabela. O modal tem título, subtítulo, área tracejada que fica verde com "✓ nome" e "Trocar arquivo", "Nova validade" e "Cancelar" / "Salvar e atualizar validade". O chip "Parado (documento)" e o quadro vermelho seguem o design. A fonte é Poppins. Ver a O-3 sobre o amarelo de "atenção". |
| CA-5 | passou | E2e QA "CA-5", com o diretor (dias pelo relógio real):<br>• 1003: Seguro 15/10/2026 "!vence em 7 dias" laranja (`#fff0e3`/`#a3470a`), selo "1" laranja;<br>• 1006: Aferição 28/10/2026 "!vence em 20 dias" (`atencao`), selo "1" laranja;<br>• 1011: Licença 30/09/2026 "×vencido há 8 dias" vermelho, selo "1" vermelho;<br>• 1009: 01/04/2027, 15/05/2027, 15/07/2027 e 28/08/2028, os quatro "✓em dia" verdes, sem selo.<br>Ordem CRLV, Seguro, Licença, Aferição, e "nenhum arquivo" nas quatro linhas. |
| CA-6 | passou | E2e QA "CA-6": `?aba=documentos` aberto numa aba nova cai direto em Documentos (`aria-current="page"`). "Resumo" tira o parâmetro e mostra o histórico, e "Voltar" do navegador volta para Documentos. |
| CA-7 | passou | E2e QA "CA-7 e CA-15": o 1019 (Volare W9 Fly, RTA4C21), criado pela API da 006, mostra "●Na frota" e o quadro de aviso "Na frota. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.". O selo é "4" laranja, e as quatro linhas têm "sem data" e "○sem data — completar". |
| CA-8 | passou | Componente (`aba-documentos.spec.ts`, `ficha-do-onibus-011a.spec.ts`) e e2e QA "CA-8 e RN-16":<br>• com a resposta lenta, aparecem 4 linhas-esqueleto;<br>• sem conexão ou com 500 só nos documentos, aparece a mensagem da RN-16 com "Tentar de novo". O chip continua vindo da ficha, e o Resumo e o histórico funcionam;<br>• com a lista vazia, aparece "Nenhum tipo de documento configurado para ônibus nesta empresa.". |
| CA-9 | passou | E2e QA "CA-9":<br>• 1011: "■Parado (documento)" vermelho e o quadro vermelho com o texto exato;<br>• 1009: "●Na frota" e o texto neutro.<br>Nenhuma das fichas 1011, 1009 e 1003 mostra "Pronto para rodar", "Em viagem" ou "Na oficina". |
| CA-10 | passou | `QaDocumentosRelogioEIsolamentoTest.ca10_…`, com o relógio da aplicação:<br>• 15/10/2026 23:59 em São Paulo: seguro `CRITICO` com 0 dias ("vence hoje" na tela), 1003 na frota e só o 1011 parado na lista;<br>• 16/10/2026 00:00: `VENCIDO` com -1 dia, o 1003 parado na ficha e na lista, 2 parados.<br>O histórico do 1003 não ganhou entrada, e não há tarefa agendada no módulo. Um `PUT` da 006 com `situacao` e `situacaoDocumental` no corpo responde 200, e o 1003 continua parado. |
| CA-11 | passou | E2e QA "CA-11":<br>• contadores "18 na frota", "1 parado por documento" (texto `#b3261a`), "11 ônibus", "4 micros" e "3 vans";<br>• na linha do 1011, "■Parado (documento)" e a nota vermelha "licença de fretamento venceu em 30/09";<br>• o clique no contador deixa só o 1011, com contorno e `aria-pressed`, e o chip "Situação: Parado (documento)". Clicar de novo, ou em "na frota", tira o filtro;<br>• o filtro mostra Na frota 18, Parado (documento) 1 e Desativados 0;<br>• na ordenação crescente por Situação, o 1011 vem primeiro.<br>E2e QA "CA-11 (busca) e CA-12": o contador conta depois da busca. |
| CA-12 | passou | E2e QA "CA-12":<br>• com o 1011 desativado como sucata, a lista mostra "17 na frota" e "0 parados por documento" em cinza, e o filtro Desativados traz o 1011 com "–Desativado";<br>• na ficha, o chip e o quadro são os da 006, a aba mantém a licença vencida e não há "Anexar renovado" nem "Informar";<br>• a API responde 409 "Ônibus desativado não pode ser editado. Reative antes.", e a validade não muda. |
| CA-13 | passou | E2e QA "CA-13", com a admin e o `licenca-1011.pdf` (PDF válido de 300 KB):<br>• o modal tem o título e o subtítulo exatos;<br>• o aviso traz o texto exato, com "O 1011 não está mais parado por documento.";<br>• a linha mostra 30/09/2027, "✓em dia" e o link `licenca-1011.pdf`, e o selo some;<br>• o chip passa a "●Na frota", e o quadro ao texto de "em dia";<br>• o topo do histórico é "Marcela Bastos · 08/10/2026, HH:mm", com as duas linhas;<br>• na lista, "0 parados por documento";<br>• no banco, o documento de 30/09/2026 ficou `atual = false`, com `substituido_em`. |
| CA-14 | passou | E2e QA "CA-14": aviso "Validade de seguro APP/RC atualizada para 15/10/2027." (sem "parado"), "✓em dia" e "nenhum arquivo". O topo do histórico só tem "Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027". |
| CA-15 | passou | E2e QA "CA-7 e CA-15":<br>• o modal "Informar documento" mostra "CRLV do 1019 · ainda sem validade.";<br>• com `crlv-1019.jpg` e 10/03/2027, a linha fica em dia com "Arquivo protegido" e "Abrir" (dica "A abertura fica registrada."), sem o nome, e o selo passa a "3";<br>• o quadro passa a listar só os três que faltam;<br>• o histórico ganha as duas linhas, e nem o histórico gravado nem `GET …/documentos` contêm `crlv-1019`;<br>• a licença com 01/10/2026 mostra o aviso exato, o aviso de sucesso "Validade de licença de fretamento informada. O 1019 está parado por documento." e o chip "■Parado (documento)". |
| CA-16 | passou | E2e QA "CA-16", no CRLV do 1009:<br>• hoje (08/10/2026), 01/03/2027, hoje + 10 anos + 1 dia, 31/02/2027 e `3/2/2027` mostram as mensagens exatas (com as datas de hoje), e o botão fica desabilitado;<br>• a API responde 422 `problem+json` com as mesmas mensagens em `erros.validade` (também para `2027-02-31` e `31/02/2027`);<br>• a validade e o histórico não mudam. |
| CA-17 | passou | E2e QA "CA-17":<br>• no modal, `planilha.xlsx` e um PDF de 11 MB mostram as mensagens exatas;<br>• "escolha um arquivo" abre o seletor pelo teclado;<br>• na API, `falso.pdf` (texto) e o PDF de 11 MB recebem 422 com as mensagens, e um PDF de 20 MB (acima do limite do servidor) também, em pt-BR. O corpo não repete o conteúdo;<br>• o seguro não muda, e nenhum documento ficou com esses arquivos.<br>Ver o D-2. |
| CA-18 | passou | E2e QA "CA-18":<br>• o duplo clique gera um `POST` só, e o botão mostra "Salvando…" desabilitado;<br>• com a rede caída, e depois com o MinIO parado, o modal continua aberto com "✓ licenca-1009.pdf" e a data, e mostra "Não foi possível salvar agora. Verifique sua conexão e tente de novo.". A validade e o histórico não mudam.<br>Backend `ArmazenamentoForaDoArTest`. Ver o D-3. |
| CA-19 | passou | E2e QA "CA-19": a admin e um segundo `administrador` criado no teste abrem o modal do seguro do 1003. O segundo salva 15/10/2028. A admin salva depois (com arquivo) e recebe a mensagem da RN-24 no modal, que continua aberto. No banco fica 15/10/2028, e o histórico ganhou uma entrada só, do "Segundo Admin QA". |
| CA-20 | passou | E2e QA "CA-20": o Edson (manutenção) clica no link (`target="_blank"`), e o arquivo abre numa aba nova pela API. A resposta tem `Content-Type: application/pdf`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` e `Content-Disposition: inline`, e nenhuma leitura foi gravada. Ver o D-1 para a falha ao abrir. |
| CA-21 | passou | E2e QA "CA-21":<br>• o diretor clica em "Abrir" duas vezes, e cada clique abre uma aba `blob:` (resposta 200 `image/jpeg`, `no-store`) e grava uma leitura nova ("Sr. Lessa", entidade `documento`, campo `arquivo`, sem o nome);<br>• o histórico da ficha continua com 3 entradas, sem as leituras;<br>• com o `insert` em `historico` revogado, a rota responde erro, o arquivo não sai, a linha mostra "Não foi possível abrir o arquivo agora. Tente de novo." e não há leitura nova.<br>Ver a O-1 sobre o código do erro. |
| CA-22 | passou | E2e QA "CA-22":<br>• a chave do `licenca-1011.pdf` é `<id da IML>/<uuid>`, sem `licenca`, `1011`, `PFG9J23`, `pdf` ou "Lessa", e o objeto existe no MinIO com essa chave (cópia do volume);<br>• `GET` anônimo direto no MinIO, no objeto e na listagem do bucket, recebe 403;<br>• `arquivoChave`, `arquivo_chave` e `chave` com `<EVS>/roubo` no corpo são ignorados: a chave gravada começa pela IML e não tem "roubo". |
| CA-23 | passou | E2e QA "CA-23", em três testes:<br>• diretor, administrativa, tráfego e manutenção veem a aba, o chip e o quadro, sem "Informar" nem "Anexar renovado";<br>• pela API, informar e renovar dão 403 `problem+json` pt-BR, e a licença não muda;<br>• Renata (cliente) e um motorista criado no teste recebem 403 `problem+json` na lista de documentos e no arquivo. Pelo link direto, aparece "Acesso não autorizado". |
| CA-24 | passou | Backend `ca24_ca25_…` e `QaDocumentosRelogioEIsolamentoTest.ca24_…`: renovar e abrir com ids de A, pelos ônibus de A e de B, com tipos cruzados, além da ficha, da aba, do histórico e da lista. Tudo responde 404, os documentos de A não mudam, e nenhuma empresa ganha entrada ou leitura. Também e2e QA "CA-24 e CA-25", com um admin da EVS no ambiente local:<br>• oito chamadas com ids da IML (o 1011, o CRLV protegido do 1019 e o arquivo de A pelo ônibus de B) respondem 404;<br>• a lista da EVS só tem o 2001, e o link direto mostra "Ônibus não encontrado.";<br>• os documentos, o histórico e as leituras da IML ficam iguais. |
| CA-25 | passou | Mesmo e2e: a IML e a EVS anexam `crlv.pdf` com conteúdos diferentes. Cada empresa abre o seu (marcadores "EMPRESA-A" e "EMPRESA-B"), e as chaves começam cada uma pela sua empresa. |
| CA-26 | passou | E2e QA "CA-26":<br>• depois da renovação do CA-14 e de 10 edições de km pela admin, a ficha mostra 10 entradas sem a renovação;<br>• "Ver mais antigas" traz a renovação na 11ª posição;<br>• o Júlio (tráfego), pela API, recebe a entrada com `documento: Seguro APP/RC` e nada da licença do 1011. |
| CA-27 | passou | `SeedLocalTest`. No banco local novo há 72 documentos atuais de 18 veículos, sem arquivo. Contados a partir de 06/10/2026: 1 vencido (licença do 1011, -6), 1 crítico (seguro do 1003, 9), 2 em atenção (aferição do 1006, 22, e CRLV do 1014, 25) e 68 em dia. Rodar `scripts/gerar_seed_documentos.py` de novo não muda nenhum arquivo. |
| CA-28 | passou | ADR-024 (storage, chave por empresa, bucket privado, tipos e tamanho, como sai, arquivos soltos), ADR-025 (tipos e faixas por empresa, situação calculada, "Parado (documento)") e a seção "Tipos de documento e faixas de aviso" do README, com o catálogo de empresa nova. |

**Itens gerais do QA**
- **Isolamento entre empresas:** passou (CA-24, CA-25 e o teste de backend do QA). Nenhuma rota de documento devolve dado, arquivo ou leitura de outra empresa. Não há exportação.
- **Permissões:** passou (CA-23). A tela esconde o que o perfil não pode fazer, e o link direto de cliente e motorista mostra "Acesso não autorizado".
- **Estados:** carregando, erro só da aba, sem conexão, empresa sem tipos, salvando, rede caída e storage fora do ar conferidos. Ver o D-1 (falha ao abrir o arquivo comum) e o D-3 (Esc durante o salvamento).
- **Auditoria:** "validade informada", "renovação: validade X → Y" e "arquivo anexado" aparecem no histórico do ônibus, com autor e data. O nome do arquivo protegido não é gravado. As leituras do CRLV vão para o histórico da empresa e não aparecem na ficha.
- **pt-BR:** datas `dd/mm/aaaa`, textos e mensagens em pt-BR, sem código de situação na tela (exceto o JSON do D-1).
- **Responsivo:** 1440 px sem rolagem lateral na aba, no Resumo, na lista e no modal. Em 390 px a ficha estoura 446 px na horizontal, porque a casca e a tabela não têm versão de celular, que está fora do escopo (O-2).
- **Regressão:** backend 140/140, frontend 198/198, ponta a ponta do repositório 21/21.

## Defeitos

### D-1 (média, corrigido na 2ª rodada): abrir o arquivo comum quando o storage falha mostra JSON técnico numa aba nova, com a mensagem de "salvar"

- **Onde:**
  - `frontend/src/app/documentos/aba-documentos.html`: o arquivo comum é um link direto `<a target="_blank" [href]="urlDoArquivo(linha)">`, sem tratamento de erro. Só o protegido usa `abrirProtegido`, que mostra a mensagem da linha;
  - `backend/.../documentos/internal/ErrosDosDocumentos.java`: `Armazenamento.Indisponivel` vira sempre `armazenamentoIndisponivel()`, com o texto de salvar, inclusive na leitura.
- **Regras afetadas:** RN-15 ("Se a abertura falhar, aparece na linha 'Não foi possível abrir o arquivo agora. Tente de novo.'", sem distinguir o tipo de arquivo) e a regra de textos sem termo técnico.
- **Passos:**
  1. Como `marcela.bastos@exemplo.com.br`, anexar um PDF à licença de fretamento do 1011 (CA-13).
  2. Parar o MinIO (`docker stop movia-motoristas-minio-1`).
  3. Como `edson.pires@exemplo.com.br`, abrir a aba Documentos do 1011 e clicar em `licenca-1011.pdf`.
- **Esperado:** a linha mostra "Não foi possível abrir o arquivo agora. Tente de novo.", como no arquivo protegido, sem abrir uma página de erro.
- **Obtido:** abre uma aba nova com o JSON cru `{"instance":"/api/onibus/…/documentos/…/arquivo","status":503,"title":"Não foi possível salvar agora. Verifique sua conexão e tente de novo."}`. A mensagem fala em "salvar", e a linha da aba não muda. Evidência: e2e QA "RN-15 (sondagem)" e o print `qa011a-arquivo-comum-storage-fora.png`.
- **Causa provável:** o link direto não passa pelo código da aba. Abrir o arquivo comum como o protegido (busca com a sessão e abre um `blob:` numa aba aberta no clique) resolve a linha e o JSON. Separar a mensagem de leitura da de gravação no `ErrosDosDocumentos` corrige o texto da API.

### D-2 (baixa, corrigido na 2ª rodada): depois de escolher um arquivo recusado, não dá para salvar só a data

- **Onde:** `frontend/src/app/documentos/modal-do-documento.ts`. `usar()` deixa `erroDoArquivo` preenchido e `arquivo` nulo. `valida` exige `!erroDoArquivo()`, e no estado de erro só existe "escolha um arquivo" (não há "Trocar arquivo" nem "remover").
- **Regras afetadas:** RN-21 (o arquivo é opcional na renovação e no Informar) e RN-19 (o botão fica desabilitado até a validade ser aceita).
- **Passos:**
  1. Como admin, abrir "Anexar renovado" no seguro do 1009.
  2. Escolher `planilha.xlsx`: aparece "Envie um PDF ou uma foto (JPG ou PNG).".
  3. Informar uma nova validade válida (ex.: hoje + 1 ano).
- **Esperado:** o botão "Salvar e atualizar validade" fica habilitado, sem arquivo, ou existe um jeito de tirar o arquivo recusado.
- **Obtido:** o botão continua desabilitado, e não há como limpar o erro sem escolher outro arquivo válido ou cancelar e reabrir o modal (e2e QA "CA-17 (sondagem)": `botão habilitado=false; botão para tirar o arquivo recusado=0`).
- **Causa provável:** `erroDoArquivo` só é limpo quando um arquivo válido é escolhido.

### D-3 (baixa, corrigido na 2ª rodada): Esc, clique fora ou "Cancelar" durante o "Salvando…" fecham o modal, o salvamento conclui e a aba fica velha

- **Onde:** `frontend/src/app/documentos/aba-documentos.ts` e `modal-do-documento.ts`. O `Dialog` é aberto sem `disableClose`, e o "Cancelar" não é desabilitado enquanto salva. Quando o `POST` termina, `dialogo.close(r)` não tem efeito (o modal já fechou com `undefined`), então `alterar()` não mostra o aviso nem emite `registrado`.
- **Regras afetadas:** RN-22 (no sucesso, a linha, o selo, o chip e o quadro são atualizados e aparece o aviso) e RN-24 (a mensagem de "outra pessoa").
- **Passos:**
  1. Como admin, abrir "Anexar renovado" na aferição do 1009 (28/08/2028) e informar 28/08/2029.
  2. Clicar em "Salvar e atualizar validade" e, enquanto aparece "Salvando…", apertar Esc (com a rede lenta, ou pelo `page.route` com atraso do teste).
  3. Esperar a resposta e clicar de novo em "Anexar renovado" na mesma linha, com 28/08/2030.
- **Esperado:** o modal não fecha enquanto salva (ou, se fechar, a aba é atualizada quando a resposta chega).
- **Obtido:** o modal fecha. O banco fica com 28/08/2029, mas a linha continua 28/08/2028, sem aviso. A nova tentativa recebe "Este documento foi atualizado por outra pessoa enquanto você editava…", embora a outra pessoa seja o próprio usuário (e2e QA "CA-18 (sondagem)").
- **Conferido:** o Esc, no e2e. O clique fora e o "Cancelar" saem do código (backdrop padrão do CDK e botão sem `[disabled]`).
- **Causa provável:** falta travar o fechamento do diálogo (`disableClose`, ou ignorar Esc e o clique fora) e desabilitar "Cancelar" enquanto `salvando()`.

## Observações (não são defeitos desta demanda)

- **O-1 (transversal, já existia):** um erro inesperado no servidor vira 403 "Seu perfil não tem acesso a esta área." com `instance: /error`, e não 5xx. A causa é `anyRequest().denyAll()` em `SegurancaConfig`, que também nega o despacho interno para `/error`. Na falha fechada do CA-21 o critério é atendido (erro, o arquivo não sai, a linha avisa), mas o código e o título enganam o suporte e os logs. Sugestão: permitir `/error` (ou o despacho `ERROR`) numa demanda de ajuste transversal.
- **O-2:** versão de celular fora do escopo. Em 390 px a ficha e a lista estouram na horizontal, como já acontecia nas telas da 005, da 006 e da 013.
- **O-3 (para o analista):** a RN-8 pede, para "atenção", "o amarelo da faixa 'Atenção' de Alertas" (`#d9a300`), mas não diz a cor do chip. O dev usou fundo `#fff8e1` e texto `#7a5600`, no mesmo padrão de fundo claro e texto escuro dos outros chips, e não usou o `#d9a300` em lugar nenhum. A leitura é razoável e mantém o contraste, mas vale confirmar o tom com o design.
- **O-4 (resolvida na 2ª rodada: agora sai `documento.pdf`/`.jpg`/`.png`):** a resposta do arquivo protegido leva o nome original no `Content-Disposition` (`crlv-1019.jpg`). A tela não mostra o nome, e quem abre já vê o conteúdo. Mesmo assim, na 011b (laudo toxicológico) vale decidir se o nome do arquivo protegido sai no cabeçalho.
- **O-5:** na aba Documentos a página não tem `h1`: o prefixo grande fica só no Resumo, como no design, e a trilha mostra o prefixo. É um detalhe de acessibilidade, a considerar na revisão de acessibilidade.
- **O-6:** a demo segue o relógio real (P-6). A partir de 16/10/2026 o 1003 também aparece parado no ambiente local.

## Testes do QA

- `backend/src/test/java/br/com/movia/frota/internal/QaDocumentosRelogioEIsolamentoTest.java`: CA-10 com o relógio ajustável e isolamento A/B (sobe um contexto próprio, por causa do bean `Clock`).
- `frontend/e2e-qa/apoio.ts` e `playwright.qa.config.ts`: os mesmos da 013.
- `frontend/e2e-qa/apoio-documentos.ts`: datas, consultas ao banco, envio multipart, PDF e JPG de teste e a pasta de prints (`QA_PRINTS`).
- `frontend/e2e-qa/documentos-011a-leitura-qa.spec.ts`: 9 testes, só leitura.
- `frontend/e2e-qa/documentos-011a-escrita-qa.spec.ts`: 17 testes, com escrita e em ordem. Na 2ª rodada, as sondagens viraram os testes "011a D-1", "011a D-2" e "011a D-3". Um deles para e religa o MinIO do worktree (`QA_CONTAINER_MINIO`, `QA_MINIO_URL`).
- Como rodar, em `frontend/`, num banco novo (`docker compose -p movia-motoristas down -v` e `up`), com o backend no perfil local na 8091, o `ng serve` na 4201 e `MOVIA_SEED_SENHA` no ambiente: `node node_modules/@playwright/test/cli.js test -c e2e-qa/playwright.qa.config.ts e2e-qa/documentos-011a-leitura-qa.spec.ts`, e depois o de escrita.
