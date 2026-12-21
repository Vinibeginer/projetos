# Estúdio de Decoração — Casa (projeto aprovado)

Ferramenta de decoração e compatibilização em **um único arquivo HTML** sobre a planta aprovada da casa de
3 pavimentos (lote 9 × 20 m).

**Acesse:** https://vinibeginer.github.io/projetos/estudio/

## O que faz
- **Planta 2D** reproduzida das cotas do projeto (mm): paredes estruturais e de vedação desenhadas de forma diferente, portas e janelas conforme o quadro de esquadrias, cotas automáticas ao redor e **área de cada ambiente calculada automaticamente** (confere com as áreas impressas na planta).
- **Móveis em escala real** com um arranjo padrão para os 3 pavimentos: arrastar, girar, redimensionar e **encostar automaticamente na parede** ao se aproximar.
- **Ferramentas:** medição, demolição/alteração de paredes não estruturais (os ambientes se unem e as áreas se recalculam), troca de piso, desfazer/refazer, salvamento na nuvem da obra (com cópia no navegador) e exportação de imagem (PNG) e do projeto (JSON).
- **Nuvem da obra:** como no Tracker, o projeto fica no Supabase (tabela `projeto_planta`, uma linha por obra; `src/16-cloud.js`). Abre igual em qualquer aparelho de quem participa da obra; dono e editores gravam (`salvar_planta`, com controle de versão: se outra pessoa gravou antes, o estúdio carrega a versão da nuvem e guarda a sua em *Mais opções › Recuperar projeto anterior*). Sem conexão, as alterações ficam no navegador e seguem quando a conexão volta.
- **3D (three.js)** da mesma solução, com vista aérea e **passeio em primeira pessoa** (WASD, sobe a escada).
- **2D ⇄ 3D na mesma página** com transição animada e sincronização em tempo real (inclui modo dividido).
- **Projeto estrutural e compatibilização** (`src/15-structure.js`): pilares, vigas dos níveis 0 / 2,88 / 6,34 / 9,22 m (as pranchas rev. 00 trazem 5,76 / 8,64; a revisão de nível da obra — pé-direito do 1º maior — é aplicada na leitura), sapatas e vigas de equilíbrio no 2D e no 3D (com o modo *Só estrutura*), e a lista de conflitos com a arquitetura — pilar em porta ou janela, janela acima do fundo da viga, viga aparente, parede sem viga embaixo, borda da laje — que recalcula quando a planta muda.

### Dados do projeto estrutural
A prancha do projeto estrutural proíbe disponibilizá-lo a terceiros, então **os dados não ficam neste repositório
público**. Eles ficam na nuvem da obra (tabela `projeto_estrutural` no Supabase), e só quem entra no site com uma
conta da obra consegue ler. Dono e editores atualizam importando o `estrutura.json` e clicando em
**Guardar na nuvem da obra** (painel Projeto › Estrutura). Outras formas:
- abra a página e use **Mais opções › Importar projeto** com o arquivo `estrutura.json` (fica guardado só no seu navegador); ou
- gere uma versão privada com os dados embutidos: `python tools/build.py private/estudio-privado.html --estrutura private/estrutura.json` (a pasta `private/` é ignorada pelo Git).

Sem os dados, o estúdio segue com a estrutura inferida da planta (fachadas, divisas e paredes que se repetem no pavimento de cima).

## Desenvolvimento
O código-fonte fica em `src/` (módulos concatenados na ordem do nome). Para gerar a página pública:

```bash
python tools/build.py index.html
```

Testes (Node): `node tools/test-core.js`, `node tools/test-structure.js`, `node tools/test-layout.js`,
`node tools/test-plan2d.js`, `node tools/test-ui.js`, `node tools/test-view3d.js`, `node tools/test-catalog.js`,
`node tools/test-planta-ia.js`.
O contrato entre os módulos está em `CONTRACT.md`.

