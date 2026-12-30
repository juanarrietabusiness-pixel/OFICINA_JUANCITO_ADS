// Cloudflare rechaza `fetch` si se llama con otro `this`; Node no. Aquí se imita esa regla.
import { afterEach, expect, it, vi } from "vitest";
import { base } from "../worker/app.js";

afterEach(() => vi.unstubAllGlobals());

it("la salida a la red funciona como la exige Cloudflare", async () => {
  vi.stubGlobal("fetch", async function (url) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    return `ok ${url}`;
  });
  const ctx = base({ db: null, env: {} });
  expect(await ctx.traer("https://x.test/")).toBe("ok https://x.test/");
});
