# Progresso do projeto (memória entre sessões)

Este arquivo é a memória do projeto. O ambiente do assistente é recriado a cada login:
o repositório é clonado de novo (só a `main`), e o histórico de conversa e a memória local
se perdem. **Só sobrevive o que foi enviado ao GitHub.** Atualize este arquivo ao fim de cada
etapa, faça commit e push.

Última atualização: 2026-12-08

## Ao começar uma sessão

```sh
git fetch origin '+refs/heads/*:refs/remotes/origin/*'   # o clone traz só a main
git branch -r                                             # branches de trabalho em andamento
```

Em 2026-12-08 todas as branches antigas já estavam na `main` e foram apagadas. Só ficou a `main`.

## Regras de trabalho

- URL principal do site: `https://main--sebrae--denisadobe.aem.page` (desde 2026-11-27).
  Faça o trabalho novo na `main` ou em branches curtas. Depois do merge, apague a branch.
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
  - **Busca unificada** (2026-12-08): o header sugere em dois grupos, Cursos (Commerce,
    escopo `popover` do drop-in product-discovery) e Conteúdos (páginas do AEM), em
    `scripts/search-suggest.js`. O Enter leva a `/busca?q=` (bloco `search-results` com abas
    Tudo/Cursos/Conteúdos + `product-list-page`). Conteúdos vêm do índice `/query-index.json`
    (`scripts/content-search.js`), configurado na config do site (query.yaml): só páginas
    publicadas; exclui /loja, /products, nav, footer, /componentes, /busca; pula noindex.
    `/busca` está no DA e publicada.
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


- Conferir o login e "Meus cursos" na URL da `main` (Auth0 callback e Redirect Domains do ALM).
- Havia mais componentes e etapas planejados para depois do ALM. Eles ficaram só na conversa
  que se perdeu em 2026-10-16. Peça à pessoa responsável para relembrar e registre aqui.
