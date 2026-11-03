---
id: SCRUM-7
titulo: Pedir o código do aplicativo autenticador no login, e sugerir o cadastro a quem não tem
status: em_desenvolvimento
prioridade: MVP
depende_de: [002, 009, 021]
telas: [1a]
perfis: [todos]
criada_em: 2026-11-03
---

# SCRUM-7 — Verificação em duas etapas

<!-- ===== Seções do ANALISTA ===== -->

## Contexto e problema

Origem: https://isacisneirosdev.atlassian.net/browse/SCRUM-7 ("Add 2FA to the system").
Hoje o login só pede e-mail e senha (002). Quem descobre a senha de alguém entra na conta e vê os dados da empresa.

## Objetivo

Cada pessoa pode proteger a própria conta com um segundo fator, e o login pede esse fator a quem o cadastrou.

## Histórias

- Como pessoa sem a verificação, quero que o Movia me sugira ativá-la ao entrar, para proteger minha conta sem procurar onde fica.
- Como pessoa com a verificação, quero que o Movia peça o código do meu celular em todo login, para que só a senha não baste.

## Regras de negócio

- **RN-1** O segundo fator é o código de 6 dígitos de um aplicativo autenticador (TOTP: Google Authenticator, Microsoft Authenticator e similares), que muda a cada 30 s. _(decisão: o Movia não tem SMS, e o código por e-mail dependeria do servidor de e-mail estar no ar; ver ADR-042)_
- **RN-2** Sem a verificação cadastrada, depois da senha (ou da "Crie sua senha", 009) a tela "Proteja sua conta" sugere ativá-la, com "Ativar agora" e "Agora não". A sugestão aparece em todo login. Recarregar a página depois do login não mostra de novo.
- **RN-3** O cadastro mostra o QR code e a chave para digitar. A verificação só fica ativa depois do primeiro código certo, e a pessoa segue para a empresa.
- **RN-4** Com a verificação cadastrada, a senha certa leva à tela "Verificação em duas etapas". Até o código certo, a sessão só informa o código e sai: não escolhe empresa, não lê dados e não troca a senha provisória.
- **RN-5** Código errado conta como tentativa errada de login no e-mail (021): na 5ª falha seguida, a entrada fica bloqueada por 15 minutos e a sessão termina.
- **RN-6** Um código já aceito não vale de novo, nem em outra sessão. Aceita também o código do passo anterior e do seguinte (relógio do celular um pouco fora de hora).
- **RN-7** Senha provisória com a verificação: primeiro o código, depois a "Crie sua senha".
- **RN-8** Celular perdido: o suporte Movia remove a verificação pelo banco, depois de confirmar a identidade (docs/suporte.md). Não há rota da API para isso.

## Critérios de aceite

- **CA-1** Dado uma pessoa sem a verificação, Quando entra com a senha certa, Então vê "Proteja sua conta"; com "Agora não", segue para a empresa (ou para a seleção); no próximo login, vê a sugestão de novo.
- **CA-2** Dado a tela "Proteja sua conta", Quando escolhe "Ativar agora", lê o QR code e digita o código certo, Então a verificação fica ativa e ela segue para a empresa. Código errado mostra "Código incorreto." e não ativa.
- **CA-3** Dado uma pessoa com a verificação, Quando entra com a senha certa, Então vê "Verificação em duas etapas"; só com o código certo segue para a empresa. Antes disso, a API recusa as rotas da sessão e da gestão (403).
- **CA-4** Dado 5 códigos errados seguidos, Então a entrada fica bloqueada como na 021, a sessão termina e a senha certa também é recusada até o fim do bloqueio.
- **CA-5** Dado um código já aceito, Quando é usado de novo, Então é recusado.
- **CA-6** Dado a tela do código, Quando a página é recarregada, Então volta à tela do código.

## Dados de teste

Pessoas e empresas criadas nos testes (`VerificacaoEmDuasEtapasTest`), com nomes fictícios.

## Fora do escopo

- Tela no perfil para desativar ou trocar o aplicativo.
- Códigos de recuperação.
- Exigir a verificação por empresa ou por perfil.
- Lembrar o navegador por alguns dias sem pedir o código.

## Perguntas em aberto

- [x] (não bloqueante) Qual segundo fator? Resposta: aplicativo autenticador (RN-1), decidido pela recomendação, como autorizado pela Isabela.

<!-- ===== Seções do DEV ===== -->

## Plano técnico

- Migração V80: tabela global `movia.dois_fatores` (segredo e último passo aceito), fechada para a aplicação, com funções privilegiadas para ler o segredo, gravar o cadastro e gastar o passo do código numa operação só (RN-6).
- `VerificacaoEmDuasEtapas`: TOTP da RFC 6238 (HMAC-SHA1, 30 s, 6 dígitos), Base32, endereço `otpauth://` e QR code em SVG (`io.nayuki:qrcodegen`, MIT, sem dependências).
- `SessaoController`: a entrada abre a sessão restrita `ROLE_CODIGO_PENDENTE` para quem tem a verificação; `POST /api/sessao/codigo` confere o código e segue o fluxo da 002/009; `POST /api/sessao/dois-fatores/inicio` e `POST /api/sessao/dois-fatores` cadastram. O segredo pendente fica só na sessão HTTP. A resposta da entrada traz `sugerirDoisFatores` e `informarCodigo`.
- `RespostasDeSeguranca`: o 403 da sessão restrita marca `informarCodigo`, para a tela voltar ao código depois de recarregar.
- Frontend: telas "Verificação em duas etapas", "Proteja sua conta" e "Ative a verificação" no mesmo layout do login 1a.

## Notas do dev

Branch: `demanda/SCRUM-7-2fa`.
Para testar à mão: entrar, escolher "Ativar agora", ler o QR code com um aplicativo autenticador e digitar o código. Sair e entrar de novo: a tela pede o código.

<!-- ===== Seções do QA ===== -->

## Resultado do QA

Sem QA, por decisão da Isabela.
