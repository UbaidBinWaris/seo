# SEO Studio

A private, self-hosted dashboard for your website's SEO, AEO (answer engine optimization) and GEO (generative engine optimization).

| Section | What it does | Needs |
|---|---|---|
| **Overview** | One page with clicks, visits, AI traffic, quick wins, and site health | Google (optional) |
| **Performance** | Google searches, clicks and rankings; visits by channel; visits from ChatGPT, Perplexity, Gemini and others | Google |
| **Keywords** | Keyword ideas with volume and difficulty, rank tracking, AI Overview and featured snippet detection, AI topic grouping | DataForSEO, OpenAI |
| **Competitors** | Finds who you compete with, their top keywords, and the keywords they get that you don't | DataForSEO |
| **Site audit** | Crawls up to 50 pages for SEO problems, checks which AI bots robots.txt blocks, sitemap, llms.txt, phone speed | Nothing (PageSpeed key optional) |
| **Content** | Rewrites a page for Google and AI answers, with title, description, FAQ and FAQ structured data, ready to copy | OpenAI |
| **AI visibility** | Asks an AI assistant (with live web search) your customers' questions and checks if it mentions or links to you | OpenAI |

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
3. **DataForSEO** (pay as you go, $50 minimum top-up): keyword data, rankings and competitor research.
4. **PageSpeed Insights key** (optional, free).

After editing `.env`, restart the app.

## Suggested routine

1. **Once:** run a Site audit and fix the errors. Make sure search and AI bots aren't blocked.
2. **Once:** research keywords for your main products or services and track the best ones (highest score first).
3. **Weekly:** check Performance for "Push up" and "Fix title" opportunities, rewrite those pages in Content, and publish them yourself.
4. **Weekly or monthly:** check rankings and run the AI visibility check to see whether your changes worked.

## Costs

Every paid request is recorded. **Setup → Spending this month** shows the totals.

- Keyword research, rank checks and competitor data: DataForSEO, usually a few cents per request. Each rank check run is capped at 200 keywords.
- Rewrites and AI checks: your OpenAI account. A rewrite costs a few cents; an AI visibility run costs a few cents per question.
- Research results are saved, so reopening them costs nothing.

## Scheduled checks (optional)

Set `CRON_SECRET` in `.env`, then have any scheduler call:

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-TOOL-ADDRESS/api/cron?task=all"
```

`task` can be `all`, `rank-check` or `ai-visibility`. Each site with tracked keywords or questions gets a background job.

## Running it on a server

```bash
npm run build
npm run db:deploy
npm start                   # port 3000; use -p to change it
```

- Put it behind HTTPS (for example Caddy or nginx). The login cookie is marked secure when the proxy sends `X-Forwarded-Proto: https`.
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
src/lib/integrations/  OpenAI, Google, DataForSEO, PageSpeed clients
src/lib/seo/        Pure SEO logic: HTML checks, robots.txt, SERP and AI answer analysis, scoring
src/lib/tasks/      Background jobs: audit, rank check, AI visibility
prisma/             Database schema and migrations
```

## Security notes

- One password protects everything. Pick a long one.
- `.env`, `secrets/` and service-account JSON files are git-ignored. Never commit them.
- The rewrite feature only fetches pages on your own website's domain.
- AI-written drafts are shown with raw HTML escaped and unsafe links removed.
