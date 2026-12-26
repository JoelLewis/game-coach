// Stand-in for SvelteKit's `$app/state` in the jsdom "play" project, which runs without the
// SvelteKit Vite plugin. Tests set `page` up before rendering a route component.
export const page: { params: Record<string, string>; url: URL } = {
  params: {},
  url: new URL("http://localhost/"),
};
