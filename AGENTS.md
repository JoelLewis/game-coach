# GameCoach Web

Browser chess coach on Cloudflare. Read `docs/PRD.md` (product) and `docs/build-plan.md` (architecture, task waves) before changing anything.

## Three-layer rule (from the PRD — do not blur)
- **Engine owns truth.** Evals, best lines and swings come from Stockfish WASM in the browser. Features come from `crates/chess-core`. Nothing about the position is re-derived server side.
- **Jev owns judgment.** One `typesafe/jev` call per player move, fixed typed question set.
- **Code owns the workflow.** Thresholds and the final action live in `packages/coaching-core` TypeScript, never in a prompt.

## Layout and ownership
| Dir | Purpose | Notes |
| --- | --- | --- |
| `packages/contracts` | All shared types, valibot schemas, golden fixtures | **Orchestrator-owned.** Agents propose changes in their PR description; they do not edit it. |
| `db/migrations` | D1 SQL | **Orchestrator-owned.** |
| `crates/chess-core` | Rust→WASM: legality, SAN/PGN, features, cp-loss | Browser + Node only, never in a Worker |
| `packages/coaching-core` | Game-agnostic state block, `decide()`, template fill, budgets | Must not import chess- or Cloudflare-specific code |
| `packages/jev-client` | `JevTransport`: Workers AI, TypeSafe HTTP, fixture replay | Tests and local dev use fixture replay; never call real Jev in CI |
| `packages/templates-chess` | Template + theme JSON | |
| `packages/chess-adapter` | Stockfish worker manager + chess-core ⇒ `EngineAdapter` | |
| `packages/ui-study` | "The Study" tokens, fonts, board components | |
| `apps/session` | Worker: `GameSession` + `BudgetGate` Durable Objects, `/ws/*` | |
| `apps/web` | SvelteKit app | |
| `apps/spike-jev` | M0 latency/cost probe | Bearer-token protected; spends real AI credits |
| `tools/calibration` | Ingest, build, label, score | |

A task owns exactly the directories named in its brief. Do not touch others.

## Conventions
- TypeScript strict, ESM only, no `any` (use `unknown` and narrow), `type` over `interface`, no enums, no barrel files, `const` by default.
- Explicit error types; no silent catches.
- `erasableSyntaxOnly` is on (code must run under Node's type stripping): no constructor parameter properties, no enums, no namespaces.
- Import contracts by file, e.g. `import { MoveFactsSchema } from "@game-coach/contracts/engine"`. Derive types from valibot schemas with `v.InferOutput`; validate at every trust boundary.
- Jev answers are not deterministic (about ±0.1 on a score). Never assert exact values; gate on probability mass (`scoreMassAtLeast`), not raw `confidence`. See `docs/m0-result.md`.
- Svelte 5 runes, Tailwind 4, tokens from `packages/ui-study`.
- Rust: edition 2024, `cargo fmt`, clippy clean, `thiserror` for library errors.
- Workers: Web Standard APIs only. `apps/session` and `apps/spike-jev` use `wrangler.jsonc` (run `wrangler types` after config changes). `apps/web` is SvelteKit 3 on adapter-cloudflare 10, which reads `cloudflare.config.ts` (not `wrangler.jsonc`) and deploys with `cf deploy`; its types come from `cf workers types` (part of `pnpm typecheck`).
- `apps/web` server code gets bindings from `import { env, waitUntil } from "cloudflare:workers"`. There is no `event.platform`. Tests alias that module to `src/lib/server/testing/fake-cloudflare-workers.ts`.
- `apps/web` imports: `#lib/*` (package.json `imports`) for components and assets, relative `.ts` paths for TypeScript modules. `$lib` no longer exists.
- TDD: write the failing test first. `pnpm typecheck && pnpm test` and `cargo test` must pass before a PR.
- pnpm 11 blocks dependency build scripts; new ones need an `allowBuilds` entry in `pnpm-workspace.yaml`.
- License is GPL-3.0-only (chessground, shakmaty, Stockfish). Do not add dependencies with incompatible licenses.

## Commands
```
pnpm install
pnpm typecheck          # all workspaces
pnpm test               # all workspaces
cargo test              # Rust
pnpm spike:bench        # M0 probe; needs SPIKE_URL and BENCH_TOKEN
pnpm --filter @game-coach/web build   # vite build (web); deploy scripts exist per app, run only on request
pnpm --filter @game-coach/web exec cf deploy --dry-run   # build + list bindings, uploads nothing
pnpm --filter @game-coach/web run deploy                 # copy engine + cf deploy (production); only on request
cargo fmt --all -- --check && cargo clippy --workspace --all-targets -- -D warnings   # CI Rust gates
```

## Running the web app locally
Everything below is local only (local D1, Durable Objects, email simulator). Both apps need a gitignored `.dev.vars` with the same `SESSION_SECRET` (32+ bytes); the session's also needs `APP_ORIGIN=<browser origin>`.

- **Session Worker:** from `apps/session`, `pnpm exec wrangler dev --port 8787 --persist-to ../web/.cloudflare/state`. Sharing the web app's state directory gives both the same local D1. Apply migrations to it once with `wrangler d1 migrations apply gamecoach --local --persist-to ../web/.cloudflare/state` from `apps/session`.
- **Web, built preview (use this to play a game):** `APP_ORIGIN=<browser origin> pnpm exec vite build --mode preview`, then `pnpm exec vite preview --mode preview`. The browser must reach `/ws/*` on the same origin, so put a reverse proxy in front that sends `/ws/*` to 8787 and the rest to the preview port, and use the proxy's origin as `APP_ORIGIN`.
- **Web, `pnpm --filter @game-coach/web dev`:** pages, `/api` and the socket work (`/ws` is proxied to 8787; `APP_ORIGIN` defaults to `http://localhost:5173`; the script loads `.dev.vars`). The Stockfish worker does not reply there, most likely because `vite dev` serves `static/engine/*` without the `_headers` COEP header.
- `APP_ORIGIN` must equal the browser's origin or `hooks.server.ts` rejects POSTs. `cloudflare.config.ts` only honours the override outside "production" mode; `vite build` and `cf deploy` always use the production origin.
- wrangler and the Cloudflare Vite plugin (used by `vite preview`) keep their dev registries in different directories, so the `SESSION` service binding only resolves if both processes are started with the same `CLOUDFLARE_DEV_REGISTRY_PATH`.
- Email uses the local simulator (message files under `apps/web/.cloudflare/tmp/email`). `REMOTE_EMAIL=1` sends real mail and needs a Cloudflare login.
