# feedhook-discord-worker

**Post every new YouTube video to a Discord channel — no server to run.**

A tiny [Cloudflare Worker](https://workers.cloudflare.com/) that receives webhooks from
[Feedhook](https://feedhook.walls.sh), verifies the signature, and forwards each new video to a
Discord channel. Deploy it in a couple of minutes; it runs free on Cloudflare's edge.

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/patwalls/feedhook-discord-worker)

## Setup (≈2 minutes)

1. **Deploy** with the button above (or `npx wrangler deploy`). You'll get a URL like
   `https://feedhook-discord-worker.<you>.workers.dev`.
2. **Create a Discord webhook**: Server Settings → Integrations → Webhooks → New Webhook → Copy
   URL.
3. **Subscribe the channel on Feedhook** and copy the `secret` it returns:
   ```bash
   curl -X POST https://feedhook.walls.sh/accounts -d '{"email":"you@example.com"}'   # → API key
   curl -X POST https://feedhook.walls.sh/subscriptions \
     -H 'authorization: Bearer fh_your_key' \
     -d '{"channel":"@mkbhd","callbackUrl":"https://feedhook-discord-worker.<you>.workers.dev"}'
   # → save the "secret"
   ```
4. **Set the two secrets** on the Worker (dashboard → Settings → Variables, or wrangler):
   ```bash
   npx wrangler secret put FEEDHOOK_SECRET       # the subscription "secret" from step 3
   npx wrangler secret put DISCORD_WEBHOOK_URL   # the Discord webhook URL from step 2
   ```

Done. Every new upload on that channel lands in Discord within seconds. Test it without waiting
for a video:

```bash
curl -X POST https://feedhook.walls.sh/subscriptions/SUB_ID/test -H 'authorization: Bearer fh_your_key'
```

## What it does

- Verifies the `x-feedhook-signature` (HMAC-SHA256 of the raw body, keyed with your subscription
  secret) in constant time, and drops anything that doesn't match — so only real Feedhook
  deliveries post to your channel.
- Forwards `author`, `title`, and `url` as a Discord message.

Web-standard APIs only, so the handler is testable under plain Node: `npm test`.

MIT. A companion to [Feedhook](https://feedhook.walls.sh) · [recipes](https://feedhook.walls.sh/recipes).
