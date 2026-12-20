// Only server jobs and existing API handlers read raw snapshots without a browser session.
// Sign one fixed path for a short time. Do not send cookies, keys or credentials to a redirected URL.
import { createHmac } from "node:crypto";
import { env } from "./qm.mjs";
export function snapshot(url, opts = {}) {
  const { pathname } = new URL(url);
  if (!/^\/data\/(reads|screen|playset|watch|api)\.json$/.test(pathname)) throw Error("Not a research snapshot");
  const headers = new Headers(opts.headers);
  const secret = env("QM_SECRET");
  const ts = String(Math.floor(Date.now() / 1000));
  if (secret) {
    const signature = createHmac("sha256", secret).update("snapshot-v1\n" + ts + "\n" + pathname).digest("base64url");
    headers.set("x-btp-snapshot", ts + "." + signature);
  }
  return fetch(url, { ...opts, redirect: "error", headers });
}
