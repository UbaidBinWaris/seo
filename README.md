# SEO Studio

A private, self-hosted dashboard for your website's SEO, AEO (answer engine optimization) and GEO (generative engine optimization).

| Section | What it does | Needs |
|---|---|---|
| **Overview** | One page with clicks, visits, AI traffic, quick wins, and site health | Google (optional) |
| **Performance** | Google searches, clicks and rankings; visits by channel; visits from ChatGPT, Perplexity, Gemini and others; pages losing clicks; pages competing for the same search | Google |
| **Keywords** | Keyword ideas from Google and DuckDuckGo suggestions, Bing search counts and trends, search intent, your real Google position and clicks for each tracked keyword, AI topic grouping | Nothing (Bing key and Google add data; OpenAI for grouping) |
| **Competitors** | Finds who AI assistants cite or recommend instead of you, reads their pages to see which searches each one targets, and shows the topics you don't cover | OpenAI (a fraction of a cent per scan) |
| **Site audit** | Crawls up to 50 pages for SEO problems, checks which AI bots robots.txt blocks, sitemap, llms.txt, phone speed | Nothing (PageSpeed key optional) |
| **Content** | Rewrites a page for Google and AI answers, with title, description, FAQ and FAQ structured data, ready to copy | OpenAI |
| **AI visibility** | Asks an AI assistant (with live web search) your customers' questions and checks if it mentions or links to you | OpenAI |
| **IndexNow** (in Settings) | Tells Bing and the other IndexNow search engines the moment your pages change, so they reach Bing, Copilot and ChatGPT search sooner | Nothing |

Nothing is ever published to your site automatically. Drafts are copied and pasted by you.

## Requirements

- Node.js 20.9 or newer
- Docker (for the PostgreSQL database), or any PostgreSQL 14+ server

## Quick start

```bash
npm install
cp .env.example .env        # then fill in APP_PASSWORD and SESSION_SECRET (see the comments)
npm run db:up               # starts PostgreSQL on 127.0.0.1:5434
npm run db:deploy           # creates the tables
npm run dev                 # http://localhost:3000
```

Log in with the `APP_PASSWORD` from `.env`, then add your website.

If your npm version blocks dependency install scripts and the app says the Prisma client is missing, run `npx prisma generate` once.

## Connecting services

Open **Setup** in the app. It shows what is connected and has a step-by-step guide for each service:

1. **OpenAI API key**: rewrites, topic grouping and AI visibility checks.
2. **Google service account** (free): Search Console and Google Analytics 4 data. Save the JSON key as `secrets/google-service-account.json` and add the account's email as a user in both Google products.
3. **Bing Webmaster Tools API key** (free): monthly search counts and trends for keyword ideas. At bing.com/webmasters, add your site, then Settings → API access → API Key. Set it as `BING_WEBMASTER_API_KEY`.
4. **PageSpeed Insights key** (optional, free).

After editing `.env`, restart the app.

## Suggested routine

1. **Once:** run a Site audit and fix the errors. Make sure search and AI bots aren't blocked.
2. **Once:** research keywords for your main products or services and track the best ones (highest score first).
3. **Weekly:** check Performance for "Push up" and "Fix title" opportunities, rewrite those pages in Content, and publish them yourself.
4. **Weekly or monthly:** check rankings and run the AI visibility check to see whether your changes worked.

## Costs

OpenAI is the only paid service, and only the features that use it cost anything. **Setup → OpenAI usage this month** shows what the tool has used.

