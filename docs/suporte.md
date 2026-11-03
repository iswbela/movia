# Suporte da plataforma — bloqueio de login e conferência de prazos

Procedimentos da equipe Movia para atender quem não consegue entrar por causa do bloqueio por senhas erradas (demandas 021 e 021-b, ADR-022 e ADR-023). Não há tela nem rota da API para isso: tudo é feito no banco, com o papel dono (`movia_owner`).

**Como o bloqueio funciona:** 5 senhas erradas seguidas com o mesmo e-mail bloqueiam a entrada com esse e-mail por 15 minutos. Uma falha mais de 24 horas depois da anterior recomeça a contagem. O bloqueio é do e-mail, e não da pessoa: vale também para e-mail sem conta, e não derruba as sessões já abertas. A tela de login mostra "Muitas tentativas de entrada." e "Tente novamente às HH:MM (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.".

## Encerrar o bloqueio de um e-mail

### Quando usar

- Não há quem gere uma senha provisória pela tela de usuários (009). Exemplo: o próprio diretor é o único admin da empresa e está bloqueado.
- A pessoa sabe a senha e não pode esperar o bloqueio vencer. Exemplo: a própria equipe Movia (admin do sistema).

Se a pessoa **esqueceu a senha**, o caminho é outro: o responsável da empresa gera uma senha provisória (009), o que já encerra o bloqueio. Se ela é o próprio admin da empresa, quem gera é a equipe Movia, como admin do sistema (009, RN-8).

### 1. Confirmar a identidade de quem pede

Nunca encerre o bloqueio só porque alguém pediu. Confirme a identidade por um canal que a equipe Movia **já conhecia antes do pedido**, e nunca só pelo canal por onde o pedido chegou. Exemplo: o pedido chegou por WhatsApp; ligue de volta para o telefone que está no contrato da empresa e confirme com a pessoa. [HIPÓTESE: o canal de confirmação é decisão da equipe Movia.]

### 2. Preparar o terminal

Os comandos usam o `psql` 16 ou mais novo, conectado ao banco com o papel dono. No ambiente local, o `psql` do contêiner do banco já serve (`docker compose exec`, a partir da raiz do repositório).

O segredo do login (`MOVIA_LOGIN_SEGREDO`, ADR-023) é necessário para achar o e-mail na tabela, porque ela só guarda um resumo calculado com ele. **Não grave o segredo em nenhum arquivo do repositório** nem em script. Leia-o do teclado, sem eco, colando o valor do cofre de senhas da equipe (no ambiente local, o valor que está no seu `.env`):

```bash
read -rs MOVIA_LOGIN_SEGREDO && export MOVIA_LOGIN_SEGREDO
export MOVIA_EMAIL='julio.ramos@exemplo.com.br'   # o e-mail da pessoa, sem espaços
```

O segredo fica só na memória deste terminal. Ao terminar, rode `unset MOVIA_LOGIN_SEGREDO` ou feche o terminal.

### 3. Ver se o e-mail está bloqueado e até quando

```bash
docker compose exec -T -e MOVIA_LOGIN_SEGREDO -e MOVIA_EMAIL postgres psql -U movia_owner -d movia -v ON_ERROR_STOP=1 <<'SQL'
\getenv segredo MOVIA_LOGIN_SEGREDO
\getenv email MOVIA_EMAIL
SELECT CASE WHEN fim IS NULL THEN 'sem bloqueio' ELSE 'bloqueado' END AS situacao,
       to_char(date_trunc('minute', fim - interval '1 microsecond') + interval '1 minute', 'HH24:MI') AS tente_novamente_as,
       to_char(fim, 'DD/MM/YYYY HH24:MI:SS') AS fim_exato
  FROM (SELECT movia.fim_do_bloqueio_de_login($1, $2, now()) AT TIME ZONE 'America/Sao_Paulo' AS fim) b
\bind :email :segredo \g
SQL
```

