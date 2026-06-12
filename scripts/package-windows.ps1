$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$packageRoot = Join-Path $projectRoot "release"
$staging = Join-Path $packageRoot "paygo-tef-pinpad-demo"
$zipPath = Join-Path $packageRoot "paygo-tef-pinpad-demo.zip"

Set-Location $projectRoot

npm run build

if (Test-Path $staging) {
  Remove-Item -LiteralPath $staging -Recurse -Force
}

New-Item -ItemType Directory -Path $staging | Out-Null
New-Item -ItemType Directory -Path (Join-Path $staging "scripts") | Out-Null

Copy-Item -Path (Join-Path $projectRoot "dist") -Destination (Join-Path $staging "dist") -Recurse
Copy-Item -Path (Join-Path $projectRoot "src\client") -Destination (Join-Path $staging "dist\client") -Recurse
Copy-Item -Path (Join-Path $projectRoot "scripts\paygo-bridge.ps1") -Destination (Join-Path $staging "scripts\paygo-bridge.ps1")
Copy-Item -Path (Join-Path $projectRoot "scripts\start-paygo-tef.bat") -Destination (Join-Path $staging "start-paygo-tef.bat")

@"
# PayGo TEF PinPad - pacote Windows

## Pre-requisitos da maquina destino

- Windows 10/11.
- Node.js 20 ou superior instalado.
- PayGo TEF/PGWebLib instalado e configurado.
- PinPad Gertec PPC 930 instalado na porta correta.

## Como executar

1. Extraia esta pasta.
2. Execute `start-paygo-tef.bat`.
3. Acesse `http://localhost:5177`.

## Variaveis opcionais

Defina antes de executar o `.bat` se a instalacao PayGo usar caminhos diferentes:

```bat
set PORT=5177
set PAYGO_DLL_PATH=C:\Program Files (x86)\PayGo\PGWebLib\x64\PGWebLib.dll
set PAYGO_WORKING_DIR=C:\Program Files (x86)\PayGo\PGWebLib\x64
```

## Observacao

Este pacote nao inclui a PGWebLib.dll. A DLL e seus arquivos Data/Log devem vir da instalacao oficial PayGo na maquina destino.
"@ | Set-Content -Path (Join-Path $staging "README-WINDOWS.md") -Encoding UTF8

if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

Compress-Archive -Path (Join-Path $staging "*") -DestinationPath $zipPath -Force

Write-Host "Pacote gerado em: $staging"
Write-Host "ZIP gerado em: $zipPath"
