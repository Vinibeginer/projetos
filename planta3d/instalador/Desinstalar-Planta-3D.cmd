@echo off
chcp 65001 >nul
title Remover Planta 3D
set "P3D_ARQUIVO=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:P3D_ARQUIVO,[Text.Encoding]::UTF8); $i=$s.LastIndexOf('#INICIO'+'_POWERSHELL'); Invoke-Expression $s.Substring($i)"
echo.
pause
exit /b

#INICIO_POWERSHELL
# Remove os atalhos criados pelo instalador do Planta -> 3D.
# Não apaga os projetos: eles ficam guardados no navegador (abra o app pelo navegador para vê-los).
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Nome  = 'Planta 3D'
$Pasta = Join-Path $env:LOCALAPPDATA 'Planta 3D'
Write-Host ''
Write-Host '  PLANTA -> 3D - remover aplicativo' -ForegroundColor White
Write-Host ''
$removidos = 0
foreach ($destino in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $lnk = Join-Path $destino "$Nome.lnk"
  if (Test-Path -LiteralPath $lnk) { Remove-Item -LiteralPath $lnk -Force; $removidos++ }
}
if (Test-Path -LiteralPath $Pasta) { Remove-Item -LiteralPath $Pasta -Recurse -Force }
if ($removidos) { Write-Host "  $removidos atalho(s) removido(s). O app continua disponível pelo navegador." -ForegroundColor Green }
else { Write-Host '  Nenhum atalho do Planta 3D encontrado neste computador.' -ForegroundColor Yellow }
