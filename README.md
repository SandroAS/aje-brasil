# Portal AJE-Brasil

Portal público e painel administrativo da **Associação Jurídico-Espírita do Brasil**.

- **Portal público:** feed de notícias, eventos e palestras; acervo de orientações jurídicas à luz da Doutrina Espírita (legislação comentada, perguntas e respostas, estudos, vídeos e documentos); mapa das representações estaduais, com quem representa cada estado hoje, quem já representou e quem vai assumir; mini currículo de cada pessoa e os canais de contato.
- **Área restrita:** cadastro **somente por convite** enviado pelo `SUPER_ADMIN`; gestão de publicações, acervo, pessoas e mandatos, contatos dos estados e textos institucionais.

![Página inicial](docs/screenshots/home-hero.png)

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Prints](#prints)
3. [Arquitetura](#arquitetura)
4. [Decisões técnicas](#decisões-técnicas)
5. [Modelo de dados](#modelo-de-dados)
6. [Perfis e permissões](#perfis-e-permissões)
7. [Fluxo de convite](#fluxo-de-convite)
8. [API](#api)
9. [Rodando localmente](#rodando-localmente)
10. [Deploy na Digital Ocean](#deploy-na-digital-ocean)
11. [Operação: backups, atualizações e logs](#operação)
12. [Variáveis de ambiente](#variáveis-de-ambiente)
13. [Estrutura do repositório](#estrutura-do-repositório)
14. [Próximos passos sugeridos](#próximos-passos-sugeridos)

---

## Funcionalidades

### Portal público

| Área | O que tem |
|---|---|
| **Início** | Destaques do feed, próximos eventos, atalhos do acervo, busca e um mapa do Brasil interativo (cartograma), onde os estados com representação ativa aparecem em dourado |
| **Notícias** (`/noticias`) | Feed com filtros por tipo (notícia, evento, palestra, artigo, comunicado) e por estado. Cada publicação pode ter capa, vídeo (YouTube/Vimeo embutido), data e local de evento |
| **Acervo** (`/acervo`) | Base de conhecimento separada do feed, com **busca full-text em português** (Postgres `tsvector`), filtros por tipo, tema e palavra-chave, referência legal (ex.: *Lei nº 9.434/1997*), arquivos anexos (PDF etc.) e conteúdos relacionados |
| **Representações** (`/estados`) | Os 27 estados mais a Diretoria Nacional, filtráveis por região. A página de cada estado mostra a **representação atual** (com mini currículo e contatos), a **próxima gestão**, uma **linha do tempo de quem já representou**, os canais de contato do estado e as publicações regionais |
| **Perfil** (`/pessoas/:slug`) | Mini currículo, contatos (se a pessoa autorizar), trajetória de mandatos e publicações de autoria dela |
| **Sobre** (`/sobre`) | Texto institucional editável pelo painel |

### Painel (`/painel`)

| Tela | Quem acessa | O que faz |
|---|---|---|
| Visão geral | todos | KPIs, atividade recente, rascunhos, convites pendentes, estados sem representação |
| Publicações | todos (representante vê só as próprias) | CRUD com editor Markdown (barra de ferramentas, upload de imagem, pré-visualização), rascunho ou publicado |
| Acervo | admin+ | CRUD de conteúdos, temas (categorias), tags, anexos |
| Pessoas e mandatos | admin+ | Perfis (com ou sem login) e mandatos com início e fim, sejam passados, atuais ou futuros |
| Estados | admin+ / representante do estado | Contatos e texto "sobre" de cada representação |
| Usuários e convites | super admin | Enviar, reenviar e cancelar convites; alterar perfil de acesso; desativar usuários |
| Institucional | admin+ | Título da home, missão, página Sobre, redes oficiais |
| Meu perfil | todos | Foto, mini currículo, contatos, privacidade, troca de senha |

---

## Prints

> Prints gerados com a carga de demonstração (`SEED_DEMO=true`). **Pessoas, contatos e textos são fictícios.**

### Portal público

| | |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Mapa com hover](docs/screenshots/home-hero.png) |
| **Home** (página inteira) | **Mapa interativo**: hover mostra quem representa o estado |
| ![Notícias](docs/screenshots/noticias.png) | ![Notícia](docs/screenshots/noticia-detalhe.png) |
| **Feed** com filtros | **Publicação** (evento com data e local) |
| ![Acervo](docs/screenshots/acervo.png) | ![Acervo detalhe](docs/screenshots/acervo-detalhe.png) |
| **Acervo** com busca e filtros | **Conteúdo do acervo** com referência legal |
| ![Estados](docs/screenshots/estados.png) | ![Estado](docs/screenshots/estado-sp.png) |
| **Representações** | **Página do estado**: atual, histórico e contatos |
| ![Pessoa](docs/screenshots/pessoa.png) | ![Mobile](docs/screenshots/mobile-home.png) |
| **Perfil / mini currículo** | **Responsivo** (mobile) |

### Área restrita

| | |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/painel-dashboard.png) |
| **Login** | **Visão geral** |
| ![Publicações](docs/screenshots/painel-publicacoes.png) | ![Editor](docs/screenshots/painel-editor.png) |
| **Publicações** | **Editor** Markdown com upload |
| ![Pessoas](docs/screenshots/painel-pessoas.png) | ![Pessoa e mandatos](docs/screenshots/painel-pessoa.png) |
| **Pessoas** | **Perfil e mandatos** (atual, encerrado, futuro) |
| ![Convite](docs/screenshots/painel-convite.png) | ![Link do convite](docs/screenshots/painel-convite-link.png) |
| **Enviar convite** já com mandato | **Convite gerado** (e-mail + link copiável) |
| ![Aceite](docs/screenshots/convite-aceite.png) | ![Boas-vindas](docs/screenshots/painel-perfil-boasvindas.png) |
| **Aceite do convite** | **Primeiro acesso**: completar o perfil |

---

## Arquitetura

```
                    Internet (HTTPS 443 / HTTP 80)
                               │
                    ┌──────────▼──────────┐
                    │  web · Caddy 2      │  TLS automático (Let's Encrypt),
                    │  SPA React (estático)│  gzip/zstd, headers de segurança
                    └───┬────────────┬────┘
              /api/*,   │            │  /*  → index.html (SPA)
              /uploads/*│            │  /assets/* → cache imutável 1 ano
                    ┌───▼──────────┐ │
                    │ api · Rust   │ │
                    │ Axum + SQLx  │ │
                    └───┬──────┬───┘
                        │      └──────────► volume `uploads` (arquivos enviados)
                    ┌───▼────────────┐
                    │ db · Postgres 17│ ◄── volume `pgdata`
                    └────────────────┘
```

São três containers orquestrados por **Docker Compose** num único Droplet. O navegador fala só com o Caddy, então frontend e API ficam na **mesma origem**. Isso dispensa CORS e permite cookie `SameSite=Lax`.

### Backend (`backend/`)

```
src/
├── main.rs          # bootstrap: config, pool, migrations, seed, rotas, shutdown gracioso
├── config.rs        # leitura de variáveis de ambiente
├── error.rs         # AppError → resposta JSON {error} com status HTTP correto
├── auth.rs          # Role, extractor AuthUser, Argon2, sessões e cookies
├── mail.rs          # SMTP (lettre) + template HTML do convite
├── seed.rs          # 27 UFs + Nacional, temas, textos iniciais, SUPER_ADMIN e demo
├── util.rs          # tokens, sha256, slugs únicos, paginação
└── routes/          # um módulo por domínio, cada um com public() e admin()
    ├── site.rs      # /site, /home, /admin/dashboard
    ├── account.rs   # login, logout, me, troca de senha
    ├── posts.rs     # feed
    ├── library.rs   # acervo + temas + tags
    ├── states.rs    # estados e representações
    ├── people.rs    # pessoas, mandatos, meu perfil
    ├── users.rs     # usuários e convites
    └── uploads.rs   # upload multipart
migrations/          # SQL versionado, aplicado no boot (sqlx::migrate!)
```

### Frontend (`frontend/`)

```
src/
├── main.tsx                 # rotas (React Router) + React Query; painel com lazy-load
├── index.css                # tema Tailwind v4 (cores, fontes, componentes base)
├── lib/                     # api.ts (cliente + tipos), auth.tsx, format.ts
├── components/              # ui.tsx (design system), content.tsx, Layout, BrazilMap
└── pages/
    ├── public/              # Home, News, Library, States, Person, About, Auth, NotFound
    └── admin/               # Layout, Dashboard, Posts, LibraryAdmin, People, Users, Misc, editors
```

---

## Decisões técnicas

| Decisão | Escolha | Por quê |
|---|---|---|
| Linguagem do backend | **Rust** | Pedido do projeto, e encaixa bem aqui: binário único de ~15 MB, uso de memória muito baixo (roda folgado no Droplet mais barato), sem runtime para manter e com segurança de tipos de ponta a ponta |
| Framework HTTP | **Axum 0.8** (Tokio/Tower) | É o padrão de fato do ecossistema, ergonômico, com extractors tipados (o `AuthUser` vira parâmetro do handler) e middlewares Tower (compressão, trace) |
| Acesso a dados | **SQLx** com SQL escrito à mão | SQL explícito e revisável, sem ORM. Usa queries em runtime (não as macros `query!`), para o build não depender de um banco no ar, o que simplifica o CI e o Docker. Filtros dinâmicos com `QueryBuilder` e parâmetros sempre vinculados (sem SQL injection) |
| Banco | **PostgreSQL 17** | Relacional (pessoas ↔ mandatos ↔ estados), **busca full-text em português** nativa (`to_tsvector('portuguese')` + índice GIN, sem Elasticsearch), `TEXT[]` para tags e `JSONB` para configurações |
| Migrations | `sqlx::migrate!` embutido no binário | O deploy é só subir o container; o schema se atualiza sozinho no boot |
| Autenticação | **Sessão opaca em cookie `httpOnly`** (não JWT) | O token aleatório de 256 bits fica no cookie e só o hash SHA-256 vai para o banco. Logout e desativação de usuário revogam **imediatamente** (com JWT não daria), e o token fica inacessível ao JavaScript (protege contra XSS) |
| Senhas | **Argon2id** (`argon2` crate), em `spawn_blocking` | Recomendação atual da OWASP; o hash roda fora do event loop. No login com e-mail inexistente o backend também calcula um hash, para o tempo de resposta não revelar quem tem conta |
| CSRF | `SameSite=Lax` + API só JSON | O cookie não vai em POSTs cross-site; formulários de outros domínios não conseguem gerar `application/json` |
| Cadastro | **Somente por convite** | Requisito do projeto. O token do convite também é guardado só como hash, expira (7 dias por padrão), é de uso único (com `SELECT … FOR UPDATE` na transação) e pode ser revogado ou reenviado |
| Pessoa ≠ Usuário | Tabelas separadas `people` e `users` | Ex-representantes e futuros representantes precisam aparecer no portal **sem** ter login. Quando alguém recebe convite, o perfil pode ser vinculado a uma pessoa já cadastrada |
| Mandatos com datas | `mandates(start_date, end_date)` | "Atual", "passado" e "futuro" são **calculados pela data**, sem flag manual. Um mandato cadastrado com início em 2027 aparece como "Próxima gestão" e vira "atual" sozinho no dia certo |
| Diretoria Nacional | UF especial `BR` | Reaproveita toda a estrutura de estados e mandatos, sem tabelas paralelas |
| Conteúdo rico | **Markdown** | Simples de editar, seguro (o `react-markdown` não renderiza HTML cru, o que evita XSS), portável e bom para versionar. O editor tem barra de ferramentas e pré-visualização, então ninguém precisa saber Markdown |
| Feed × Acervo | Tabelas e telas separadas | São naturezas diferentes: o feed é cronológico (novidades); o acervo é consulta (busca, temas, referência legal, anexos) |
| Uploads | Disco local (volume Docker), extensões em whitelist | Basta para o volume esperado. SVG e HTML ficam de fora (vetor de XSS). Para crescer, troca-se por DigitalOcean Spaces (S3) mexendo só em `uploads.rs` |
| E-mail | SMTP via `lettre` (rustls), **opcional** | Funciona com qualquer provedor (Brevo, SendGrid, SES, Gmail Workspace). Sem SMTP o sistema continua funcionando: o painel mostra o link do convite para copiar e mandar por WhatsApp |
| Frontend | **React 19 + Vite + TypeScript** | Pedido do projeto; ecossistema maduro e build rápido |
| Estado do servidor | **TanStack Query** | Cache, revalidação e estados de loading e erro sem boilerplate |
| Estilo | **Tailwind CSS v4** + tema próprio | Design system com tokens (azul `ink`, dourado `gold`, papel `paper`) em `index.css`. Tipografia **Fraunces** (serifada, institucional) + **Inter** (texto), auto-hospedadas via `@fontsource`, sem Google Fonts (LGPD e performance) |
| Mapa do Brasil | Cartograma em grade (CSS grid) | Leve, acessível (cada estado é um `<button>`), responsivo e sem dependência de biblioteca de mapas |
| Code splitting | Painel em `lazy()` | Quem visita o portal não baixa o código administrativo |
| Servidor web | **Caddy 2** | HTTPS automático (emite e renova o certificado sozinho), HTTP/3, compressão e uma configuração de 30 linhas |
| Infra | **Docker Compose num Droplet** | Volume de acesso baixo não justifica Kubernetes nem App Platform. Custa cerca de US$ 6–12/mês, e o backup é um script |
| Busca | `websearch_to_tsquery` + `ILIKE` de fallback + ranking | Aceita linguagem natural ("doação de órgãos", `"frase exata"`, `-excluir`) e acha também trechos de título |

### Segurança, resumida

- Senhas com Argon2id; sessões revogáveis; cookie `httpOnly`, `SameSite=Lax`, `Secure` em produção.
- Tokens de sessão e de convite guardados **só como hash** (um vazamento do banco não dá acesso).
- Autorização checada no backend em **todo** handler (`user.require(Role::Admin)`); o frontend só esconde menus.
- Representante edita só as próprias publicações, o próprio perfil e o contato do estado onde tem mandato **vigente**.
- Contatos pessoais só aparecem publicamente com `show_contact = true` (o filtro é feito no SQL).
- Headers `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy` no Caddy.
- Uploads com whitelist de extensão e nome aleatório (UUID); limite de tamanho configurável.
- Container da API roda como usuário não-root.

---

## Modelo de dados

```
states (uf PK: AC…TO + BR)          people ─────────────┐
  contatos, cidade, sobre            nome, foto, título, │ 1
        ▲ 1                          mini currículo,     │
        │                            contatos, show_contact
        │ N                                  ▲ 1         │
mandates ───────────────────────────────────┘           │ 0..1
  person_id, state_uf, cargo,                   users ───┘
  start_date, end_date (NULL = vigente)           email, password_hash (argon2),
                                                  role, active
posts (feed)              library_items (acervo)      │
  kind, status,             kind, category_id,     sessions (token_hash, expires_at)
  state_uf?, author_id,     legal_reference, tags[],  invites (token_hash, role, person_id?,
  event_at, video_url,      file_url, video_url,              state_uf?, mandate_title?,
  search tsvector           search tsvector                   expires/accepted/revoked)
                          categories (temas)
site_settings (JSONB)     uploads (metadados)
```

O schema completo está em [`backend/migrations/0001_init.sql`](backend/migrations/0001_init.sql).

---

## Perfis e permissões

| Ação | MEMBER (representante) | ADMIN | SUPER_ADMIN |
|---|:-:|:-:|:-:|
| Editar o próprio perfil e senha | ✅ | ✅ | ✅ |
| Criar e editar **as próprias** publicações | ✅ | ✅ | ✅ |
| Editar publicações de outros | — | ✅ | ✅ |
| Editar contatos do estado | só onde tem mandato vigente | ✅ todos | ✅ todos |
| Acervo, temas | — | ✅ | ✅ |
| Pessoas e mandatos | — | ✅ | ✅ |
| Textos institucionais | — | ✅ | ✅ |
| Convites, usuários e perfis de acesso | — | — | ✅ |

O primeiro `SUPER_ADMIN` é criado no boot a partir de `SUPERADMIN_EMAIL` e `SUPERADMIN_PASSWORD`, **apenas se não existir nenhum usuário**.

---

## Fluxo de convite

1. O SUPER_ADMIN abre **Usuários e convites → Enviar convite** e informa o e-mail, o perfil de acesso e, se quiser:
   - **vincular a uma pessoa já cadastrada** (por exemplo, uma ex-representante que volta a assumir);
   - **iniciar um mandato** (estado + cargo), que começa automaticamente no dia do aceite;
   - uma mensagem pessoal.
2. O sistema gera um token de 256 bits, guarda só o hash e:
   - com SMTP configurado, envia um e-mail HTML;
   - **sempre** mostra o link no painel para copiar (WhatsApp etc.).
3. A pessoa abre `/convite/<token>`, confirma o nome e define uma senha.
4. Numa única transação o sistema cria o perfil (ou usa o vinculado), o usuário e o mandato, marca o convite como usado e já abre a sessão em **Meu perfil**, com uma mensagem de boas-vindas.
5. Um convite pode ser **reenviado** (novo token, prazo renovado) ou **cancelado**. Um novo convite para o mesmo e-mail cancela o anterior.

---

## API

Todas as rotas ficam sob `/api`. As respostas de erro têm o formato `{"error": "mensagem"}`.

<details>
<summary><b>Públicas</b></summary>

| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | healthcheck |
| GET | `/site` | textos institucionais |
| GET | `/home` | destaques, eventos, acervo e estatísticas |
| GET | `/posts?q&kind&state&upcoming&page&per_page` | feed publicado |
| GET | `/posts/{slug}` | publicação |
| GET | `/library?q&kind&category&tag&page&per_page` | acervo publicado (busca full-text) |
| GET | `/library/{slug}` | item + relacionados |
| GET | `/library/categories` · `/library/tags` | temas (com contagem) e tags |
| GET | `/states` | estados + representantes atuais |
| GET | `/states/{uf}` | estado: atual, passado, futuro, publicações |
| GET | `/people/{slug}` | perfil público + mandatos + publicações |
| POST | `/auth/login` · `/auth/logout` | sessão |
| GET | `/auth/me` | usuário logado |
| GET | `/invites/{token}` | valida o convite |
| POST | `/invites/{token}/accept` | `{full_name, password}`: cria a conta e loga |
</details>

<details>
<summary><b>Autenticadas</b> (<code>/api/admin/*</code>)</summary>

| Método | Rota | Perfil mínimo |
|---|---|---|
| GET | `/dashboard` | MEMBER |
| GET/POST | `/posts` · GET/PUT/DELETE `/posts/{id}` | MEMBER (próprias) |
| GET/POST | `/library` · GET/PUT/DELETE `/library/{id}` | ADMIN |
| POST | `/categories` · PUT/DELETE `/categories/{id}` | ADMIN |
| PUT | `/states/{uf}` | ADMIN, ou MEMBER com mandato vigente |
| GET/POST | `/people` · GET/PUT/DELETE `/people/{id}` | ADMIN |
| POST | `/mandates` · PUT/DELETE `/mandates/{id}` | ADMIN |
| GET/PUT | `/me/profile` · PUT `/me/password` | MEMBER |
| PUT | `/site` | ADMIN |
| POST | `/uploads` (multipart, campo `file`) | MEMBER |
| GET | `/users` · PUT `/users/{id}` `{role?, active?}` | SUPER_ADMIN |
| GET/POST | `/invites` · DELETE `/invites/{id}` · POST `/invites/{id}/resend` | SUPER_ADMIN |
</details>

---

## Rodando localmente

### Opção A: tudo no Docker (mais simples)

Pré-requisito: Docker Desktop.

```bash
cp .env.example .env
# edite .env: POSTGRES_PASSWORD, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD
# para ver o portal populado com dados fictícios: SEED_DEMO=true
docker compose up -d --build
```

Acesse `http://localhost` (ou a porta definida em `HTTP_PORT`) e entre em `/entrar` com o SUPER_ADMIN do `.env`.

> O primeiro build do Rust leva alguns minutos (compila as dependências); os seguintes usam cache.

### Opção B: desenvolvimento com hot reload

Pré-requisitos: Rust (`rustup`), Node 22+ e um Postgres (pode ser só o do compose).

```bash
# 1. banco
docker compose up -d db
#    exponha a porta 5432 do serviço db (ports: ["5432:5432"]) ou use um Postgres local

# 2. API (porta 8080)
cd backend
cat > .env <<'EOF'
DATABASE_URL=postgres://aje:troque-esta-senha@localhost:5432/aje
PUBLIC_URL=http://localhost:5173
SUPERADMIN_EMAIL=admin@exemplo.org
SUPERADMIN_PASSWORD=admin-local-123
SEED_DEMO=true
EOF
cargo run

# 3. frontend (porta 5173, com proxy de /api e /uploads para :8080)
cd ../frontend
npm install
npm run dev
```

Comandos úteis:

```bash
cd backend  && cargo check && cargo clippy
cd frontend && npm run typecheck && npm run build
```

---

## Deploy na Digital Ocean

Recomendação: **Droplet Basic de 1 GB/1 vCPU (~US$ 6/mês)** já atende; com 2 GB (~US$ 12/mês) sobra folga para o build. Ubuntu 24.04.

1. **Crie o Droplet** com a imagem *Docker on Ubuntu* do Marketplace (já vem com Docker e Compose) e adicione sua chave SSH.
2. **Aponte o DNS:** um registro `A` de `ajebrasil.org.br` (e `www`, se quiser) para o IP do Droplet.
3. **Firewall** (Cloud Firewall da DO ou `ufw`): libere apenas as portas 22, 80 e 443.
4. **No servidor:**
   ```bash
   git clone <repo> /opt/aje-brasil && cd /opt/aje-brasil
   cp .env.example .env && nano .env
   ```
   ```dotenv
   SITE_ADDRESS=ajebrasil.org.br
   PUBLIC_URL=https://ajebrasil.org.br
   POSTGRES_PASSWORD=<senha longa aleatória>
   SUPERADMIN_EMAIL=<e-mail do responsável>
   SUPERADMIN_PASSWORD=<senha forte, troque após o 1º login>
   SMTP_HOST=smtp-relay.brevo.com   # opcional
   SMTP_PORT=587
   SMTP_USER=...
   SMTP_PASS=...
   SMTP_FROM=AJE-Brasil <nao-responda@ajebrasil.org.br>
   ```
   ```bash
   docker compose up -d --build
   docker compose logs -f api   # aguarde "AJE-Brasil API ouvindo"
   ```
5. Acesse `https://ajebrasil.org.br`: o Caddy emite o certificado no primeiro acesso.
6. Entre com o SUPER_ADMIN, **troque a senha** em *Meu perfil*, preencha **Institucional** e comece a convidar os representantes.

> **Dica:** num Droplet de 1 GB, ative um swap de 2 GB antes do primeiro build do Rust (`fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`). Outra opção é buildar as imagens no CI, enviar para o DigitalOcean Container Registry e no Droplet só fazer `docker compose pull`.

### E-mail transacional

Qualquer SMTP serve. Opções com plano gratuito: **Brevo** (300/dia), **SendGrid**, **Amazon SES**. Configure SPF e DKIM do domínio no provedor para os convites não caírem no spam.

---

## Operação

```bash
# atualizar para a última versão
git pull && docker compose up -d --build

# logs
docker compose logs -f api
docker compose logs -f web

# backup manual (banco + uploads) em /var/backups/aje
./deploy/backup.sh

# backup diário às 3h (crontab -e)
0 3 * * * /opt/aje-brasil/deploy/backup.sh >> /var/log/aje-backup.log 2>&1

# restaurar o banco
docker compose exec -T db pg_restore -U aje -d aje --clean < /var/backups/aje/db-AAAAMMDD-HHMMSS.dump

# acessar o banco
docker compose exec db psql -U aje
```

Sugestão: ative também os **Backups semanais do Droplet** na DO (+20% do valor) como segunda camada.

---

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `SITE_ADDRESS` | `:80` | Domínio para o Caddy (ativa HTTPS automático) |
| `PUBLIC_URL` | `http://localhost:5173` | URL pública, usada nos links de convite e para decidir o cookie `Secure` |
| `POSTGRES_PASSWORD` | — | Senha do banco (obrigatória no compose) |
| `DATABASE_URL` | montada pelo compose | Conexão Postgres |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` / `SUPERADMIN_NAME` | — | SUPER_ADMIN inicial (só quando não há usuários) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | — / 587 | E-mail. Porta 465 usa TLS implícito; as outras, STARTTLS |
| `SESSION_DAYS` | `14` | Duração da sessão |
| `INVITE_DAYS` | `7` | Validade do convite |
| `MAX_UPLOAD_MB` | `50` | Tamanho máximo de upload |
| `COOKIE_SECURE` | `true` se `PUBLIC_URL` for https | Força o cookie `Secure` |
| `UPLOAD_DIR` | `/data/uploads` | Pasta dos arquivos enviados |
| `SEED_DEMO` | `false` | Popula dados **fictícios** de demonstração (só se não houver publicações) |
| `HTTP_PORT` / `HTTPS_PORT` | `80` / `443` | Portas publicadas pelo compose |
| `RUST_LOG` | `aje_api=info,tower_http=info` | Nível de log |

---

## Estrutura do repositório

```
aje-brasil/
├── backend/            # API Rust (Axum + SQLx)
│   ├── migrations/
│   ├── src/
│   └── Dockerfile
├── frontend/           # SPA React + Caddyfile
│   ├── src/
│   ├── Caddyfile
│   └── Dockerfile
├── deploy/backup.sh
├── docs/screenshots/   # prints usados neste README
├── docker-compose.yml
└── .env.example
```

---

## Próximos passos sugeridos

- **Formulário "Fale com a AJE do seu estado"**, com envio por e-mail ao representante e proteção anti-spam (hCaptcha/Turnstile).
- **Recuperação de senha por e-mail** (hoje o SUPER_ADMIN pode reenviar um convite ou o usuário troca a senha no perfil).
- **Rate limiting** no login (ex.: `tower_governor`).
- **Uploads no DigitalOcean Spaces** com CDN, se o volume de arquivos crescer.
- **SEO:** sitemap.xml, Open Graph por publicação (pré-renderização ou rota de meta tags no backend).
- **Newsletter** com as novidades do feed.
- **Testes automatizados** de integração da API (com `sqlx::test`) e E2E do frontend (Playwright), rodando num CI do GitHub Actions que também publique as imagens no registry.
