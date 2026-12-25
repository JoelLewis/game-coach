declare namespace Cloudflare {
  // `cloudflare:test`'s `env` is typed as Cloudflare.Env. Mirror the secret declared in
  // src/env.d.ts plus the migrations fixture injected by vitest.config.ts.
  interface Env {
    SESSION_SECRET: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
}