- `situacao` diz se o e-mail está bloqueado agora.
- `tente_novamente_as` é a hora que a tela mostra (horário de Brasília, arredondada para o minuto seguinte); `fim_exato` é o fim do bloqueio com a data e os segundos.
- Maiúsculas, espaços nas pontas e formas Unicode equivalentes não importam: o e-mail é normalizado como no login.
- **Se a tela mostra o bloqueio e a consulta diz "sem bloqueio"**, confira o e-mail e o segredo: com um segredo errado, a consulta não acha nada. Sem o segredo (ou com menos de 32 caracteres), o banco responde "Segredo do login ausente ou com menos de 32 caracteres".

Outra pista, sem precisar do banco: o log da aplicação tem a linha `Login bloqueado por tentativas para ju***@exemplo.com.br` no momento do bloqueio. O e-mail aparece mascarado, e duas pessoas podem ter a mesma máscara, então use o log só como pista e confirme pela consulta.

### 4. Encerrar o bloqueio

```bash
docker compose exec -T -e MOVIA_LOGIN_SEGREDO -e MOVIA_EMAIL postgres psql -U movia_owner -d movia -v ON_ERROR_STOP=1 <<'SQL'
\getenv segredo MOVIA_LOGIN_SEGREDO
\getenv email MOVIA_EMAIL
SELECT CASE WHEN movia.encerrar_bloqueio_de_login($1, $2) THEN 'falhas e bloqueio encerrados'
            ELSE 'não havia falhas nem bloqueio para este e-mail' END AS resultado
\bind :email :segredo \g
SQL
```

É a mesma função que a aplicação usa quando o administrador define uma senha provisória (021-b, RN-11). Depois dela, o e-mail fica como se nunca tivesse errado: sem bloqueio e com a contagem em zero. Ela mexe só naquele e-mail e não mexe na senha, na conta, nos vínculos nem nas sessões abertas.

Repita a consulta do passo 3: ela deve dizer "sem bloqueio". A pessoa já pode entrar com a senha certa.

Fora do ambiente local, troque `docker compose exec -T … postgres psql -U movia_owner -d movia` pela conexão com o banco de produção, com o papel dono (`psql "host=… dbname=movia user=movia_owner" -v ON_ERROR_STOP=1 <<'SQL'`) e as variáveis exportadas no mesmo terminal. O SQL é o mesmo.

> Por que `\bind`: o segredo vai ao banco como parâmetro, e não no texto do comando, como a aplicação faz. Assim ele não aparece no texto das consultas que o Postgres pode gravar no log (ADR-023).

### 5. Registrar o atendimento

O procedimento pelo banco **não deixa histórico no Movia**. Registre no registro de atendimentos da equipe Movia [HIPÓTESE: o lugar desse registro é decisão da equipe Movia]:

- quem pediu (nome, empresa e e-mail bloqueado);
- como a identidade foi confirmada (canal e contato usados);
- quem executou, e a data e a hora;
- o resultado ("falhas e bloqueio encerrados" ou "não havia falhas nem bloqueio").

## Remover a verificação em duas etapas de uma conta (SCRUM-7)

### Quando usar

A pessoa perdeu ou trocou o celular e não tem mais o aplicativo autenticador com o código do Movia. Sem o código, ela não entra.

### Passos

1. Confirme a identidade como no passo 1 de "Encerrar o bloqueio de um e-mail". Nunca remova a verificação só porque alguém pediu: é ela que protege a conta de quem já sabe a senha.
2. Com o papel dono, remova o cadastro pelo e-mail:

```bash
export MOVIA_EMAIL='julio.ramos@exemplo.com.br'   # o e-mail da pessoa, sem espaços
docker compose exec -T -e MOVIA_EMAIL postgres psql -U movia_owner -d movia -v ON_ERROR_STOP=1 <<'SQL'
\getenv email MOVIA_EMAIL
DELETE FROM movia.dois_fatores d USING movia.usuario u
 WHERE d.usuario_id = u.id AND u.email = lower(btrim(:'email'))
RETURNING u.email AS verificacao_removida;
SQL
```

