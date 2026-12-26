// gamecoach-web's Worker configuration. adapter-cloudflare 10 builds through
// @cloudflare/vite-plugin, which reads this file and no longer reads wrangler.jsonc.
// Deploy with `pnpm run deploy` (`cf deploy`). apps/session is a plain Worker and stays on
// wrangler.jsonc.
import { bindings, defineConfig } from "cf/config";

const PRODUCTION_ORIGIN = "https://chess.terminal-games.com";

// hooks.server.ts rejects state-changing requests whose Origin is not APP_ORIGIN, so a local run
// needs its own origin here. `vite build` and `cf deploy` always evaluate this file in
// "production" mode, where the override below is ignored; it only applies to `vite dev`
// ("development", default http://localhost:5173) and to builds made with another `--mode`
// (e.g. `APP_ORIGIN=http://localhost:4173 vite build --mode preview` for `vite preview`). See
// "Running the web app locally" in AGENTS.md.
const appOrigin = (mode: string | undefined): string => {
	if (mode === undefined || mode === "production") return PRODUCTION_ORIGIN;
	return process.env["APP_ORIGIN"] ?? (mode === "development" ? "http://localhost:5173" : PRODUCTION_ORIGIN);
};

export default defineConfig(({ mode }) => ({
	worker: {
		name: "gamecoach-web",
		compatibilityDate: "2026-09-01",
		compatibilityFlags: ["nodejs_als"],
		// F09: magic links carry their token in the URL fragment now (never sent to the server),
		// but this still guards any query string that does reach a request/trace against being
		// retained.
		observability: { enabled: true, redactQueryString: true },

		// Custom Domain: Cloudflare creates the proxied DNS record and certificate.
		// gamecoach-session has a Route on /ws/* for the same hostname, and Routes run before a
		// Custom Domain.
		domains: ["chess.terminal-games.com"],
		workersDev: false,
		previewUrls: false,

		env: {
			ASSETS: bindings.assets(),

			APP_ORIGIN: bindings.text(appOrigin(mode)),
			EMAIL_FROM: bindings.text("coach@chess.terminal-games.com"),
			// B03: global per-UTC-day cap on guest minting (players.ts
			// createGuestPlayerAndSession), independent of the per-IP RATE_LIMITER below. A D1
			// counter, not a Worker limit, so it holds across every instance/region.
			GUEST_MINT_DAILY_CAP: bindings.text("5000"),

			// Shared with gamecoach-session. The value is set outside this file
			// (`cf workers secrets`); locally it comes from .dev.vars.
			// Dev-only escape hatch, never declared here: ALLOW_MISSING_RATE_LIMITER=true in a
			// gitignored .dev.vars lets local dev run without the rate limiter (see
			// src/lib/server/config.ts). Never set in a deployed environment.
			SESSION_SECRET: bindings.secret(),

			SESSION: bindings.worker({ worker: "gamecoach-session", exportName: "SessionEntrypoint" }),

			// F03: edge/IP admission control in front of the endpoints that mint a guest identity
			// (POST /auth/request, POST /api/games), ahead of any D1 write they do.
			// Best-effort/eventually consistent per Cloudflare's docs -- a backstop, not the only
			// control (see src/lib/server/players.ts's per-email/per-guest counters for the rest).
			RATE_LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 30, period: 60 } }),

			// Migrations live in db/migrations and are applied through apps/session's
			// wrangler.jsonc, which binds the same database.
			DB: bindings.d1({ name: "gamecoach", id: "fe91350a-668b-4e4c-9f77-29cf68e5a9d9" }),

			// Cloudflare Email Sending (beta). chess.terminal-games.com is the onboarded sending
			// domain (2026-09-18), so EMAIL_FROM must be an address on that subdomain.
			// Local dev and `vite preview` use the local simulator unless REMOTE_EMAIL=1, which
			// sends real mail through the deployed binding and needs a Cloudflare login.
			EMAIL: bindings.sendEmail({ dev: { remote: process.env["REMOTE_EMAIL"] === "1" } }),
		},
	},
}));
