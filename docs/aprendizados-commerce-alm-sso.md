# Aprendizados: loja de cursos com Commerce + Learning Manager + login único (Sebrae)

Guia para **reaproveitar em projetos parecidos**: o que foi construído, o que foi validado de verdade e as armadilhas encontradas.

- **Projeto de origem:** repositório `denisadobe/sebrae`, branch `commerce-area-logada`, de 13 a 22/10/2026.
- **Para uma IA num projeto novo:** leia este arquivo inteiro antes de propor o desenho. A maior parte das decisões já foi testada.

Código de referência no GitHub (branch `commerce-area-logada`):
- `alm-enrollment/`: as ações do Runtime, os testes, os scripts de deploy e de diagnóstico, e o `PASSO-A-PASSO.md`.
- `blocks/commerce-*`: área logada, checkout, pedido e conta.
- `blocks/alm-courses`: "Meus cursos" com o player.
- `scripts/commerce.js`, `scripts/sso.js`, `scripts/commerce-order.js`, `scripts/commerce-account-labels.js`.

---

## 1. Arquitetura final

```
Cliente ─▶ Auth0 (login único) ─▶ site (EDS) ─▶ ação sso-login ─▶ sessão do Commerce
Pedido de curso grátis (checkout expresso) ─▶ Commerce ─(I/O Events)─▶ ação enroll ─▶ ALM: aluno externo + matrícula
"Meus cursos" ─▶ ação my-courses ─▶ cursos do aluno
   └ sem token de aluno: passagem invisível Auth0 (SAML) ─▶ ALM ─▶ authorize ─▶ site ?code= ─▶ ação alm-connect
     ─▶ conexão criptografada no navegador ─▶ Fluidic Player num <dialog> dentro do site
```

| Peça | Onde | Observação |
|---|---|---|
| Site | AEM Edge Delivery + drop-ins de Commerce | Conteúdo no Document Authoring (`/loja/...`) |
| Loja | Adobe Commerce as a Cloud Service (SaaS, sandbox) | Endpoint único para Core e Catalog Service |
| Cursos | Adobe Learning Manager (conta 115171) | Alunos como **usuários externos** (perfil próprio) |
| Backend | Adobe I/O **Runtime** (projeto "Runtime functions", sem App Builder) | Deploy pela API REST do OpenWhisk |
| Login | Auth0 (gratuito) | OIDC + PKCE para o site; SAML para o ALM |

---

## 2. Commerce SaaS (ACCS)

- **Endpoint:** um só para Core e Catalog Service. Usa os cabeçalhos `Magento-Store-Code`, `Magento-Store-View-Code` e `Magento-Website-Code`, **sem** `x-api-key` e sem environment id. As imagens vêm do próprio Commerce, então use `commerce-assets-enabled: false`.
- **Versões dos drop-ins:** as mesmas do boilerplate `hlxsites/aem-boilerplate-commerce` funcionam juntas: auth 4.1.0, account 4.2.0, checkout 3.4.0, order 4.1.0, cart 3.4.0, pdp 3.3.2, tools 2.1.0.
- **Rótulos em pt-BR:** os drop-ins não trazem pt-BR. Os dicionários en_US ficam dentro dos `render.js`. Extraia, traduza o que usar e passe em `langDefinitions`. Os componentes comuns (campo de senha, alertas) ficam na chave `Dropin` de cada dicionário.
- **Sessão do cliente:** o cookie `auth_dropin_user_token`, com `path=/; Max-Age; SameSite=Lax; Secure`, mais os cookies `auth_dropin_firstname` e `auth_dropin_lastname`. Gravando esses cookies, o carrinho, o checkout e a conta passam a funcionar como logados.
- **Evento de pedido:** no SaaS **não existe** `observer.sales_order_place_after`. Use **`observer.sales_order_save_after`**, que dispara a cada vez que o pedido é salvo, então a ação precisa ser idempotente. Os campos da assinatura são `increment_id`, `customer_email`, `customer_firstname`, `customer_lastname` e `items[].sku`. O pedido chega em `params.data.value`.
- **Atributo com o ID do curso** (`alm_course_id`): precisa estar com *Visible on Catalog Pages on Storefront = Yes*. Ele é lido com `products(skus){ attributes(roles: []) {name value} }`.
- **Endereço de cobrança é sempre obrigatório**, inclusive em pedido grátis e virtual, e o `telephone` também. Por isso o checkout expresso preenche um endereço neutro (`region: "DF"` funciona com o código do estado, sem id interno) e o pagamento `free`.
- **Login externo oficial:** `exchangeExternalCustomerToken` (no SaaS, com um token IMS S2S de escopo `commerce.accs`, mais os cabeçalhos `x-api-key` e `x-gw-ims-org-id`).
  - Exige que a sua conta seja **Developer do produto** Commerce no Admin Console. Sem isso, o Developer Console mostra "You do not have permissions to use this credential type".
  - A credencial precisa ser da **mesma organização** da instância.