3. Sem linha no resultado, a conta não tinha a verificação (ou o e-mail está diferente).
4. No próximo login, a pessoa vê de novo "Proteja sua conta" e pode cadastrar o celular novo. Se ela também errou o código 5 vezes, encerre o bloqueio do e-mail (seção acima).
5. Registre o atendimento como no passo 5 de "Encerrar o bloqueio de um e-mail".

## Trocar o segredo do login

Troque o segredo quando houver suspeita de que ele vazou (por exemplo, junto com uma cópia do banco ou do arquivo de variáveis do servidor). [HIPÓTESE]

1. Gere um segredo novo, com pelo menos 32 caracteres: `openssl rand -base64 48`.
2. Guarde-o no cofre de senhas da equipe e troque a variável `MOVIA_LOGIN_SEGREDO` no servidor.
3. Reinicie o backend. Sem a variável, ou com menos de 32 caracteres, ele não sobe, e a mensagem cita `MOVIA_LOGIN_SEGREDO`.

**Efeito:** as contagens e os bloqueios em andamento são esquecidos, porque o resumo de cada e-mail muda (021-b, RN-8). As linhas antigas ficam órfãs e a limpeza de hora em hora as apaga em até 25 horas. A partir da troca, os passos 3 e 4 usam o segredo novo.

## Guia de casos

### Conta inativa

- **O que a pessoa vê:** "E-mail ou senha incorretos." mesmo digitando a senha certa e, na 5ª tentativa, "Muitas tentativas de entrada.".
- **Por que acontece:** para não revelar quais contas existem, o Movia responde a uma conta inativa como a uma senha errada (002, RN-7), e essa tentativa conta para o bloqueio.
- **O que fazer:** encerrar o bloqueio não resolve. O responsável da empresa precisa conferir, na tela de usuários, se o acesso da pessoa está ativo (008 e 010) e reativá-lo, se for o caso.

### Login compartilhado

- **O que a pessoa vê:** "Muitas tentativas de entrada." sem ter errado a senha, num e-mail usado por várias pessoas (por exemplo, `operacao@`).
- **Por que acontece:** o bloqueio é do e-mail. Quando uma das pessoas erra a senha 5 vezes, todas que usam aquele e-mail ficam bloqueadas.
- **O que fazer:** esperar o horário mostrado na tela. Recomendar ao responsável da empresa um acesso por pessoa, porque o histórico registra quem fez cada coisa (003).

### Integração ou aparelho que repete a senha antiga

- **O que a pessoa vê:** é bloqueada de novo logo depois de cada vencimento, sem ter errado a senha.
- **Por que acontece:** um navegador, celular ou sistema com a senha antiga salva continua tentando entrar sozinho, e cada tentativa conta como falha.
- **O que fazer:** achar e atualizar a senha salva (navegador, celular, integração). Gerar senha provisória ou encerrar o bloqueio não adianta enquanto o aparelho continuar tentando.

### Esqueceu a senha

- **O que a pessoa vê:** "Muitas tentativas de entrada." depois de tentar várias senhas.
- **Por que acontece:** cada senha errada conta, e a 5ª seguida bloqueia o e-mail.
- **O que fazer:** o responsável da empresa gera uma senha provisória pela tela de usuários (009), o que já encerra o bloqueio (021-b, RN-13). Se a pessoa é o próprio admin da empresa, quem gera é a equipe Movia, como admin do sistema (009, RN-8).

### Como saber se um e-mail está bloqueado

