# Sobe o ambiente local do Movia (banco, MinIO, Mailpit, backend e frontend) com o Docker Compose.
#
# Faz o que o README pede, sem esquecer nenhum passo:
#   1. cria o .env a partir do .env.example, se ainda não existir;
#   2. abre o Docker Desktop, se ele estiver fechado, e espera o Docker responder;
#   3. roda `docker compose up --build` na raiz do repositório.
#
# Uso, de qualquer pasta do repositório (PowerShell):
#   scripts\movia\iniciar.ps1                # tudo, com build
#   scripts\movia\iniciar.ps1 -SoInfra       # só postgres, minio e mailpit, em segundo plano
#   scripts\movia\iniciar.ps1 -SemBuild      # tudo, reaproveitando as imagens já construídas
#   scripts\movia\iniciar.ps1 -Detach        # tudo, em segundo plano (pare com `docker compose down`)
param(
    [switch]$SoInfra,
    [switch]$SemBuild,
    [switch]$Detach,
    [int]$EsperaSegundos = 300
)

$ErrorActionPreference = 'Stop'

$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $raiz

if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    Write-Host 'Criei o .env a partir do .env.example (troque as senhas se quiser).'
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Error 'O comando docker não foi encontrado. Instale o Docker Desktop: https://www.docker.com/products/docker-desktop/'
}

function Test-Docker {
    # Com tempo-limite: enquanto o Docker Desktop abre, o `docker info` às vezes fica pendurado.
    $p = Start-Process docker -ArgumentList 'info' -NoNewWindow -PassThru `
        -RedirectStandardOutput (Join-Path $env:TEMP 'movia-docker-info.out') `
        -RedirectStandardError (Join-Path $env:TEMP 'movia-docker-info.err')
    $null = $p.Handle  # sem isto, o PowerShell 5.1 perde o ExitCode
    if (-not $p.WaitForExit(10000)) {
        $p.Kill()
        return $false
    }
    return $p.ExitCode -eq 0
}

if (-not (Test-Docker)) {
    $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path $desktop)) {
        Write-Error "O Docker não está rodando e não achei o Docker Desktop em $desktop. Abra o Docker e rode de novo."
    }
    # Sockets que sobram de uma sessão anterior fazem o Docker Desktop fechar com "listening on unix://...
    # The file cannot be accessed by the system". O Windows não deixa apagá-los, mas deixa renomear a pasta;
    # o Docker cria outra ao abrir. As pastas *.velho-* podem ser apagadas depois de reiniciar o Windows.
    if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        $carimbo = Get-Date -Format yyyyMMddHHmmss
        foreach ($pasta in @('Docker\run', 'docker-secrets-engine')) {
            $caminho = Join-Path $env:LOCALAPPDATA $pasta
            if (Get-ChildItem $caminho -Filter '*' -Force -ErrorAction SilentlyContinue | Where-Object { -not $_.PSIsContainer }) {
                Rename-Item $caminho "$(Split-Path $caminho -Leaf).velho-$carimbo"
                Write-Host "Tirei do caminho os sockets que sobraram em $caminho."
            }
        }
    }
    Write-Host 'Abrindo o Docker Desktop...'
    Start-Process $desktop
    $inicio = Get-Date
    while (-not (Test-Docker)) {
        if (((Get-Date) - $inicio).TotalSeconds -gt $EsperaSegundos) {
            Write-Error "O Docker não respondeu em $EsperaSegundos segundos. Veja se o Docker Desktop terminou de abrir e rode de novo."
        }
        Write-Host '  esperando o Docker responder...'
        Start-Sleep -Seconds 3
    }
    Write-Host 'Docker no ar.'
}

if ($SoInfra) {
    docker compose up -d postgres minio mailpit
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host ''
    Write-Host 'Infraestrutura no ar: banco em localhost:5432, MinIO em http://localhost:9001, Mailpit em http://localhost:8025.'
    Write-Host 'Agora rode o backend e o frontend na máquina (veja o README).'
    exit 0
}

$argumentos = @('compose', 'up')
if (-not $SemBuild) { $argumentos += '--build' }
if ($Detach) { $argumentos += '-d' }

Write-Host 'Subindo o Movia. Quando o frontend estiver no ar, abra http://localhost:4200 (Ctrl+C para parar).'
docker @argumentos
exit $LASTEXITCODE
