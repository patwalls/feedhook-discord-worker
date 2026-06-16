// feedhook-discord-worker — a zero-host receiver for Feedhook.
// Verifies the X-Feedhook-Signature, then posts every new YouTube video to a Discord channel.
// Web-standard APIs only (runs on Cloudflare Workers; the same code runs under Node 20+).

export default {
  async fetch(request, env) {
    // health check / browser hit
    if (request.method !== "POST") {
      return new Response("feedhook-discord-worker is running. Point a Feedhook callbackUrl here.", { status: 200 });
    }
    if (!env.FEEDHOOK_SECRET || !env.DISCORD_WEBHOOK_URL) {
      return new Response("not configured: set FEEDHOOK_SECRET and DISCORD_WEBHOOK_URL", { status: 500 });
    }

    const bodyBytes = new Uint8Array(await request.arrayBuffer());
    const sig = request.headers.get("x-feedhook-signature") || "";
    if (!(await verify(env.FEEDHOOK_SECRET, bodyBytes, sig))) {
      return new Response("bad signature", { status: 401 }); // not from Feedhook — drop it
    }

    let v;
    try {
      v = JSON.parse(new TextDecoder().decode(bodyBytes));
    } catch {
      return new Response("bad body", { status: 400 });
    }

    await fetch(env.DISCORD_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: `📺 **${v.author}** posted: **${v.title}**\n${v.url}` }),
    });
    return new Response("ok", { status: 200 }); // 2xx so Feedhook marks it delivered
  },
};

// HMAC-SHA256 of the raw body, keyed with the subscription secret, constant-time compared.
async function verify(secret, bodyBytes, sigHeader) {
  const m = /^sha256=([0-9a-f]+)$/i.exec(sigHeader);
  if (!m) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, bodyBytes);
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const got = m[1].toLowerCase();
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
