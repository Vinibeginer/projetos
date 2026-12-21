"""Monta o app "Planta → 3D" para publicar como Artifact do claude.ai (leitura com o Claude de quem usa).

Uso (de dentro de estudio/):  python3 tools/build-artifact.py  <pasta de saída>  [--publico]
Gera na pasta:
  app.html      a página principal (planta-ia.html sem o login do site, com os scripts embutidos) — só o conteúdo,
                o claude.ai põe o esqueleto do documento
  estudio.html  o estúdio (index.html) só para projetos lidos por imagem (DD_AVULSO_SEMPRE), sem o login do site
Publicar: Artifact com file_path=app.html, files={"estudio.html": ...} e capabilities={"sample": {"images": true}}.
O dono do app não paga nada: cada leitura usa o plano Claude de quem está usando.

--publico: a versão aberta do site (../planta3d/, sem login e sem Claude embutido), com documentos completos
(index.html + estudio.html); a leitura é feita copiando o pedido para um chat de IA (ChatGPT, Gemini, Claude).
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if a != '--publico']
publico = '--publico' in sys.argv
if not args:
    sys.exit('uso: python3 tools/build-artifact.py <pasta de saída> [--publico]')
out = pathlib.Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
SESSAO = '<script src="../auth/sessao.js"></script>'


# ---- app instalável (como o WR Locações): manifesto, service worker, ícones e instalador do Windows sem administrador
URL_PUBLICA = 'https://vinibeginer.github.io/projetos/planta3d/'
PWA_HEAD = (
    '<meta name="theme-color" content="#1E1D1A">\n<link rel="manifest" href="./manifest.webmanifest">\n'
    '<link rel="icon" href="./icons/favicon-32.png">\n<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">'
)
PWA_BOTOES = (
    '  <button type="button" class="link" id="instalar" hidden title="Cria o ícone na área de trabalho e abre em janela própria">⤓ Instalar aplicativo</button>\n'
    '  <a class="link" id="instalador" href="./instalador/Instalador-Planta-3D.zip" download title="Para Windows, sem administrador: extraia e dê dois cliques em Instalar-Planta-3D.cmd">Instalador para Windows</a>'
)
MANIFESTO = {
    'name': 'Planta → 3D', 'short_name': 'Planta 3D',
    'description': 'Da planta ou croqui ao modelo 3D, no padrão do estúdio: planta 2D com áreas, 3D, pisos e móveis.',
    'lang': 'pt-BR', 'id': './', 'start_url': './', 'scope': './', 'display': 'standalone',
    'background_color': '#1E1D1A', 'theme_color': '#1E1D1A',
    'icons': [
        {'src': 'icons/icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
        {'src': 'icons/icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
        {'src': 'icons/maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
SW = """// Service worker do Planta → 3D: torna o app instalável. Não guarda versões antigas do app (tudo vem da internet,
// assim cada atualização chega na hora); sem conexão, mostra um aviso. Os projetos ficam no navegador (localStorage).
const CACHE = 'planta3d-offline-v1';
const OFFLINE = 'offline.html';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, 'icons/icon-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return; // só a abertura das páginas
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
"""
APP_JS = """// Planta → 3D: botão "Instalar aplicativo" (Chrome/Edge) e registro do service worker.
(function () {
  var bt = document.getElementById('instalar'), inst = document.getElementById('instalador'), pedido = null;
  var janela = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  if (janela && inst) inst.hidden = true; // já está aberto como aplicativo
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedido = e; if (bt) bt.hidden = false; });
  window.addEventListener('appinstalled', function () { pedido = null; if (bt) bt.hidden = true; if (inst) inst.hidden = true; });
  if (bt) bt.addEventListener('click', function () { if (!pedido) return; pedido.prompt(); pedido.userChoice.then(function () { pedido = null; bt.hidden = true; }); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
"""
OFFLINE_HTML = """<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planta → 3D — sem conexão</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1E1D1A;color:#EDE8DF;font-family:system-ui,"Segoe UI",sans-serif;padding:16px}
  .c{max-width:420px;text-align:center}
  img{width:72px;height:72px;border-radius:14px}
  h1{font-size:22px;margin:18px 0 8px}
  p{opacity:.85;line-height:1.5;margin:0 0 20px}
  button{font:inherit;font-weight:600;background:#E0703F;color:#1C0F08;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}
</style>
</head>
<body>
  <div class="c">
    <img src="icons/icon-192.png" alt="">
    <h1>Sem conexão com a internet</h1>
    <p>O Planta → 3D precisa de internet para abrir. Os seus projetos continuam guardados neste computador.</p>
    <button onclick="location.reload()">Tentar de novo</button>
  </div>
</body>
</html>
"""
CMD_TOPO = """@echo off
chcp 65001 >nul
title {titulo}
set "P3D_ARQUIVO=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:P3D_ARQUIVO,[Text.Encoding]::UTF8); $i=$s.LastIndexOf('#INICIO'+'_POWERSHELL'); Invoke-Expression $s.Substring($i)"
echo.
pause
exit /b

#INICIO_POWERSHELL
"""
CMD_INSTALAR = CMD_TOPO.format(titulo='Instalador Planta 3D') + r"""# Instalador do Planta -> 3D para Windows.
# Cria atalhos "Planta 3D" na área de trabalho e no menu Iniciar que abrem o app em janela própria (sem barra do
# navegador), usando o Google Chrome ou o Microsoft Edge. Não precisa de administrador e não instala programa nenhum.
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Nome  = 'Planta 3D'
$Url   = '__URL__'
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
"""
CMD_DESINSTALAR = CMD_TOPO.format(titulo='Remover Planta 3D') + """# Remove os atalhos criados pelo instalador do Planta -> 3D.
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
"""


def icone(px, margem=0.0):
    """O ícone da marca (casa no quadrado coral), desenhado em px × px."""
    from PIL import Image, ImageDraw
    k = 4  # supersampling
    S = px * k
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if margem:  # maskable: fundo cheio, desenho no miolo
        d.rectangle([0, 0, S, S], fill='#E0703F')
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.25), fill='#E0703F')
    esc = (1 - 2 * margem) * S / 28.0
    o = margem * S
    P = lambda x, y: (o + x * esc, o + y * esc)
    lw = max(1, int(2.0 * esc))
    casa = [P(6.5, 13.2), P(14, 7), P(21.5, 13.2), P(21.5, 21), P(6.5, 21)]
    d.polygon(casa, outline='#1C0F08', width=lw)
    d.line([P(11.8, 21), P(11.8, 16.4), P(16.2, 16.4), P(16.2, 21)], fill='#1C0F08', width=lw, joint='curve')
    return im.resize((px, px), Image.LANCZOS)


def arquivos_do_app(out):
    import json, zipfile
    (out / 'manifest.webmanifest').write_text(json.dumps(MANIFESTO, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (out / 'sw.js').write_text(SW, encoding='utf-8')
    (out / 'app.js').write_text(APP_JS, encoding='utf-8')
    (out / 'offline.html').write_text(OFFLINE_HTML, encoding='utf-8')
    ic = out / 'icons'
    ic.mkdir(exist_ok=True)
    icone(192).save(ic / 'icon-192.png')
    icone(512).save(ic / 'icon-512.png')
    icone(512, 0.12).save(ic / 'maskable-512.png')
    icone(180, 0.08).convert('RGB').save(ic / 'apple-touch-icon.png')
    icone(32).save(ic / 'favicon-32.png')
    icone(256).save(ic / 'planta-3d.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    inst = out / 'instalador'
    inst.mkdir(exist_ok=True)
    crlf = lambda t: t.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-8')
    arqs = {'Instalar-Planta-3D.cmd': CMD_INSTALAR.replace('__URL__', URL_PUBLICA), 'Desinstalar-Planta-3D.cmd': CMD_DESINSTALAR}
    for nome, txt in arqs.items():
        (inst / nome).write_bytes(crlf(txt))
    with zipfile.ZipFile(inst / 'Instalador-Planta-3D.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        for nome in arqs:
            zi = zipfile.ZipInfo(nome, date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(zi, (inst / nome).read_bytes())


def troca(s, a, b, n=1):
    if s.count(a) != n:
        sys.exit(f'ERRO: esperava {n}× {a[:60]!r}, achei {s.count(a)}')
    return s.replace(a, b)


# ---- estúdio
subprocess.run([sys.executable, str(ROOT / 'tools/build.py'), str(out / 'estudio.html')], check=True)
est = (out / 'estudio.html').read_text(encoding='utf-8')
est = troca(est, SESSAO, '<script>window.DD_AVULSO_SEMPRE = true; window.DD_AVULSO_VOLTAR = "./";</script>')
est = troca(est, 'href="./planta-ia.html"', 'href="./"')
(out / 'estudio.html').write_text(est, encoding='utf-8')

# ---- página principal
pg = (ROOT / 'planta-ia.html').read_text(encoding='utf-8')
pg = troca(pg, SESSAO, '')
for src in ['./src/00-data.js', './src/01-core.js', './planta-ia.js', './planta-leitura.js', './planta-mobilia.js']:
    js = (ROOT / src).read_text(encoding='utf-8')
    if '</script' in js.lower():
        sys.exit('ERRO: </script em ' + src)
    pg = troca(pg, f'<script src="{src}"></script>', f'<script>// ---- {src[2:]} ----\n{js}\n</script>')
pg = troca(pg, '<script type="module">', '<script>window.PLANTA_ESTUDIO = "./estudio.html";</script>\n<script type="module">')
pg = troca(pg, '<a class="brand" href="./index.html" title="Voltar ao estúdio">', '<a class="brand" href="./" title="Planta → 3D">')
pg = troca(pg, '  <a class="link" href="./index.html">‹ Estúdio da obra</a>\n', '')
pg = troca(pg, ' O projeto da obra não é alterado.', ' Cada pessoa vê só os próprios projetos.')
if publico:
    pg = troca(pg, '<title>Planta → 3D</title>', '<title>Planta → 3D</title>\n<meta name="robots" content="noindex">\n' + PWA_HEAD)
    pg = troca(pg, '<span class="spacer"></span>\n</header>', '<span class="spacer"></span>\n' + PWA_BOTOES + '\n</header>')
    pg = troca(pg, '</body>', '<script src="./app.js"></script>\n</body>')
    (out / 'index.html').write_text(pg, encoding='utf-8')
    arquivos_do_app(out)
    print('index.html', (out / 'index.html').stat().st_size // 1024, 'KB · estudio.html', (out / 'estudio.html').stat().st_size // 1024, 'KB')
    sys.exit(0)
# só o conteúdo: o claude.ai envolve com doctype/html/head/body
head = re.search(r'<head>(.*?)</head>', pg, re.S).group(1)
body = re.search(r'<body>(.*?)</body>', pg, re.S).group(1)
head = re.sub(r'<meta charset="utf-8">\s*', '', head)
head = re.sub(r'<meta name="viewport"[^>]*>\s*', '', head)
head = troca(head, '<title>Planta → 3D</title>', '<title>Planta para 3D</title>\n<meta name="claude:search" content="App que transforma a planta baixa ou o croqui com medidas de uma casa num modelo 3D. A pessoa anexa a imagem ou o PDF de cada pavimento, o Claude da própria conta lê paredes, portas, janelas e ambientes, e o projeto abre num estúdio com planta 2D, áreas, móveis e vista 3D. Parecido com um programa de planta baixa e maquete.">')
(out / 'app.html').write_text(head.strip() + '\n' + body.strip() + '\n', encoding='utf-8')
print('app.html', (out / 'app.html').stat().st_size // 1024, 'KB · estudio.html', (out / 'estudio.html').stat().st_size // 1024, 'KB')
