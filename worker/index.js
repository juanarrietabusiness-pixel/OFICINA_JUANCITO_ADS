// El único archivo que conoce Cloudflare.
import { atender, reloj } from "./app.js";

export default {
  async fetch(req, env) {
    const r = await atender({ db: env.DB, env }, req);
    return r || env.ASSETS.fetch(req);
  },
  async scheduled(_evento, env, ctx) {
    ctx.waitUntil(reloj({ db: env.DB, env }));
  },
};
