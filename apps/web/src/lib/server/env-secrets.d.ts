// `cf workers types` (.cloudflare/types/index.d.ts) only generates types for what
// cloudflare.config.ts declares.
//
// ALLOW_MISSING_RATE_LIMITER (B03) is never declared there on purpose: it's a local-dev-only
// escape hatch (set in a gitignored `.dev.vars`, or by a test), never a value a deployed
// environment should carry, so it doesn't belong in the config every deploy shares. Declare it
// here instead, merging into the `Cloudflare.Env` interface that `cloudflare:workers`' `env`
// is typed with.
export {};

declare global {
	namespace Cloudflare {
		interface Env {
			ALLOW_MISSING_RATE_LIMITER?: string;
		}
	}
}
