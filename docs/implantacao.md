# Implantação do Movia (demonstração)

Como subir o Movia numa hospedagem com contêineres (demanda 048, ADR-039). Tudo é configurado por variável de ambiente, com as mesmas chaves em qualquer hospedagem. O `render.yaml` só adianta a criação no Render.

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
| `SPRING_PROFILES_ACTIVE` | `local` na demonstração: cria as empresas do seed, com a massa fictícia na `HML · Homologação` e a `IML · Irmãos Lessa` vazia (ADR-038) |
| `MOVIA_SEED_SENHA` | senha de todos os usuários fictícios |
| `MOVIA_DB_URL` | `jdbc:postgresql://<host>:<porta>/<banco>`; ou, no lugar dela, `MOVIA_DB_HOST`, `MOVIA_DB_PORTA` e `MOVIA_DB_NOME` |
| `MOVIA_DB_OWNER_PASSWORD` e `MOVIA_DB_APP_PASSWORD` | senhas dos papéis; as mesmas usadas no `papeis.sql` |
| `MOVIA_LOGIN_SEGREDO` e `MOVIA_RESUMO_SEGREDO` | segredos aleatórios de pelo menos 32 caracteres (`openssl rand -base64 48`) |
| `MOVIA_FRONT_ORIGEM` e `MOVIA_FRONT_ENDERECO` | endereço público do frontend, sem barra no fim |
| `MOVIA_SESSAO_COOKIE_SEGURO` | `true` (HTTPS) |
| `MOVIA_ARQUIVOS_ENDERECO`, `MOVIA_ARQUIVOS_BUCKET`, `MOVIA_ARQUIVOS_REGIAO`, `MOVIA_ARQUIVOS_USUARIO`, `MOVIA_ARQUIVOS_SENHA` | storage S3: endereço da API, bucket, região (`auto` no R2) e a chave de acesso |
| `MOVIA_RESUMO_VERIFICACAO` | `-` desliga o resumo diário enquanto não houver servidor de e-mail; com e-mail, tire a variável e preencha os `MOVIA_SMTP_*` (veja o `.env.example`) |
| `TZ` | `America/Sao_Paulo` |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=75`, para a JVM usar a memória pequena dos planos gratuitos |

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
4. **Backend de novo:** *Manual Deploy → Deploy latest commit*. As migrações e o seed rodam na subida; a saúde responde em `/actuator/health`.
5. Abra o endereço do frontend e entre com um usuário do seed (lista no `README.md`) e a `MOVIA_SEED_SENHA`.

Limites do plano gratuito: o banco expira em 30 dias, e cada serviço dorme depois de 15 minutos sem uso (a primeira visita depois disso leva perto de um minuto).

## Outra hospedagem (Railway e afins)

O que muda são só os endereços nas variáveis:

1. Crie um Postgres com PostGIS (no Railway, o modelo de PostGIS ou a imagem `postgis/postgis`) e rode o `papeis.sql` como acima.
2. Crie o backend com a pasta `backend` e o frontend com a pasta `frontend` e o `Dockerfile.producao` (no Railway, a variável `RAILWAY_DOCKERFILE_PATH=Dockerfile.producao`).
3. Copie as variáveis das tabelas acima. No Railway, o `MOVIA_DB_URL` pode ser montado com as referências do banco: `jdbc:postgresql://${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}`.
4. O storage pode continuar o mesmo, ou virar um MinIO com volume na própria hospedagem.

Na demonstração, com o seed, basta subir do zero. Levar dados de verdade de uma para a outra fica para quando houver dados de verdade: os arquivos passam com `mc mirror` ou `rclone sync` entre os buckets, mas o banco não sai com um `pg_dump` comum, porque as tabelas têm `FORCE ROW LEVEL SECURITY` e o dump completo exige um usuário com `BYPASSRLS` ou superusuário, que o Render não entrega.
