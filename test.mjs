// Verifies the Worker's real fetch handler against a genuine Feedhook-signed request.
// Workers run Web-standard APIs, which Node 20+ also provides — so this exercises the exact
// code that deploys to Cloudflare, not a reimplementation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import worker from "./src/worker.js";

const SECRET = "test-secret-abc123";
const payload = JSON.stringify({
  event: "video.published",
  author: "Marques Brownlee",
  title: "The best phone of 2026",
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
});
const sign = (s, body) => "sha256=" + createHmac("sha256", s).update(body).digest("hex");

function discordSink() {
  let captured = null;
  const srv = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => { captured = b; res.writeHead(204); res.end(); });
  });
  return new Promise((resolve) => srv.listen(0, () => resolve({ url: `http://127.0.0.1:${srv.address().port}/`, get: () => captured, close: () => srv.close() })));
}

const reqWith = (sig) => new Request("https://w.example/", { method: "POST", headers: { "x-feedhook-signature": sig, "content-type": "application/json" }, body: payload });

test("valid signature → 200 and forwards a Discord message", async () => {
  const sink = await discordSink();
  const res = await worker.fetch(reqWith(sign(SECRET, payload)), { FEEDHOOK_SECRET: SECRET, DISCORD_WEBHOOK_URL: sink.url });
  assert.equal(res.status, 200);
  await new Promise((r) => setTimeout(r, 50));
  const body = JSON.parse(sink.get());
  assert.match(body.content, /Marques Brownlee/);
  assert.match(body.content, /The best phone of 2026/);
  assert.match(body.content, /youtube\.com\/watch/);
  sink.close();
});

test("wrong signature → 401 and nothing forwarded", async () => {
  const sink = await discordSink();
  const res = await worker.fetch(reqWith(sign("WRONG-SECRET", payload)), { FEEDHOOK_SECRET: SECRET, DISCORD_WEBHOOK_URL: sink.url });
  assert.equal(res.status, 401);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(sink.get(), null);
  sink.close();
});

test("missing config → 500", async () => {
  const res = await worker.fetch(reqWith(sign(SECRET, payload)), {});
  assert.equal(res.status, 500);
});

test("GET → 200 health response", async () => {
  const res = await worker.fetch(new Request("https://w.example/", { method: "GET" }), {});
  assert.equal(res.status, 200);
});