- **O que a pessoa vê:** a tela de login diz "Tente novamente às HH:MM (horário de Brasília).".
- **Por que acontece:** o bloqueio vale até esse horário e não se prolonga com novas tentativas.
- **O que fazer:** seguir os passos 2 e 3 de "Encerrar o bloqueio de um e-mail" (consulta com o papel dono) ou procurar a linha `Login bloqueado por tentativas para …` no log da aplicação, como pista.

## Conferência de prazos (demanda 017b)

Todo dia às 04:30 (horário de Brasília), o Movia confere os prazos de cada empresa ativa e abre ou encerra as pendências de prazo dos documentos e das preventivas. Os alertas de Alertas, do sino e do Início **não dependem** da conferência: são calculados na hora. O que falta quando ela falha são os responsáveis dos itens novos e o encerramento dos itens já resolvidos (ADR-034).

### Onde olhar

- **Indicador de saúde:** `GET /actuator/health/prazos` responde `UP` com `empresasAtivasSemConferenciaConcluidaHoje` (só a quantidade, sem nome de empresa). `UNKNOWN` quer dizer que não deu para ler a situação; a aplicação continua de pé. Antes das 06:00 o número inclui as empresas ainda "aguardando", o que é normal.
- **Log de erro:**
  - cada falha de uma empresa: `Conferência de prazos falhou` com o id e o código da empresa (o detalhe técnico vem logo abaixo, só no log);
  - às 06:00, se houver empresa atrasada ou com falha: `Conferência de prazos atrasada ou com falha em N empresa(s) ativa(s): IML, ...`.
- **Registro de execução no banco**, por empresa (a tabela tem RLS forçado; o papel dono também precisa da empresa no contexto):

```bash
export MOVIA_CODIGO='IML'   # o código de 3 letras da empresa
docker compose exec -T -e MOVIA_CODIGO postgres psql -U movia_owner -d movia -v ON_ERROR_STOP=1 <<'SQL'
\getenv codigo MOVIA_CODIGO
BEGIN;
SELECT set_config('app.empresa_id', id::text, true) FROM movia.empresa WHERE codigo = :'codigo';
SELECT to_char(iniciada_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS inicio_em,
       inicio, coalesce(pedida_por_nome, '') AS pedida_por, resultado,
       abertas, encerradas, mantidas, coalesce(falha, '') AS falha
  FROM movia.conferencia_de_prazos
 ORDER BY iniciada_em DESC
 LIMIT 20;
COMMIT;
SQL
```

`inicio` é `agendada` (04:30), `repeticao` (de hora em hora) ou `pedida` ("Conferir agora", com o nome de quem pediu). `falha` é uma mensagem curta e técnica, sem dado pessoal; o detalhe está no log, no mesmo horário.

### Rodar de novo uma empresa

1. **Esperar a repetição:** de hora em hora, das 05:30 às 23:30, a conferência roda de novo sozinha nas empresas sem conferência concluída no dia. Se a causa já passou (banco fora, aplicação reiniciada), a próxima meia hora corrige.
2. **"Conferir agora":** o administrador ou o diretor da empresa vê, em Alertas, o aviso amarelo com "Conferir agora", que roda a conferência só daquela empresa. O admin do sistema (007) entra na empresa como administrador e pode usar o mesmo botão. Rodar de novo é seguro: a conferência não duplica nada (o banco aceita no máximo uma pendência de prazo aberta por documento e por item do plano).
3. **Se continuar falhando:** procure no log o `Conferência de prazos falhou` da empresa e o erro logo abaixo. Nada daquela empresa muda numa conferência que falhou (tudo ou nada), então não há o que desfazer no banco.

Os horários ficam em `movia.prazos.conferencia.*` (variáveis `MOVIA_PRAZOS_DIARIA`, `MOVIA_PRAZOS_REPETICAO`, `MOVIA_PRAZOS_ALARME`, cron do Spring em `America/Sao_Paulo`; `-` desliga) e o horário a partir do qual a de hoje conta como atrasada, em `MOVIA_PRAZOS_ATRASADA_APOS` (06:00).
