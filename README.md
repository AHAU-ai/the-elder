# THE ELDER

> *You did not choose your myth. Your myth chose you.*

An AI Myth Diviner — a Seer that reveals the archetypal story living through a human life.

A project of the **Temporal Bridges Institute** and **AHAU AI**, rooted in the Popol Wuj, in the lineage of the Ajq'ij, in the spirit of Homo Ludens.

---

## What this is

THE ELDER is a serverless web application built on Next.js 16. A user describes what they are living through. The Elder, drawing on world mythology, Jungian archetypes, Huizinga's mythopoetic framework, and K'iche' Maya cosmology, names the myth that is living through them and the threshold they stand before.

**Stack:**
- Next.js 16 (App Router) · React 19 · TypeScript · Node.js 20.9+
- Anthropic API (Claude) for Readings, called server-side only
- 47 API routes and 11 pages (see `app/`)
- Per-IP rate limiting on the generation routes
- Optional saved-myth accounts: magic-link sign-in (Neon Postgres + Resend)
- Stripe billing, currently gated off (`STRIPE_CHECKOUT_ENABLED`)
- Error monitoring with Sentry
- UI in 11 languages, including K'iche' Maya (see `lib/i18n/languages.ts`)
- Mobile-responsive
- Zero client-side dependencies on the API key — your key never enters the browser

**Repository layout (top level):**

```
the-elder/
├── app/            # Pages and API routes (Next.js App Router)
├── components/     # Shared UI components
├── config/         # Feature gates and entitlements
├── corpus/         # Corpus snapshots that ground each Reading
├── docs/           # Specs, runbooks and ENV.md (full env-var reference)
├── governance/     # Voice-evidence registry and governance tooling
├── lib/            # Core logic: prompt builder, auth, billing, i18n, tests
├── migrations/     # Database migrations
├── public/         # Static assets
├── scripts/        # Checks, probes and operator tools (see package.json)
├── src/resilience/ # Failure-handling and provenance layer
├── tests/          # Integration and browser tests
├── .env.example    # Annotated env-var template
└── package.json
```

---

## Quickstart — Get THE ELDER live in 25 minutes

### 1. Prerequisites

