# Implantação do Movia

Como subir o Movia numa hospedagem com contêineres (demandas 048 e 049, ADR-039). Sem nenhum dado fictício do seed: o banco começa vazio, o primeiro acesso sai de um script, e o resto entra pela tela. Tudo é configurado por variável de ambiente, com as mesmas chaves em qualquer hospedagem. O `render.yaml` só adianta a criação no Render.

Desde a 059 (ADR-041), o banco fica no **Neon**, o backend continua no Render e o frontend está na **Vercel** (059b): veja [Render com o banco no Neon](#render-com-o-banco-no-neon) e [Frontend na Vercel](#frontend-na-vercel). O caminho pelo Google Cloud Run também está pronto, mas parado, porque o Google pediu um pré-pagamento: veja [Google Cloud Run e Neon](#google-cloud-run-e-neon). Para levar os dados de um banco para outro, veja [Levar os dados de um banco para outro](#levar-os-dados-de-um-banco-para-outro).

Sem `psql` na máquina, o `scripts\movia\rodar-sql.ps1` roda os scripts SQL com o `psql` de uma imagem do Postgres (precisa do Docker). Ele pede as senhas sem eco:

```powershell
scripts\movia\rodar-sql.ps1 -Conexao "host=<host> dbname=movia user=<usuário> sslmode=require" -Arquivo infra\postgres\papeis.sql -Senhas owner_pw,app_pw
```

## O que sobe

| Peça | De onde vem | Observação |
|---|---|---|
| Banco | Postgres gerenciado, com PostGIS | Os papéis são criados uma vez com `infra/postgres/papeis.sql` |
| Backend | `backend/Dockerfile` | Porta em `PORT` (a hospedagem define) ou `MOVIA_BACKEND_PORT` |
| Frontend | `frontend/Dockerfile.producao` | nginx com o build de produção; encaminha `/api` para o backend |
| Arquivos | Storage compatível com S3, de fora | Cloudflare R2, Backblaze B2, MinIO próprio… |

O navegador só fala com o frontend: o nginx dele leva o `/api` até o backend, e os cookies da sessão ficam no domínio do frontend.

## Variáveis

### Backend

| Variável | Valor |
|---|---|
| `MOVIA_DB_URL` | `jdbc:postgresql://<host>:<porta>/<banco>`; ou, no lugar dela, `MOVIA_DB_HOST`, `MOVIA_DB_PORTA` e `MOVIA_DB_NOME` |
| `MOVIA_DB_OWNER_PASSWORD` e `MOVIA_DB_APP_PASSWORD` | senhas dos papéis; as mesmas usadas no `papeis.sql` |
| `MOVIA_LOGIN_SEGREDO` e `MOVIA_RESUMO_SEGREDO` | segredos aleatórios de pelo menos 32 caracteres (`openssl rand -base64 48`) |
| `MOVIA_FRONT_ORIGEM` e `MOVIA_FRONT_ENDERECO` | endereço público do frontend, sem barra no fim |
| `MOVIA_SESSAO_COOKIE_SEGURO` | `true` (HTTPS) |
| `MOVIA_ARQUIVOS_ENDERECO`, `MOVIA_ARQUIVOS_BUCKET`, `MOVIA_ARQUIVOS_REGIAO`, `MOVIA_ARQUIVOS_USUARIO`, `MOVIA_ARQUIVOS_SENHA` | storage S3: endereço da API, bucket, região (`auto` no R2) e a chave de acesso |
| `MOVIA_RESUMO_VERIFICACAO` | `-` desliga o resumo diário enquanto não houver servidor de e-mail; com e-mail, tire a variável e preencha os `MOVIA_SMTP_*` (veja o `.env.example`) |
| `TZ` | `America/Sao_Paulo` |
| `SPRING_PROFILES_ACTIVE` | nenhum: o perfil `local` é só da máquina e cria a massa fictícia do seed |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=75`, para a JVM usar a memória pequena dos planos gratuitos |
| `MOVIA_DB_CONEXOES_OCIOSAS` e `MOVIA_DB_OCIOSA_MS` | com um banco que dorme sem uso (Neon), `0` e `60000`: o pool fecha as conexões paradas depois de 1 minuto e deixa o banco dormir. Sem elas, vale o padrão do Hikari (10 conexões, 10 minutos) |

### Frontend

| Variável | Valor |
|---|---|
| `MOVIA_BACKEND_ENDERECO` | endereço do backend, sem barra no fim (ex.: `https://movia-backend.onrender.com`) |

## Render

1. **Storage:** crie o bucket privado no provedor S3 e uma chave de acesso só para ele. O backend cria o bucket se ele não existir, mas a chave precisa ter permissão para isso.
2. **Blueprint:** no painel, *New → Blueprint*, escolha o repositório e a branch `main`. O Render lê o `render.yaml` e pede os valores marcados como `sync: false`. Os endereços seguem o nome do serviço: `https://movia-backend.onrender.com` e `https://movia-frontend.onrender.com` (se o nome estiver ocupado, o Render acrescenta um sufixo; confira na página do serviço e corrija a variável).
3. **Papéis do banco:** a primeira subida do backend falha, porque os papéis ainda não existem. Copie o *PSQL Command* da página do banco e as duas senhas geradas (`MOVIA_DB_OWNER_PASSWORD` e `MOVIA_DB_APP_PASSWORD`, na aba *Environment* do backend) e rode na raiz do repositório:

   ```bash
   psql "<conexão externa do banco>" -v owner_pw="<senha do owner>" -v app_pw="<senha do app>" -f infra/postgres/papeis.sql
   ```

   O script termina com "Banco pronto para o Movia". Se ele avisar que o usuário não pode criar papéis, o usuário padrão do banco não tem `CREATEROLE`: confira com `\du` e fale com o suporte do Render.
4. **Backend de novo:** *Manual Deploy → Deploy latest commit*. As migrações rodam na subida e criam as tabelas, vazias; a saúde responde em `/actuator/health`.
5. **Primeiro acesso:** com o papel dono, rode o `primeiro-acesso.sql`. Ele cria o primeiro admin do sistema, com uma senha provisória, e a primeira empresa (`HML · Homologação`, ou outra com `-v empresa_sigla=… -v empresa_nome=…`). Rodado de novo, não muda nada.

   ```bash
   psql "host=<host externo do banco> port=5432 dbname=movia user=movia_owner sslmode=require" -v nome="<nome>" -v email="<e-mail>" -v senha="<senha provisória>" -f infra/postgres/primeiro-acesso.sql
   ```

6. Abra o endereço do frontend, entre com o e-mail e a senha provisória e crie a sua senha. Os outros usuários entram pelo cadastro de usuários, e outras empresas pela Plataforma do admin do sistema (ADR-037).

Limites do plano gratuito: o banco expira em 30 dias, e cada serviço dorme depois de 15 minutos sem uso (a primeira visita depois disso espera o backend subir, uns 4 minutos; o nginx do frontend aguarda até 300 s, e a tela avisa que o Movia está iniciando). Enquanto ele acorda, o Render às vezes responde na hora com a própria página "acordando" (502 ou 503 em HTML); o frontend repete a requisição a cada 5 s, por até 5 minutos.

## Outra hospedagem (Railway e afins)

O que muda são só os endereços nas variáveis:

1. Crie um Postgres com PostGIS (no Railway, o modelo de PostGIS ou a imagem `postgis/postgis`) e rode o `papeis.sql` e o `primeiro-acesso.sql` como acima.
2. Crie o backend com a pasta `backend` e o frontend com a pasta `frontend` e o `Dockerfile.producao` (no Railway, a variável `RAILWAY_DOCKERFILE_PATH=Dockerfile.producao`).
3. Copie as variáveis das tabelas acima. No Railway, o `MOVIA_DB_URL` pode ser montado com as referências do banco: `jdbc:postgresql://${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}`.
4. O storage pode continuar o mesmo, ou virar um MinIO com volume na própria hospedagem.

Para levar os dados, veja [Levar os dados de um banco para outro](#levar-os-dados-de-um-banco-para-outro).

## Render com o banco no Neon

A hospedagem atual (demanda 059). O banco do Neon não expira e não pede cartão; o backend e o frontend continuam no Render, como no passo a passo acima.

1. **Banco no Neon:** crie a conta e um projeto na região *AWS US East 1 (N. Virginia)*, perto do Render (`virginia`), com Postgres 17. Em *Databases*, crie o banco `movia`. O *Connect* do painel mostra o host (`ep-….us-east-1.aws.neon.tech`) e o administrador (`neondb_owner`), que pode criar papéis.
2. **Papéis:** rode o `papeis.sql` no Neon com o `neondb_owner` e as mesmas senhas do backend do Render (`MOVIA_DB_OWNER_PASSWORD` e `MOVIA_DB_APP_PASSWORD`, na aba *Environment*). Assim, nenhuma senha muda no Render.
3. **Backend do Render:** na aba *Environment*, acrescente estas três variáveis:
   - `MOVIA_DB_URL=jdbc:postgresql://<host do Neon>/movia?sslmode=require`. Ela vence as `MOVIA_DB_HOST`, `MOVIA_DB_PORTA` e `MOVIA_DB_NOME` do banco do Render.
   - `MOVIA_DB_CONEXOES_OCIOSAS=0`
   - `MOVIA_DB_OCIOSA_MS=60000`

   Ao salvar, o Render sobe o backend de novo, e as migrações criam as tabelas vazias no Neon.
4. **Dados:** suspenda o backend (*Suspend*), copie os dados do banco do Render para o Neon (veja [Levar os dados de um banco para outro](#levar-os-dados-de-um-banco-para-outro)) e retome o backend (*Resume*).

Limites do Neon gratuito: 0,5 GB de dados e 100 CU-horas de processamento por mês. Ele dorme depois de 5 minutos sem uso e acorda em cerca de 1 segundo. Se a cota do mês acabar, o banco para até o mês seguinte. Por isso o backend não segura conexões paradas.

## Frontend na Vercel

Desde a 059b, o frontend está na Vercel. Ele nunca dorme, e as 750 horas mensais gratuitas do Render ficam só para o backend. O `frontend/vercel.json` faz o build de produção do Angular e manda o `/api` para o backend do Render pela própria Vercel. Assim, o navegador continua falando com um endereço só, e os cookies da sessão e do CSRF ficam no domínio do site, como com o nginx (RN-2 da 048). O `Dockerfile.producao` continua valendo para o compose e para outras hospedagens.

1. **Projeto:** na Vercel, *Add New → Project*, importe o repositório e escolha a pasta raiz `frontend`, com Node 24 (o `.nvmrc`). O build e a pasta de saída vêm do `vercel.json`. A cada push na `main`, a Vercel publica de novo.
2. **Endereço do backend:** fica no `vercel.json`, porque as regras de encaminhamento da Vercel não leem variáveis de ambiente. Se o backend mudar de endereço, troque lá.
3. **Backend:** acrescente o endereço da Vercel ao `MOVIA_FRONT_ORIGEM`, com vírgula entre um endereço e outro (por exemplo, `https://movia-xxx.vercel.app,https://movia-frontend.onrender.com`), e troque o `MOVIA_FRONT_ENDERECO` por ele. As requisições que passam pela Vercel chegam ao backend com a origem do site, e o CORS só aceita as origens da lista.

Limites e cuidados:
- **30 segundos por requisição:** a Vercel espera no máximo 30 segundos pelo backend. Enquanto o backend acorda, a tela repete sozinha as leituras (`GET`) e mostra "O Movia está iniciando". Uma gravação que esgota esse tempo não é repetida, porque ela pode ter chegado ao backend.
- **Uso comercial:** o plano gratuito da Vercel (Hobby) é para uso pessoal e não comercial. Serve para a demonstração; com cliente pagando, troque de plano ou de hospedagem.

## Google Cloud Run e Neon

Pronto, mas parado: ao ligar o faturamento, o Google pediu um pré-pagamento de R$ 200, devolvido só no fechamento da conta, e a Isabela não quis (28/10/2026). Fica aqui para quando valer a pena. O banco fica no Neon, e o backend e o frontend no Cloud Run, cada um num serviço; tudo nas cotas gratuitas. O Cloud Run dá 1 vCPU inteira na subida, então o backend acorda em segundos, e não em minutos como no Render. O banco do Neon não expira.

1. **Banco no Neon:** crie a conta e um projeto na região *AWS US East 1 (N. Virginia)*, com Postgres 17. Em *Databases*, crie o banco `movia`. O *Connect* do painel mostra o host (`ep-….us-east-1.aws.neon.tech`) e o administrador (`neondb_owner`), que pode criar papéis. Rode o `papeis.sql` com ele, como no passo 3 do Render, com duas senhas novas, longas e aleatórias: o Neon recusa senha fraca em papel criado por SQL.
2. **Projeto no Google Cloud:** crie o projeto e ligue uma conta de faturamento. O Google pede um cartão mesmo dentro da cota grátis e, no Brasil, pode pedir um pré-pagamento de R$ 200. Crie também um alerta de orçamento baixo, em *Faturamento → Orçamentos e alertas*. Instale o [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) e rode `gcloud auth login` e `gcloud config set project <id do projeto>`.
3. **Variáveis:** copie `infra/cloud-run/backend.env.exemplo.yaml` para `infra/cloud-run/backend.env.yaml`, na mesma pasta. O arquivo fica fora do git. Preencha o banco (`MOVIA_DB_URL` com `?sslmode=require` no fim e as duas senhas do passo 1), os dois segredos e o storage. Vindo de outra hospedagem, copie os segredos e o storage de lá.
4. **Subir:** rode `scripts\movia\implantar-cloud-run.ps1`. O script:
   - liga as APIs;
   - constrói as duas imagens no Cloud Build;
   - guarda no Artifact Registry só as duas últimas de cada;
   - sobe os serviços `movia-backend` e `movia-frontend` em `us-east1`.

   Os endereços são fixos (`https://<serviço>-<número do projeto>.us-east1.run.app`), então cada serviço já sobe sabendo o endereço do outro. Na primeira subida, as migrações criam as tabelas vazias no Neon.
5. **Dados:** num banco novo, rode o `primeiro-acesso.sql` (passo 5 do Render). Vindo de outro banco, siga [Levar os dados de um banco para outro](#levar-os-dados-de-um-banco-para-outro).
6. **Novas versões:** rode o script de novo. Para subir só uma parte, use `-So backend` ou `-So frontend`.

Limites dos planos gratuitos:
- **Neon:** 0,5 GB de dados e 100 CU-horas de processamento por mês. Ele dorme depois de 5 minutos sem uso e acorda em cerca de 1 segundo. Se a cota do mês acabar, o banco para até o mês seguinte. Por isso o backend não segura conexões paradas (`MOVIA_DB_CONEXOES_OCIOSAS=0`; o script já põe).
- **Cloud Run:** o backend dorme sem uso, e a primeira visita espera a subida. A conferência de prazos das 04:30 só roda se ele estiver acordado, como no Render. Fica uma instância só, para a conferência não rodar em dobro.
- **Artifact Registry:** 0,5 GB grátis. O script apaga as imagens antigas.

## Levar os dados de um banco para outro

O banco não sai com um `pg_dump` comum: as tabelas têm `FORCE ROW LEVEL SECURITY`, e um dump completo exige um usuário com `BYPASSRLS` ou superusuário, que as hospedagens não entregam. O `scripts/copiar_banco.py` copia sem desligar nem contornar o isolamento:
- **Empresa por empresa:** conecta com o `movia_owner` nos dois bancos e lê e grava cada empresa com o contexto dela (`app.empresa_id`), como a aplicação faz.
- **Um retrato só da origem:** a origem é lida numa transação só de leitura.
- **Conferência antes do commit:** o destino é gravado numa transação só e conferido tabela por tabela e empresa por empresa antes do commit. Se algo não bater, nada é gravado.
- **Arquivos:** o script não copia os arquivos. Com o mesmo bucket, não há nada a fazer; para trocar de bucket, use `rclone sync` ou `mc mirror`.

1. **Pare quem grava na origem:** no Render, use *Suspend* no backend.
2. **Prepare o destino:** ele precisa estar com as mesmas migrações e sem dados próprios. Suba nele o mesmo backend uma vez, que cria as tabelas vazias. O script recusa migrações diferentes e qualquer linha que só exista no destino.
3. **Instale o driver, uma vez:** `py -3.13 -m pip install "psycopg[binary]"`.
4. **Compare antes:** com `--conferir`, o script só compara, sem gravar nada. A senha de cada banco é pedida sem eco.

   ```bash
   py -3.13 scripts/copiar_banco.py "host=<host da origem> dbname=movia user=movia_owner sslmode=require" "host=<host do destino> dbname=movia user=movia_owner sslmode=require" --conferir
   ```

5. **Copie:** rode o mesmo comando sem `--conferir`. Ao final, ele mostra a tabela com as linhas da origem, do destino e as copiadas. Rodado de novo, não copia nada e só confere.
6. **Confira o destino:** abra o sistema no endereço novo e entre com a sua senha de sempre. As senhas vão junto, no mesmo hash.

Os gatilhos das tabelas do destino ficam desligados só durante a carga e voltam antes do commit. Os dados já vêm prontos da origem, e o gatilho de empresa nova criaria de novo os cargos e os perfis padrão que a origem já tem.