## Origem
Base do estúdio: repositório [infosetecinco/estudio-decoracao-casa](https://github.com/infosetecinco/estudio-decoracao-casa)
(commit `1424977`). Integração do projeto estrutural e da compatibilização feita neste repositório.

## Da planta ao 3D por imagem (`planta-ia.html`)
App para **outros projetos** (não mexe no projeto da obra): anexa-se a planta arquitetônica ou um croqui cotado de cada
pavimento (PNG, JPG, WEBP ou PDF) e a leitura de paredes, portas, janelas, ambientes, escadas e móveis; o resultado vira um
documento no mesmo formato de `src/00-data.js` e abre no estúdio (2D, áreas, 3D, móveis, pisos — tudo editável).
- **Leitura com o Claude de quem usa:** o app também roda como Artifact do claude.ai
  (`python3 tools/build-artifact.py <pasta>` gera `app.html` + `estudio.html`; capacidades `sample` com imagens e
  `downloads`). Lá o botão **Ler com o meu Claude** manda cada pavimento para o Claude da conta de quem está usando
  (o plano da pessoa, sem chave de API e sem custo para o dono). O pedido e o esquema da resposta (`leitura-planta/1`)
  ficam em `planta-leitura.js`; a imagem vai em até ~1,15 MP para a calibração em pixels valer.
- **Com qualquer chat de IA (ChatGPT, Gemini, Claude, contas gratuitas):** em cada pavimento, *Copiar o pedido* → colar no
  chat com a imagem → colar a resposta em *Usar a resposta* (ou **Importar leitura (.json)**). A função `ler-planta`
  do Supabase está desligada (não chama a API e não gera cobrança).
- **Versão aberta no site:** `../planta3d/` (https://vinibeginer.github.io/projetos/planta3d/, sem login), gerada com
  `python3 tools/build-artifact.py ../planta3d --publico` — rodar de novo depois de mudar o estúdio ou o app. Instalável
  como aplicativo (manifesto, `sw.js`, ícones, botão *Instalar aplicativo*) e com o instalador do Windows sem
  administrador (`planta3d/instalador/Instalador-Planta-3D.zip`: atalhos que abrem o app em janela própria no Chrome/Edge).
- **Mobília automática** (`planta-mobilia.js`, opção ligada por padrão): ambiente sem móveis na leitura recebe o
  mobiliário típico pelo nome (quarto, sala, cozinha, banheiro, lavabo, serviço, closet, escritório, garagem, varanda),
  do catálogo do estúdio, encostado nas paredes, fora do giro das portas e, para móveis altos, longe das janelas.
- **Conversão** (`planta-ia.js`, `PlantaIA.paraDoc`): endireita e liga as pontas das paredes, cria divisórias de ambientes
  integrados, numera o quadro de esquadrias, converte escada em U, calibra a imagem e confere as áreas escritas
  (`conferir`). Testes: `node tools/test-planta-ia.js` (a casa da obra é "lida" com ruído e tem de fechar os 19 ambientes).
- **Conferência:** o modelo aparece sobre o desenho original, com os avisos (ambiente aberto, área diferente da escrita…).
- **Projetos** ficam neste navegador (`dd.planta.*` no localStorage, imagens no IndexedDB `dd-planta`) e abrem em
  `index.html?projeto=<id>` (`src/95-avulso.js`): sem nuvem, estrutura, hidráulica ou elétrica da obra, com o desenho
  original por baixo da planta 2D (opacidade ajustável) e *Restaurar a leitura original*.

## Páginas de estudo (não alteram o projeto)

- `cozinha-teto.html` — estudo do teto da cozinha (vigas aparentes): opções A–D em abas, planta de forro e 3D.
- `estudo-fundos-frente.html` — estudo dos espaços externos do térreo: depósito de ferramentas e área de serviço coberta encostados no muro direito, em duas arrumações (*Fundos 1* no canto do fundo, *Fundos 2* no corredor lateral), abrigo do botijão na parede lateral da cozinha (com o tubo de gás até o fogão) e o recuo de 5 m da frente com deck e pergolado (ripado só nos trechos de muro sem portão), com planta, 3D (a casa pode ficar inteira, em vidro ou sumir, para ver só os anexos), comparação *hoje × proposta* e áreas permeável e ocupada. As paredes novas estão no formato de `00-data.js`, prontas para entrar no projeto se aprovadas.
- `infra-perfilado.html` + `infra-perfilado.js` — anteprojeto **separado** (não altera o projeto elétrico) da infraestrutura elétrica no forro dos três pavimentos em perfilado (eletrocalha perfil) 38×38 liso com tampa: traçado por andar, derivações em eletroduto corrugado ¾" até cada caixa, verificação de agrupamento (NBR 5410 Tabela 42) e ocupação, 3D, detalhes de montagem e lista completa de materiais (perfilado, junções, tirantes, chumbadores, parafusaria, saídas, caixas, aterramento) **separada por andar** (térreo, 1º, 2º — cada uma com o seu corte de barras e a sua margem de perda), com resumo lado a lado, a compra única da casa toda e planilha CSV de cada vista. No térreo o perfilado é interrompido nas vigas e os cabos passam pelas passagens deixadas nelas; o arquivo só guarda quantas passagens cada trecho atravessa, sem posição de viga. Pontos e circuitos vêm de `src/18-eletrica.js`.
- `hidrossanitario.html` — anteprojeto hidrossanitário (água fria, esgoto, ventilação) sobre a planta as built: plantas por pavimento, 3D, memorial de cálculo (NBR 5626 / NBR 8160), furos e esperas nas lajes e lista de materiais (CSV). Precisa de revisão e ART/RRT antes de executar.