- **Provisório sem permissão de administrador:** senha interna por cliente, `HMAC(chave, e-mail)`, usando `createCustomerV2` e depois `generateCustomerToken`. Funciona, mas contas criadas antes com senha própria não entram por esse caminho.
- **Nomes de cliente:** o Commerce recusa nomes com `+` e outros símbolos. Limpe o nome antes; sem nome, ele é derivado do e-mail (`flosi+aluno2@` vira "Flosi Aluno").
- **Formulário de login dos drop-ins:** quando um robô digita sem intervalo, o campo de e-mail perde caracteres. Para uma pessoa, não acontece.

## 3. Adobe Learning Manager

- **API v2 (JSON:API):**
  - **Cabeçalhos:** `Authorization: oauth <token>` e `Accept: application/vnd.api+json`.
  - **Token de administrador:** `POST /oauth/token/refresh` com client_id, secret e refresh_token.
  - **Buscar usuário pelo e-mail:** **`GET /users?ids=email:<e-mail>`** (validado; mais simples que percorrer a lista).
  - **Criar usuário externo:** `POST /externalProfiles/{id}/users` com `userType: EXTERNAL`.
  - **Matricular:** `POST /users/{id}/enrollments?loId=course:N&loInstanceId=…&allowMultiEnrollment=false`. A turma padrão sai de `GET /learningObjects/{id}?include=instances` (campo `isDefault`).
- **Token de aluno pelo e-mail ("learner impersonation"):**
  - **Formato:** `POST /oauth/o/learnerToken?learner_email=…&force=false`, com o **corpo** `{client_id, client_secret, refresh_token}`.
  - **Liberação:** só funciona **depois que a Adobe libera** o recurso para a conta. Sem a liberação, a resposta é `401 "Client is not authorized to generate learner token using admin token"`. A liberação foi pedida e, até 22/10, não tinha saído.
  - **Administrador:** não consegue gerar token de aluno para si mesmo.
- **Player embutido:** `https://learningmanager.adobe.com/app/player?lo_id=course:N&access_token=…` num iframe. Ao fechar, o player manda a mensagem `status:close` por postMessage.
- **SSO (SAML), validado:**
  - **Dados do ALM:** ACS `https://learningmanager.adobe.com/saml/SSO`, audience `https://learningmanager.adobe.com`, NameID **emailAddress**.
  - **Modo:** **"IDP iniciado"**. O modo SP exige um certificado de criptografia da Adobe.
  - **Usuários externos:** em *Usuários externos*, defina *Método de Logon Padrão = Logon único* e escolha o SSO. Sem isso, aparece "No user details found for the emailid".
  - **E-mails com `+` não entram pelo SSO.** O ALM lê o `+` como espaço.
  - **Campos ativos obrigatórios** (por exemplo **Company**) fazem aparecer "Complete seu perfil" no meio do fluxo. Tire a obrigatoriedade.
- **Token de aluno sem impersonation, invisível:** abrir `https://<idp>/samlp/<app>?RelayState=<URL do /oauth/o/authorize do ALM>` faz o login SAML e a autorização numa tacada só. O navegador volta ao site com `?code=` (e `PRIME_BASE=`). Depois, a troca é `POST /oauth/token` com code, client_id e secret.
  - O `redirect_uri` precisa estar nos **Redirect Domains** da aplicação do ALM. Inclua todos os ambientes: main, branch e localhost.

## 4. Adobe I/O Runtime (projeto "Runtime functions", sem App Builder)

- **Deploy:** o `aio app deploy` reclama em projetos sem App Builder. Use **`npm run deploy`** (`scripts/deploy-runtime.js`):
  - empacota cada ação em um arquivo único, com um "require" simples para os módulos compartilhados;
  - publica pela API REST do OpenWhisk com as credenciais do **`workspace.json`** (Developer Console → workspace → Download all);
  - gera sozinho as chaves que faltarem no `.env`.
  - Um teste (`test/bundle.test.js`) monta e carrega todas as ações. Foi ele que pegou um `require('./x.js')` que o empacotador não resolvia.
- **CORS em ações web:** o Runtime **já adiciona** `Access-Control-Allow-Origin: *` e responde ao preflight. Não adicione esse cabeçalho na ação: os dois juntos viram `*, origem` e o navegador bloqueia. Cabeçalhos próprios no preflight não são aceitos, então mande os dados no **corpo** (JSON), não em `X-…`.
- **Logs:** a API de execuções aceita no máximo `limit=50`. Ações de pacote podem não aparecer no filtro `name`. Para eventos, a aba **Debug Tracing** do registro no Developer Console é a fonte mais confiável.
- **Eventos:** o registro é feito **na tela do Developer Console** (Add event → provedor do Commerce → evento → Runtime action). O Admin do Commerce precisa estar conectado ao workspace e ter a assinatura do evento com os campos.

