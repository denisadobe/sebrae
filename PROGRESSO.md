# Progresso do projeto (memória entre sessões)

Este arquivo é a memória do projeto. O ambiente do assistente é recriado a cada login:
o repositório é clonado de novo (só a `main`), e o histórico de conversa e a memória local
se perdem. **Só sobrevive o que foi enviado ao GitHub.** Atualize este arquivo ao fim de cada
etapa, faça commit e push.

Última atualização: 2026-12-08

## Ao começar uma sessão

```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*'   # o clone traz só a main
git log --oneline main..origin/commerce-area-logada        # deve vir vazio (já foi para a main)
```

## Regras de trabalho

- URL principal do site: `https://main--sebrae--denisadobe.aem.page` (desde 2026-11-27).
  A branch `commerce-area-logada` já foi para a `main`. Faça o trabalho novo na `main` ou em
  branches curtas.
- O `.env` de `alm-enrollment/` só existe na máquina local. Ele nunca vai para o Git nem para o chat.
- Faça commits pequenos e use `git pull --rebase` antes do push. Nunca use `push --force`.
- Não há `gh` CLI no ambiente do assistente. Merges na `main` são feitos com `git merge --no-ff`,
  com o link `{branch}--sebrae--denisadobe.aem.page/...` na mensagem do commit.

## Estado (tudo na `main`)

- Home do Sebrae com Universal Editor e blocos do portal. A página `/componentes` é a demo dos componentes.
- Formulário nativo, preparado para agentes (labels legíveis, anotações WebMCP).
- Brand Concierge: popup, página cheia e drawer no estilo Experience League.
- Agentic: `llms.txt`, ferramentas WebMCP, manifest ARD.
- **Commerce** (`/loja`), no sandbox **Adobe Commerce as a Cloud Service** do Sebrae, com um
  endpoint para Core e Catalog Service e imagens servidas pelo Commerce:
  - PDP (`product-details`), PLP (`product-list-page`), carrinho (`commerce-cart`), mini-cart no
    header e `product-showcase`.
  - **Busca no header** (2026-12-08): envia para `/loja/cursos?q=` (PLP, que rola até os
    resultados) e mostra sugestões ao vivo do catálogo (`scripts/search-suggest.js`, escopo
    `popover` do drop-in product-discovery, carregado só no primeiro foco do campo).
  - Área logada: `commerce-auth` (entrar/cadastro/senha), `commerce-account`, `commerce-order` e
    `commerce-checkout`. O checkout é expresso para carrinho virtual gratuito: sem endereço e com
    pagamento offline. Labels em pt-BR em `scripts/commerce-account-labels.js`. No header, o link
    `/loja/entrar` vira "Minha conta" quando o cliente está logado.
- **SSO com Auth0** (`scripts/sso.js`, ação `sso-login`): converte o login do Auth0 numa sessão do
  Commerce. O tenant é `dev-533cjwwlbzw8n64k.us.auth0.com`. As Allowed Callback URLs precisam
  incluir `/loja/entrar` de cada origem usada.
- **ALM (Adobe Learning Manager)**:
  - `alm-enrollment/` (ações do I/O Runtime, não é servido pelo site): `enroll` (evento
    `observer.sales_order_save_after`), `my-courses`, `alm-connect` e `sso-login`.
  - Bloco `alm-courses` ("Meus cursos"): o curso toca dentro do site via SSO silencioso no ALM.
  - Guias: `alm-enrollment/README.md`, `alm-enrollment/PASSO-A-PASSO.md` e
    `docs/aprendizados-commerce-alm-sso.md`.

## Pendências / a confirmar

- **Busca unificada** (branch `busca-unificada`, sem merge ainda — 2026-12-08): bloco
  `search-results` na página `/busca` (cursos do Commerce + páginas do AEM, abas) e
  sugestões em dois grupos no header. O índice `/query-index.json` já está ligado na config
  do site (exclui /loja, /products, nav, footer, /componentes, /busca; pula noindex).
  Falta: enviar `/busca` ao DA + preview + publicar, publicar as 4 páginas de conteúdo
  (/paginas/como-ser-mei, /paginas/como-funciona-o-mei, /paginas/formalizar-mei,
  /conteudos/pesquisa-perfil-mei-2026) e então fazer o merge. Sem `/busca` publicada, o
  merge deixaria o Enter da busca numa página 404.

- Conferir o login e "Meus cursos" na URL da `main` (Auth0 callback e Redirect Domains do ALM).
- Havia mais componentes e etapas planejados para depois do ALM. Eles ficaram só na conversa
  que se perdeu em 2026-10-16. Peça à pessoa responsável para relembrar e registre aqui.
