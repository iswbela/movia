# Roda um script SQL do repositório (papeis.sql, primeiro-acesso.sql…) num banco de fora com o psql de uma imagem
# do Postgres, sem instalar o psql na máquina (059). Precisa do Docker. As senhas são pedidas sem eco e chegam ao
# psql por variável de ambiente, nunca pela linha de comando.
#
# Uso (PowerShell, de qualquer pasta do repositório):
#   scripts\movia\rodar-sql.ps1 -Conexao "host=<host> dbname=movia user=<usuário> sslmode=require" `
#       -Arquivo infra\postgres\papeis.sql -Senhas owner_pw,app_pw
#   scripts\movia\rodar-sql.ps1 -Conexao "..." -Arquivo infra\postgres\primeiro-acesso.sql `
#       -Valores 'nome=Fulana','email=fulana@exemplo.com.br' -Senhas senha
# A senha da própria conexão é pedida primeiro; depois, uma para cada nome em -Senhas.
param(
    [Parameter(Mandatory = $true)][string]$Conexao,
    [Parameter(Mandatory = $true)][string]$Arquivo,
    # Variáveis do script com segredo: o valor é pedido sem eco.
    [string[]]$Senhas = @(),
    # Variáveis do script sem segredo, no formato nome=valor.
    [string[]]$Valores = @()
)

$ErrorActionPreference = 'Stop'

$raiz = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$caminho = Resolve-Path (Join-Path $raiz $Arquivo)

function Read-Segredo([string]$rotulo) {
    $seguro = Read-Host -AsSecureString $rotulo
    $ponteiro = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ponteiro) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ponteiro) }
}

# Cada valor vai numa variável de ambiente MOVIA_V_<n>, que o docker repassa pelo nome (-e NOME, sem o valor).
$variaveis = @()
foreach ($nome in $Senhas) {
    $variaveis += , @($nome, (Read-Segredo "Valor de $nome"))
}
foreach ($par in $Valores) {
    $nome, $valor = $par -split '=', 2
    $variaveis += , @($nome, $valor)
}
$env:PGPASSWORD = Read-Segredo 'Senha da conexão'
$env:MOVIA_CONEXAO = $Conexao

$docker = @('run', '--rm', '-e', 'PGPASSWORD', '-e', 'MOVIA_CONEXAO', '-e', 'MOVIA_PSQL',
    '-v', "$(Split-Path $caminho -Parent):/sql:ro")
$psql = 'psql "$MOVIA_CONEXAO" -v ON_ERROR_STOP=1'
for ($n = 0; $n -lt $variaveis.Count; $n++) {
    Set-Item "env:MOVIA_V_$n" $variaveis[$n][1]
    $docker += @('-e', "MOVIA_V_$n")
    $psql += " -v $($variaveis[$n][0])=`"`$MOVIA_V_$n`""
}
$psql += " -f /sql/$(Split-Path $caminho -Leaf)"

# O comando vai inteiro numa variável e o sh o interpreta com eval: o PowerShell 5.1 estraga aspas em argumentos.
$env:MOVIA_PSQL = $psql

try {
    & docker @docker postgres:17-alpine sh -c 'eval $MOVIA_PSQL'
    if ($LASTEXITCODE -ne 0) { throw "O psql terminou com erro ($LASTEXITCODE)." }
} finally {
    Remove-Item env:PGPASSWORD, env:MOVIA_CONEXAO, env:MOVIA_PSQL -ErrorAction SilentlyContinue
    for ($n = 0; $n -lt $variaveis.Count; $n++) { Remove-Item "env:MOVIA_V_$n" -ErrorAction SilentlyContinue }
}