## 5. Auth0

- **Site:** aplicação do tipo **Single Page Application** (PKCE). As Callback URLs precisam ser **explícitas**, por ambiente, por exemplo `…/loja/entrar`. O mesmo vale para Logout URLs e Web Origins.
- **Validação do ID token** na ação, só com o `crypto` do Node: RS256 pelo JWKS do tenant, `iss`, `aud`, `exp` e **`email_verified`**. O e-mail verificado é o que evita alguém ficar com a conta da loja de outra pessoa. Para demos, há a chave `SSO_REQUIRE_VERIFIED_EMAIL=false`, com esse risco.
- **ALM:** aplicação **Regular Web Application**, com o addon **SAML2 Web App** configurado com Callback `https://learningmanager.adobe.com/saml/SSO` e um JSON com `audience`, `nameIdentifierFormat` emailAddress e `nameIdentifierProbes` com o claim de e-mail.
  - **URL do IdP:** `https://<tenant>/samlp/<client_id>`.
  - **Metadados:** `https://<tenant>/samlp/metadata/<client_id>`.
  - O botão **Debug** do addon mostra o NameID enviado.
- **Keycloak (Cloud-IAM)** era a primeira opção, por ser o mesmo tipo do Amei do Sebrae, mas o cadastro falhou. O Auth0 resolveu.

## 6. Site (EDS) e demais detalhes

- **Páginas em `/loja/*`:** `entrar`, `cadastro`, `esqueci-senha`, `nova-senha`, `conta`, `conta/pedido`, `checkout`.
  - Foram criadas no Document Authoring por `POST https://admin.da.live/source/{org}/{repo}/{caminho}.html` e pré-visualizadas por `POST admin.hlx.page/preview/...`. Isso exige a permissão do assistente para usar as credenciais Adobe.
  - Marque essas páginas com `Robots: noindex`.
- **Universal Editor:** nos blocos da área logada, quando `IS_UE`, mostre uma mensagem em vez de redirecionar para o login. Senão a página não abre no editor.
- **Checkout expresso** (carrinho virtual com o pagamento `free` disponível): o cliente vê só os dados e o botão de confirmar. Na confirmação e na página do pedido, esconda os dados de endereço e pagamento.
- **"Meus cursos":** a conexão com o ALM é feita **ao chegar** na página, uma vez por sessão do navegador. Assim o primeiro clique já abre o player.
- **Configuração do site (`config.json`):** `alm-my-courses-url`, `alm-connect-url`, `alm-client-id`, `alm-base-url`, `alm-sso-idp-url`, `sso-domain`, `sso-client-id` e `sso-login-url`. São valores públicos.

## 7. Processo (o que funcionou com o cliente)

- **Segredos:** nunca entram na conversa. Ficam só no `.env` e no `workspace.json`, ambos no `.gitignore`. Os scripts de diagnóstico (`check`, `sso-check`, `logs`, `alm-sso-urls`) **não imprimem chaves**, então a saída pode ser compartilhada.
- **Comandos na máquina do cliente:** quando eles precisam de login Adobe ou de credenciais (deploy, refresh token), entregue o **`PASSO-A-PASSO.md` completo** para a IA de código do cliente executar.
- **Duas IAs na mesma branch:** antes de qualquer merge ou deploy, rode `git fetch` e confira o que a outra empurrou. A outra IA chegou a trabalhar numa branch local e numa cópia de trabalho sem commit, e a conversa ficou confusa até alinharmos as versões.
- **Teste em camadas:**
  1. testes unitários com `fetch` simulado;
  2. empacotamento;
  3. Playwright no preview com respostas simuladas;
  4. teste real contra o Commerce (pela API pública);
  5. teste do cliente.

## 8. Para começar um projeto parecido

1. Confirme as **permissões** logo no início, porque são elas que travam o projeto:
   - Developer do Commerce no Admin Console (para o `exchangeExternalCustomerToken`);
   - Integration Admin do ALM;
   - pedido da *learner impersonation* à Adobe (demora);
   - acesso ao Developer Console com Runtime.
2. Defina o provedor de identidade cedo: o do cliente (Keycloak, Entra, Okta) ou o Auth0 para a demo.
3. Copie `alm-enrollment/` (ações, testes e scripts), `blocks/commerce-*`, `blocks/alm-courses` e `scripts/{commerce,sso,commerce-order,commerce-account-labels}.js`, e ajuste os valores do `config.json` e do `.env.example`.
4. Siga `alm-enrollment/PASSO-A-PASSO.md` (partes A a G).
