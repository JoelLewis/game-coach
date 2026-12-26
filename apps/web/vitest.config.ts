import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

// Two populations, two environments:
// - server code is tested next to its source under src/, in Node (crypto.subtle, node:sqlite),
//   through the real vite.config.ts so SvelteKit's $app/* modules resolve;
// - the play UI is tested under test/ in jsdom, needing only the Svelte plugin for
//   `.svelte.ts` rune modules. Route components import `$app/*`, so those are aliased here to
//   small stand-ins (`#lib/*` is a package.json subpath import and needs nothing).
export default defineConfig({
  test: {
    projects: [
      {
        extends: "./vite.config.ts",
        // Handlers read bindings from `cloudflare:workers`, which only exists in workerd.
        resolve: {
          alias: { "cloudflare:workers": here("./src/lib/server/testing/fake-cloudflare-workers.ts") },
        },
        test: { name: "server", environment: "node", include: ["src/**/*.test.ts"] },
      },
      {
        plugins: [svelte({ compilerOptions: { runes: true } }), svelteTesting()],
        resolve: {
          alias: {
            "$app/state": here("./test/support/kit/app-state.ts"),
            "$app/navigation": here("./test/support/kit/app-navigation.ts"),
          },
        },
        test: {
          name: "play",
          environment: "jsdom",
          include: ["test/**/*.test.ts"],
          // Chessboard.svelte imports chessground's CSS; Node can't load that unless Vite
          // processes the package instead of externalising it.
          server: { deps: { inline: [/@game-coach\/ui-study/, /@lichess-org\/chessground/] } },
        },
      },
    ],
  },
});
