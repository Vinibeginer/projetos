"""Monta o app "Planta → 3D" para publicar como Artifact do claude.ai (leitura com o Claude de quem usa).

Uso (de dentro de estudio/):  python3 tools/build-artifact.py  <pasta de saída>
Gera na pasta:
  app.html      a página principal (planta-ia.html sem o login do site, com os scripts embutidos) — só o conteúdo,
                o claude.ai põe o esqueleto do documento
  estudio.html  o estúdio (index.html) só para projetos lidos por imagem (DD_AVULSO_SEMPRE), sem o login do site
Publicar: Artifact com file_path=app.html, files={"estudio.html": ...} e capabilities={"sample": {"images": true}}.
O dono do app não paga nada: cada leitura usa o plano Claude de quem está usando.
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
if len(sys.argv) < 2:
    sys.exit('uso: python3 tools/build-artifact.py <pasta de saída>')
out = pathlib.Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
SESSAO = '<script src="../auth/sessao.js"></script>'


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
for src in ['./src/00-data.js', './src/01-core.js', './planta-ia.js', './planta-leitura.js']:
    js = (ROOT / src).read_text(encoding='utf-8')
    if '</script' in js.lower():
        sys.exit('ERRO: </script em ' + src)
    pg = troca(pg, f'<script src="{src}"></script>', f'<script>// ---- {src[2:]} ----\n{js}\n</script>')
pg = troca(pg, '<script type="module">', '<script>window.PLANTA_ESTUDIO = "./estudio.html";</script>\n<script type="module">')
pg = troca(pg, '<a class="brand" href="./index.html" title="Voltar ao estúdio">', '<a class="brand" href="./" title="Planta → 3D">')
pg = troca(pg, '  <a class="link" href="./index.html">‹ Estúdio da obra</a>\n', '')
pg = troca(pg, ' O projeto da obra não é alterado.', ' Cada pessoa vê só os próprios projetos.')
# só o conteúdo: o claude.ai envolve com doctype/html/head/body
head = re.search(r'<head>(.*?)</head>', pg, re.S).group(1)
body = re.search(r'<body>(.*?)</body>', pg, re.S).group(1)
head = re.sub(r'<meta charset="utf-8">\s*', '', head)
head = re.sub(r'<meta name="viewport"[^>]*>\s*', '', head)
head = troca(head, '<title>Planta → 3D</title>', '<title>Planta para 3D</title>\n<meta name="claude:search" content="App que transforma a planta baixa ou o croqui com medidas de uma casa num modelo 3D. A pessoa anexa a imagem ou o PDF de cada pavimento, o Claude da própria conta lê paredes, portas, janelas e ambientes, e o projeto abre num estúdio com planta 2D, áreas, móveis e vista 3D. Parecido com um programa de planta baixa e maquete.">')
(out / 'app.html').write_text(head.strip() + '\n' + body.strip() + '\n', encoding='utf-8')
print('app.html', (out / 'app.html').stat().st_size // 1024, 'KB · estudio.html', (out / 'estudio.html').stat().st_size // 1024, 'KB')
