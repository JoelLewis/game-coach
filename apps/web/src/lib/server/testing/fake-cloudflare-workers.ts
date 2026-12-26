// Stand-in for the `cloudflare:workers` module in the Node "server" vitest project (aliased in
// vitest.config.ts). adapter-cloudflare 10 no longer passes bindings on `event.platform`;
// handlers import `env`/`waitUntil` from `cloudflare:workers`, so tests install what a request
// should see here instead (createFakeEvent does it from its `platform` option).
type WaitUntil = (promise: Promise<unknown>) => void;

let currentEnv: Record<string, unknown> = {};
let currentWaitUntil: WaitUntil = () => {};

export const setFakeWorker = (worker: { env?: Record<string, unknown>; ctx?: { waitUntil?: WaitUntil } }): void => {
	currentEnv = worker.env ?? {};
	currentWaitUntil = worker.ctx?.waitUntil ?? (() => {});
};

export const env: Record<string, unknown> = new Proxy(
	{},
	{
		get: (_target, key) => (typeof key === "string" ? currentEnv[key] : undefined),
		has: (_target, key) => typeof key === "string" && key in currentEnv,
		ownKeys: () => Reflect.ownKeys(currentEnv),
		getOwnPropertyDescriptor: (_target, key) => Reflect.getOwnPropertyDescriptor(currentEnv, key),
	},
);

export const waitUntil: WaitUntil = (promise) => currentWaitUntil(promise);
