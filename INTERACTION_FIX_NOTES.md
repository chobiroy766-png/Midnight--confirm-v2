# Interaction acknowledgement fix ("Unknown interaction", error 10062)

Cause: handlers did database work (often several queries: `getSettings` made 2 upserts) BEFORE answering Discord.
Discord requires a first response within 3 seconds; on a remote database that is sometimes exceeded, so the later
reply failed with 10062.

What changed (bot only; database, dashboard, dependencies and every feature are unchanged):
- NEW `src/lib/respond.ts`: `ensureDeferred` (idempotent defer), `respond` (reply / editReply / followUp as appropriate),
  `withinBudget` (2s timeout race for the few modal-opening paths), `isAckError` (10062/40060/10015).
- `src/events/interactionCreate.ts`: slash commands are deferred immediately before `execute()` (per-command mode);
  ticket buttons and modal submits defer first; the panel-open button and /vouch fall back to deferring if the DB is slow;
  the vouch button opens its modal with no DB access; central error reporting logs the full error, never double-replies,
  and treats expired interactions as warnings.
- `src/commands/*`: `i.reply(...)` replaced with `respond(i, ...)`; `/panel` autocomplete has a 2s budget;
  `/vouch` uses `defer: 'none'` (opens a modal); `/vouches stats|leaderboard` defer public, others ephemeral.
- `src/services/vouches.ts`: modal opens instantly from the button; eligibility is validated on submit (already enforced by DB uniqueness).
- `src/services/settings.ts`: `getSettings` is one fast read in the common case (upserts only when rows are missing).