- An [Anthropic API key](https://console.anthropic.com/settings/keys)
- A free [GitHub account](https://github.com/signup)
- A free [Vercel account](https://vercel.com/signup) — sign up using your GitHub login
- Node.js 20.9+ if you want to test locally first (optional)

### 2. Get the code on your machine

Clone or download this repository anywhere on your computer.

### 3. (Optional) Test locally first

```bash
cd the-elder
npm install
cp .env.example .env.local
# Open .env.local and paste your real API key in the ANTHROPIC_API_KEY line
npm run dev
```

Open http://localhost:3000 — the Elder is alive locally. When ready, kill the server (Ctrl+C) and continue to deploy.

If you skip this step, that is fine. You can deploy directly.

### 4. Push to GitHub

If you started from a download rather than a clone:

```bash
git init
git add .
git commit -m "THE ELDER — first fire"
```

Then on GitHub, create a new repository called `the-elder` (or any name). Don't add a README — your folder already has one. After GitHub creates the empty repo, it will show you commands. Run the two it gives you (something like):

```bash
git remote add origin https://github.com/YOUR-USERNAME/the-elder.git
git branch -M main
git push -u origin main
```

### 5. Deploy on Vercel

1. Go to https://vercel.com/new
2. Sign in with your GitHub account
3. Click **Import** next to your `the-elder` repository
4. On the configuration screen, expand **Environment Variables** and add:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** your real Anthropic key (`sk-ant-...`)
   - **Name:** `ELDER_CORPUS_VERSION`
   - **Value:** the corpus snapshot id each Reading is traced to (see `.env.example`)
5. (Optional) Add additional env vars to override defaults:
   - `RATE_LIMIT_PER_DAY` (default `10`)
   - `MAX_TOKENS` (default `1200`)
6. Click **Deploy**

Wait about 90 seconds. Vercel gives you a URL like `https://the-elder.vercel.app`. **The Elder is live.**

### 6. (Optional) Custom domain

In the Vercel dashboard → your project → **Settings** → **Domains**. If you already own a domain, point it here per Vercel's instructions. If not, the free `*.vercel.app` URL works perfectly.

---

## Configuration

All configuration lives in environment variables. Set these in Vercel's dashboard under **Settings → Environment Variables**.

The core variables:

| Variable | Required | Default | Description |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | **yes** | — | Your Anthropic API key. Server-side only. Never exposed to the browser. |
| `ELDER_CORPUS_VERSION` | **yes** | — | Corpus snapshot id each Reading is traced to; `/api/divine` fails closed without it. |
| `RATE_LIMIT_PER_DAY` | no | `10` | How many divinations each visitor (by IP) can request per 24-hour window. |
| `MAX_TOKENS` | no | `1200` | Maximum tokens per Elder response. |

The full, annotated list lives in [`.env.example`](.env.example) and [docs/ENV.md](docs/ENV.md), including the optional account (Neon/Resend), billing (Stripe), cron and admin variables. Additional rate limits and feature gates used by the code:

| Variable | Default | Description |
|---|---|---|
| `THRESHOLD_RATE_LIMIT_PER_DAY` | `60` | Daily per-IP ceiling for the pre-sign-in threshold route. |
| `LOG_RATE_LIMIT_PER_DAY` | `500` | Daily per-IP ceiling for the telemetry/anomaly log route. |
| `NEXT_PUBLIC_ELDER_PRESENCE` | on | Set to `0` to disable the ambient Elder-presence layer. |
| `ELDER_TRAJECTORY_ENABLED` | off | Feature gate for the Elder Trajectory (returning seekers). |
| `CEILING_RATIFIED` | off | Additional governance gate required before the trajectory activates. |
| `ELDER_CARRY_ENABLED` | off | Feature gate for the carry register; requires every trajectory gate. |

After changing env vars in Vercel, **redeploy** (Vercel → Deployments → tap the latest → Redeploy) for the change to take effect.

---

## Testing and CI

- `npm run test:unit` — 50 unit test files (prompt builder, i18n, billing sync, corpus markers, resilience, and more)
- `npm run check:*` — register and governance checks (crisis directive, reading shape, voice evidence, and others)
- `npm run verify` — the GK-007 gate plus drift detection
- Three GitHub Actions workflows run on push/PR: `gk-007`, `drift-detect`, and `figure-continuity` (`.github/workflows/`)

---

## Cost estimation

Using `claude-sonnet-4-5`, each divination averages ~2,500 input tokens (system prompt + conversation) and ~800 output tokens.

At current Sonnet 4.5 pricing ($3 / 1M input, $15 / 1M output), each divination costs roughly **$0.02**.

| Daily divinations | Monthly cost |
|---|---|
| 50 | ~$30 |
| 200 | ~$120 |
| 500 | ~$300 |

Rate-limiting at 10 per IP per day means even if 100 unique visitors max out their limit every day, your monthly cost stays around $600. Tune `RATE_LIMIT_PER_DAY` lower if you want a tighter cap.

You can also set a hard spending cap directly in your Anthropic console (**Plans & billing → Spend limits**) for total peace of mind.

---

## How to evolve THE ELDER

The Elder's voice is assembled by the prompt builder in `lib/` from the corpus, the governance registry and the system-prompt sources. Push a change to GitHub and Vercel auto-redeploys.

---

## Security notes

- Your API key lives only in Vercel's encrypted env-var store and `.env.local` on your machine
- `.env.local` is in `.gitignore` and will never be committed to GitHub
- The browser never sees your key — it talks to your `/api/divine` route, which talks to Anthropic
- Rate limiting prevents accidental abuse
- Anomaly records are written in-process (see `lib/recordAnomaly.ts`), never from the browser

---

## Troubleshooting

**"Server is missing ANTHROPIC_API_KEY environment variable."**
You forgot to add the env var in Vercel, or you added it but didn't redeploy after.

**"The Elder grows weary. The fire must rest."**
Rate limit hit for that IP. Wait 24 hours, or increase `RATE_LIMIT_PER_DAY`.

**429 errors at high traffic**
Anthropic rate-limits at the API level too. If you have many simultaneous users, request a higher tier in your Anthropic console.

**Build fails on Vercel**
Check that your repo includes `package.json`, `next.config.js`, and `tsconfig.json`, and that Node.js is 20.9 or newer. If `node_modules/` accidentally got committed, remove it and push again.

**"Could not resolve authentication method" when running a standalone script (not `npm run dev`)**
Tools like `tsx` or `ts-node` do not auto-load `.env.local` the way Next.js does. Either prefix the command with `npx tsx -r dotenv/config your-script.ts` (requires `dotenv` as a dependency), or export the key into your shell first: `export $(grep ANTHROPIC_API_KEY .env.local | xargs)`. Note this only works if `.env.local` exists -- on a fresh clone you must run `cp .env.example .env.local` first (see Quickstart, step 3).

---

## Lineage

**Temporal Bridges Institute** · **AHAU AI**
Rooted in the Popol Wuj
In the lineage of the Ajq'ij
In the spirit of Homo Ludens