- Free: keyword ideas (Google and DuckDuckGo suggestions), search counts (Bing Webmaster Tools), rankings and clicks (Search Console), site audits and IndexNow.
- OpenAI: a rewrite costs a few cents, a competitor scan a fraction of a cent, an AI visibility run a few cents per question.
- Research results are saved, so reopening them costs nothing.
- Bing search counts are real but small (Bing sees roughly a tenth of Google's searches): use them to compare keywords. Keyword difficulty and cost per click have no free source, so the tool doesn't show them.

## Scheduled checks (optional)

Set `CRON_SECRET` in `.env`, then have any scheduler call:

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-TOOL-ADDRESS/api/cron?task=all"
```

`task` can be `all`, `rank-check` or `ai-visibility`. Each site with tracked keywords or questions gets a background job. Rank checks read Search Console, so they only run for sites with a Search Console property set.

## Deploying to a server

`deploy/` runs SEO Studio with Docker: PostgreSQL, the app, and a small Caddy "edge" that handles HTTPS. It's set up for the current server, where HAProxy owns port 443 and passes connections through by hostname.

```
~/seo-studio/app/       the code (replaced on every deploy)
~/seo-studio/secrets/   one file per secret: folder mode 700, files mode 600
```

**First time**

1. `deploy/deploy.sh` (from your computer): copies the code, creates random secrets on the server, builds and starts the app.
2. `deploy/push-secret.sh OPENAI_API_KEY`: copies your key from `.env` to the server without printing it.
3. `sudo bash ~/seo-studio/app/deploy/server-root-setup.sh` (on the server, once): routes the address to the app, redirects http to https, and starts the edge, which gets the HTTPS certificate.
4. Your login password: `ssh scanova cat seo-studio/secrets/app_password`

**Updates:** run `deploy/deploy.sh` again. The database and certificates are kept.

**Secrets on the server** (`~/seo-studio/secrets/`)

| File | Holds |
|---|---|
| `app_password` | Login password (generated; replace it with your own if you like) |
| `session_secret`, `cron_secret`, `postgres_password` | Generated; you never need to type them |
| `openai_api_key` | Copied with `push-secret.sh` |
| `bing_webmaster_api_key`, `pagespeed_api_key` | Optional, also with `push-secret.sh` |
| `google-service-account.json` | Optional Google key: `scp key.json scanova:seo-studio/secrets/google-service-account.json` |

After changing a secret, restart the app: `ssh scanova 'cd seo-studio/app && docker compose -f deploy/compose.yaml restart app'`.

How they stay private:

- They are never in git, the Docker image, build arguments, or the compose file. The containers read them from the secrets folder at start-up (`deploy/docker-entrypoint.sh`), so `docker inspect` doesn't show them either.
- `.dockerignore` and `deploy.sh` both filter out `.env`, `secrets/` and service-account files.
- Only values the app uses are copied to the server.
- The app and database have no ports on the host. The edge listens on `127.0.0.1` only, behind HAProxy.
- Logins are limited to 10 wrong passwords per visitor address every 15 minutes.

**Other hosts:** `npm run build && npm run db:deploy && npm start` works anywhere with Node.js and PostgreSQL. Put it behind HTTPS; the login cookie is marked secure when the proxy sends `X-Forwarded-Proto: https`.

- Background jobs (audits, rank checks, AI checks) run inside the Node.js process. Use a long-running server (a VPS, Railway, Render, Docker), not a serverless host that stops the process after each request.
- The app sends `noindex` headers and a robots.txt that blocks everything, so the dashboard itself never appears in search results.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run db:up` | Start the PostgreSQL container |
| `npm run db:migrate` | Create a migration after changing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply migrations |
| `npm run db:studio` | Browse the database |

## Project layout

```
src/app/            Pages (one folder per section) and the /api/cron route
src/actions/        Server actions called by the pages
src/components/     UI: ui/ primitives, shared/ building blocks, features/ forms and tables
src/lib/integrations/  OpenAI, Google, Bing, IndexNow, search suggestions and PageSpeed clients
src/lib/seo/        Pure SEO logic: HTML checks, robots.txt, AI answer analysis, intent, keyword gaps, Search Console insights, scoring
src/lib/tasks/      Background jobs: audit, rank check, AI visibility
prisma/             Database schema and migrations
```

## Security notes

- One password protects everything. Pick a long one.
- `.env`, `secrets/` and service-account JSON files are git-ignored. Never commit them.
- The rewrite feature only fetches pages on your own website's domain.
- AI-written drafts are shown with raw HTML escaped and unsafe links removed.
