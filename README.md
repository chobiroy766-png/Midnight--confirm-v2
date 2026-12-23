# 🌙 Midnight — Discord Ticket Bot + Web Dashboard

Ticket + vouch system for Roblox carry-service servers.

- **Bot** (`/src`): Node.js, TypeScript, discord.js v14, Prisma
- **Dashboard** (`/dashboard`): Next.js 14 (App Router), Tailwind CSS, Discord OAuth2
- **Database**: one PostgreSQL database and one Prisma schema (`/prisma/schema.prisma`) shared by both

> **Status:** the code was written and reviewed, but it has **not been compiled or run against Discord or PostgreSQL** (the build environment had no network access). Expect to fix a few small things on your first `npm run build`. Section 8 lists what to check first.

## 1. How it fits together
- The bot reads its settings from the database on every interaction. When the dashboard saves a setting, panel or vouch moderation change, the bot uses it immediately; no restart needed.
- The dashboard talks to Discord with the same bot token (server-side only) to list channels/roles, publish panels, and delete removed vouch messages. The token is never sent to the browser.
- Panels published from the dashboard use the same button IDs as the bot, so the bot handles the tickets they open.

## 2. Features
**Bot**: ticket panels with categories and an optional intake question, private channels, numbering, duplicate prevention, claim/close/reopen/finish/delete (buttons and slash commands), HTML transcripts (stored in the DB, posted to a log channel, DM'd to the customer), vouches (1–5 rating + review after a *finished* ticket, one per ticket, auto-published, helper stats/leaderboard, moderation), activity log.
Commands: `/panel` `/ticket` `/close` `/reopen` `/claim` `/finish` `/vouch` `/vouches` `/help` `/setup` `/dashboard`.

**Dashboard**: Discord login, server picker, and pages for Overview (real stats, 14-day chart, top helpers, recent activity), Ticket Panels (create/edit/delete/reorder buttons/publish to Discord), Tickets (search, filter, detail, transcript viewer and download), Vouches (rankings, per-helper stats, search/filter, remove/restore), Staff (staff/admin roles, per-helper stats, notes), Ticket Settings, Server Settings, Activity Logs.

**Access levels** (checked server-side on every page and API call, using live Discord data):
- *Admin*: server owner, Administrator, Manage Server, or a configured admin role. Full access.
- *Staff*: a configured staff role. Overview, Tickets, Vouches (including moderation).

## 3. Discord Developer Portal setup
1. Create an application → **Bot** tab → copy the **token**. Turn on **Message Content Intent** (needed for transcripts).
2. **OAuth2** tab → copy **Client ID** and **Client Secret**.
3. **OAuth2 → Redirects**: add `https://YOUR-DASHBOARD-DOMAIN/api/auth/callback` (and `http://localhost:3000/api/auth/callback` for local use). It must match `DASHBOARD_URL` exactly.
4. Invite the bot with scopes `bot applications.commands` and permissions: Manage Channels, View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Manage Messages. (The dashboard's server picker also generates this invite link.)

## 4. Environment variables
| Variable | Bot | Dashboard | Notes |
|---|:-:|:-:|---|
| `DATABASE_URL` | ✅ | ✅ | Same Postgres database for both |
| `DISCORD_TOKEN` | ✅ | ✅ | Bot token |
| `DISCORD_CLIENT_ID` | ✅ | ✅ | |
| `DISCORD_CLIENT_SECRET` | | ✅ | OAuth2 secret |
| `DASHBOARD_URL` | ✅ | ✅ | Public dashboard URL, no trailing slash. The `/dashboard` command links to `DASHBOARD_URL/dashboard/<guildId>` |
| `DEV_GUILD_ID` | optional | | Register slash commands to one server instantly while testing |
| `REGISTER_COMMANDS_ON_START` | optional | | `false` to skip command registration |
| `PORT` | optional | optional | Bot health server (default 8080) / dashboard (default 3000) |

Templates: `.env.example` (bot) and `dashboard/.env.example`.

## 5. Run locally
```bash
# Postgres running locally, then:
cp .env.example .env                       # fill in
npm install && npm run build && npm start  # bot (pushes the schema, then connects)

cd dashboard
cp .env.example .env                       # fill in
npm install && npm run dev                 # http://localhost:3000
```
Start the **bot first** the first time so the database tables exist (the dashboard's start script also runs `prisma db push`, which is safe to repeat).

## 6. First-time server setup
Either in Discord:
1. `/setup role type:Staff action:Add role:@Helpers`
2. `/setup channels tickets-category:… logs:… transcripts:… vouches:…`
3. `/panel create …`, `/panel add-category …`, `/panel publish …`

…or just open `/dashboard`, press **Open Dashboard**, and do all of it in the web UI (Server Settings → Ticket Settings → Ticket Panels → *Save & publish*).

## 7. Deploy on Northflank
Create one project with three resources:

1. **PostgreSQL addon** (copy its connection string; use it as `DATABASE_URL` in both services).
2. **Bot service**: Combined service from this repo, build type **Dockerfile**, Dockerfile path `/Dockerfile`, build context `/`. Env vars: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DATABASE_URL`, `DASHBOARD_URL`. Port `8080` (no public exposure needed). Health check: HTTP `GET /health` on 8080. **Run exactly 1 instance.**
3. **Dashboard service**: Combined service from this repo, build type **Dockerfile**, Dockerfile path `/Dockerfile.dashboard`, build context `/` (it needs `/prisma`). Env vars: `DATABASE_URL`, `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DASHBOARD_URL`. Public port `3000` (HTTP). Health check: HTTP `GET /api/health`. After Northflank gives you the public domain, set `DASHBOARD_URL` to it and add the redirect URL (section 3).

Deploy the bot first, then the dashboard.

**Migrations:** `npm start` uses `prisma db push` for simplicity. For versioned migrations: run `npx prisma migrate dev --name init` locally, commit `prisma/migrations`, then use `npm run start:migrate` for the bot.

## 7b. Deploy on Railway
Both images build from the **repository root**, so keep each service's **Root Directory** empty (`/`).

| | Bot service | Dashboard service |
|---|---|---|
| Source | this GitHub repo | this GitHub repo |
| Root Directory | *(empty)* | *(empty)* |
| Builder | Dockerfile | Dockerfile |
| Dockerfile used | `Dockerfile` (default) | set variable `RAILWAY_DOCKERFILE_PATH=Dockerfile.dashboard` |
| Health check path | `/health` | `/api/health` |
| Variables | see section 4 | see section 4 |

If the build stops with `"/src": not found`, the repository on GitHub does not contain the `src/` folder (usually a partial upload). The Dockerfiles now print which folders are missing. Check the repo on github.com against the tree in section 7c.

## 7c. Project layout and uploading to GitHub
```
midnight-bot/                 <- repository root (what Railway/Northflank build from)
├── Dockerfile                <- bot image
├── Dockerfile.dashboard      <- dashboard image
├── package.json  tsconfig.json  .env.example  .gitignore  .dockerignore  README.md
├── prisma/schema.prisma      <- shared by bot and dashboard
├── src/                      <- the bot (commands/, events/, lib/, services/, index.ts)
├── dashboard/                <- the Next.js dashboard (its own package.json and src/)
└── scripts/check-structure.sh
```
GitHub's web uploader does **not** accept a `.zip`, and the "choose your files" picker cannot select folders (it silently drops them). Use one of these instead:
1. **Git (recommended):** unzip, open a terminal inside `midnight-bot/`, run `bash scripts/check-structure.sh`, then:
   ```bash
   git init && git add -A && git commit -m "Midnight bot + dashboard"
   git branch -M main
   git remote add origin https://github.com/YOUR-USER/YOUR-REPO.git
   git push -u origin main
   ```
2. **GitHub Desktop:** File → Add local repository → pick the unzipped folder → Publish.
3. **Web upload:** drag the *contents* of the unzipped folder (folders included, not the zip) onto the repo's **Add file → Upload files** page. GitHub allows 100 files per upload, so drop `src/` and `prisma/` + root files first, commit, then drop `dashboard/` in a second upload.

Hidden files (`.gitignore`, `.dockerignore`, `.env.example`) must be uploaded too. Never commit a real `.env`.

## 8. What to check first (not yet verified)
- `npm install` + `npm run build` in both the root and `dashboard/`; run `npm run typecheck` and fix anything it reports.
- Slash commands appear (set `DEV_GUILD_ID` for instant registration).
- Full flow: panel → open ticket → claim → finish → vouch → vouch appears in the vouch channel and in the dashboard.
- Dashboard login → server picker → publish a panel → click its button in Discord.
- Notes: restoring a removed vouch in the dashboard (or `/vouches restore`) un-hides it in the database/stats but does not re-post the Discord message. Transcripts only contain message text if Message Content Intent is enabled.

## 9. Security notes
Sessions are random 256-bit tokens, stored hashed in the database, sent in an `httpOnly`, `SameSite=Lax`, `Secure` (production) cookie, 7-day expiry. The OAuth access token is revoked right after login. All mutating API routes verify the `Origin` header, the session, and the user's live Discord permissions for that specific server; IDs are validated with Zod and checked against the server's real roles/channels. Transcripts are served with a sandboxing Content-Security-Policy.
