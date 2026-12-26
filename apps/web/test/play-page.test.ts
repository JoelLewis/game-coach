import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
// The same module `$app/state` is aliased to in vitest.config.ts.
import { page } from "./support/kit/app-state.ts";
import PlayPage from "../src/routes/play/[gameId]/+page.svelte";

// Mounts the real play page with the real game socket, Chessboard and chessground. Only the
// transport (WebSocket) and the game controller (chess-core wasm + Stockfish) are replaced.

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

vi.mock("../src/lib/play/game-controller.svelte.ts", () => ({
  toOpponentLevel: (value: number) => value,
  createGameController: () => ({
    status: "playing",
    engineReady: true,
    board: {
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      orientation: "white",
      turnColor: "black",
      dests: new Map(),
      lastMove: ["e2", "e4"],
      isCheck: false,
    },
    moves: [{ ply: 1, san: "e4" }],
    result: null,
    playerMove: () => {},
    resign: () => {},
    dispose: () => {},
  }),
}));

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  constructor() {
    FakeWebSocket.instances.push(this);
  }
  send(): void {}
  close(): void {}
  serverSends(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

describe("play page", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
    page.params = { gameId: "game-1" };
    page.url = new URL("http://localhost/play/game-1?side=white&level=4&mode=live");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  // Regression: the effect that folds `gameSocket.lastJudgment` into `judgmentByPly` used to
  // read the map it was writing, so every judgment re-ran it until Svelte gave up with
  // `effect_update_depth_exceeded` (logged in the browser console after each player move).
  it("records a judgment without re-triggering its own effect", async () => {
    render(PlayPage, {
      props: { data: { gameId: "game-1", gameState: null }, params: { gameId: "game-1" } },
    });
    await tick();

    const socket = FakeWebSocket.instances[0];
    if (!socket) throw new Error("the page never opened its socket");
    socket.serverSends({ type: "ready", serverPly: 0, mode: "live", talkativeness: 0.5, recentEvents: [] });
    flushSync();

    socket.serverSends({ type: "judgment", ply: 1, severity: 2, noted: false, latencyMs: 120 });
    expect(() => flushSync()).not.toThrow();
    await tick();

    // The judged move's chip made it into the move list.
    expect(screen.getByText("e4")).toBeTruthy();
    expect(document.querySelector(".board cg-board, .board .cg-wrap, .board.cg-wrap")).toBeTruthy();
  });
});
