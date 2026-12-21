@echo off
chcp 65001 >nul
title Instalador Planta 3D
set "P3D_ARQUIVO=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:P3D_ARQUIVO,[Text.Encoding]::UTF8); $i=$s.LastIndexOf('#INICIO'+'_POWERSHELL'); Invoke-Expression $s.Substring($i)"
echo.
pause
exit /b

#INICIO_POWERSHELL
# Instalador do Planta -> 3D para Windows.
# Cria atalhos "Planta 3D" na área de trabalho e no menu Iniciar que abrem o app em janela própria (sem barra do
# navegador), usando o Google Chrome ou o Microsoft Edge. Não precisa de administrador e não instala programa nenhum.
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Nome  = 'Planta 3D'
$Url   = 'https://vinibeginer.github.io/projetos/planta3d/'
$Pasta = Join-Path $env:LOCALAPPDATA 'Planta 3D'
Write-Host ''
Write-Host '  ==============================================' -ForegroundColor DarkCyan
Write-Host '     PLANTA -> 3D - instalação do aplicativo' -ForegroundColor White
Write-Host '  ==============================================' -ForegroundColor DarkCyan
Write-Host ''
try {
  $navegadores = @(
    @{ n = 'Google Chrome';  p = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" },
    @{ n = 'Google Chrome';  p = "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe" },
    @{ n = 'Google Chrome';  p = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe" },
    @{ n = 'Microsoft Edge'; p = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" },
    @{ n = 'Microsoft Edge'; p = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
  )
  $nav = $navegadores | Where-Object { $_.p -and (Test-Path -LiteralPath $_.p) } | Select-Object -First 1
  if (-not $nav) { throw 'Nenhum navegador compatível encontrado. Instale o Google Chrome ou o Microsoft Edge e rode o instalador de novo.' }
  Write-Host "  [1/3] Navegador encontrado: $($nav.n)" -ForegroundColor Green

  New-Item -ItemType Directory -Force -Path $Pasta | Out-Null
  $icone = Join-Path $Pasta 'planta-3d.ico'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
    Invoke-WebRequest -Uri ($Url + 'icons/planta-3d.ico') -OutFile $icone -UseBasicParsing
  } catch { $icone = $null }
  if ($icone -and (Test-Path -LiteralPath $icone)) {
    $iconeAtalho = "$icone,0"; Write-Host '  [2/3] Ícone baixado' -ForegroundColor Green
  } else {
    $iconeAtalho = "$($nav.p),0"; Write-Host '  [2/3] Sem internet para baixar o ícone; usando o ícone do navegador' -ForegroundColor Yellow
  }

  $shell = New-Object -ComObject WScript.Shell
  foreach ($destino in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
    $atalho = $shell.CreateShortcut((Join-Path $destino "$Nome.lnk"))
    $atalho.TargetPath       = $nav.p
    $atalho.Arguments        = "--app=$Url"
    $atalho.WorkingDirectory = Split-Path -Parent $nav.p
    $atalho.IconLocation     = $iconeAtalho
    $atalho.Description      = 'Planta -> 3D - da planta ou croqui ao modelo 3D'
    $atalho.Save()
  }
  Write-Host '  [3/3] Atalhos criados na área de trabalho e no menu Iniciar' -ForegroundColor Green
  Write-Host ''
  Write-Host '  Instalação concluída! Abrindo o Planta 3D...' -ForegroundColor White
  Write-Host '  Dica: com o app aberto, clique com o botão direito no ícone da barra de tarefas' -ForegroundColor Gray
  Write-Host '  e escolha "Fixar na barra de tarefas".' -ForegroundColor Gray
  Start-Process -FilePath $nav.p -ArgumentList "--app=$Url"
} catch {
  Write-Host ''
  Write-Host "  ERRO: $($_.Exception.Message)" -ForegroundColor Red
}
