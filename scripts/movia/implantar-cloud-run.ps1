# Sobe o Movia no Google Cloud Run (demanda 059): o backend e o frontend, cada um num serviço, com as imagens
# construídas no Cloud Build a partir dos Dockerfiles do repositório. O banco fica fora (Neon) e os arquivos
# no storage S3 de sempre. O passo a passo completo está em docs/implantacao.md.
#
# Antes, uma vez:
#   1. instale o Google Cloud CLI (https://cloud.google.com/sdk/docs/install), rode `gcloud auth login` e
#      `gcloud config set project <id do projeto>`;
#   2. copie infra\cloud-run\backend.env.exemplo.yaml para infra\cloud-run\backend.env.yaml (fica fora do git)
#      e preencha.
#
# Uso, de qualquer pasta do repositório (PowerShell):
#   scripts\movia\implantar-cloud-run.ps1                  # backend e frontend
#   scripts\movia\implantar-cloud-run.ps1 -So backend      # só um dos dois
param(
    [ValidateSet('tudo', 'backend', 'frontend')]
    [string]$So = 'tudo',
    # us-east1 tem a cota grátis do Cloud Run e fica perto do Neon em us-east-1 (Virgínia).
    [string]$Regiao = 'us-east1'
)

$ErrorActionPreference = 'Stop'

$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $raiz

function Invoke-Gcloud {
    # O gcloud escreve o andamento no stderr, que não é erro; só o código de saída diz se deu certo.
    $ErrorActionPreference = 'Continue'
    & gcloud @args
    if ($LASTEXITCODE -ne 0) { throw "Falhou: gcloud $($args -join ' ')" }
}

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    Write-Error 'O comando gcloud não foi encontrado. Instale o Google Cloud CLI: https://cloud.google.com/sdk/docs/install'
}
$projeto = Invoke-Gcloud config get-value project | Select-Object -Last 1
if (-not $projeto) {
    Write-Error 'Nenhum projeto escolhido. Rode: gcloud config set project <id do projeto>'
}
$variaveis = 'infra\cloud-run\backend.env.yaml'
if ($So -ne 'frontend' -and -not (Test-Path $variaveis)) {
    Write-Error "Falta o $variaveis. Copie o backend.env.exemplo.yaml da mesma pasta e preencha."
}

# O endereço de cada serviço é fixo: https://<serviço>-<número do projeto>.<região>.run.app. Assim o backend já
# sobe sabendo o endereço do frontend, e o frontend o do backend, sem esperar um pelo outro.
$numero = Invoke-Gcloud projects describe $projeto --format 'value(projectNumber)' | Select-Object -Last 1
$enderecoBackend = "https://movia-backend-$numero.$Regiao.run.app"
$enderecoFrontend = "https://movia-frontend-$numero.$Regiao.run.app"
$repositorio = "$Regiao-docker.pkg.dev/$projeto/movia"

Write-Host "Projeto $projeto, região $Regiao."
Invoke-Gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Repositório das imagens, com limpeza das antigas: a cota grátis do Artifact Registry é de 0,5 GB.
$existe = Invoke-Gcloud artifacts repositories list --location $Regiao --filter 'name~/movia$' --format 'value(name)'
if (-not $existe) {
    Invoke-Gcloud artifacts repositories create movia --repository-format docker --location $Regiao `
        --description 'Imagens do Movia'
}
Invoke-Gcloud artifacts repositories set-cleanup-policies movia --location $Regiao `
    --policy infra\cloud-run\limpeza-das-imagens.json --no-dry-run --quiet

function Build-Imagem([string]$pasta, [string]$dockerfile) {
    $imagem = "$repositorio/$pasta`:$(Get-Date -Format yyyyMMdd-HHmmss)"
    # O andamento do build vai para a tela, não para o retorno da função.
    Invoke-Gcloud builds submit $pasta --config infra\cloud-run\imagem.cloudbuild.yaml `
        --substitutions "_IMAGEM=$imagem,_DOCKERFILE=$dockerfile" --quiet | Out-Host
    return $imagem
}

if ($So -ne 'frontend') {
    $imagem = Build-Imagem 'backend' 'Dockerfile'
    # As variáveis do arquivo, mais as que não mudam de uma implantação para outra.
    $todas = Join-Path $env:TEMP 'movia-backend.env.yaml'
    $fixas = @"

TZ: "America/Sao_Paulo"
JAVA_TOOL_OPTIONS: "-XX:MaxRAMPercentage=75"
MOVIA_FRONT_ORIGEM: "$enderecoFrontend"
MOVIA_FRONT_ENDERECO: "$enderecoFrontend"
MOVIA_SESSAO_COOKIE_SEGURO: "true"
MOVIA_RESUMO_VERIFICACAO: "-"
MOVIA_DB_CONEXOES_OCIOSAS: "0"
MOVIA_DB_OCIOSA_MS: "60000"
"@
    [IO.File]::WriteAllText($todas, (Get-Content $variaveis -Raw -Encoding UTF8) + $fixas, (New-Object Text.UTF8Encoding $false))
    try {
        # Uma instância só (a conferência de prazos não roda em dobro) e nenhuma parada esperando: dorme sem uso.
        # O cpu-boost dá CPU extra na subida do Spring.
        Invoke-Gcloud run deploy movia-backend --image $imagem --region $Regiao --env-vars-file $todas `
            --memory 1Gi --cpu 1 --cpu-boost --min-instances 0 --max-instances 1 --timeout 300 `
            --allow-unauthenticated --quiet
    } finally {
        Remove-Item $todas -ErrorAction SilentlyContinue
    }
}

if ($So -ne 'backend') {
    $imagem = Build-Imagem 'frontend' 'Dockerfile.producao'
    Invoke-Gcloud run deploy movia-frontend --image $imagem --region $Regiao `
        --set-env-vars "MOVIA_BACKEND_ENDERECO=$enderecoBackend" `
        --memory 512Mi --cpu 1 --min-instances 0 --max-instances 2 --timeout 300 `
        --allow-unauthenticated --quiet
}

Write-Host ''
Write-Host "Frontend: $enderecoFrontend"
Write-Host "Backend:  $enderecoBackend (saúde em /actuator/health)"
