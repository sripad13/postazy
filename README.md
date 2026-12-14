# Postazy

Write one line about your week. Postazy turns it into a draft for each network, you approve, and it's scheduled at each network's best time.

## Run it locally

Requires Node.js 20 or newer. There are no dependencies to install.

```
npm start
```

Open http://localhost:8787.

## What's here

- `server.js` the server. It serves the website and a small JSON API. Drafts are kept in memory, so they reset when the server restarts.
- `meta.js` sends Facebook posts to Meta's Graph API as scheduled Page posts.
- `public/index.html` the landing page, with a working "plan my week" demo.
- `public/app.js` the demo's logic. It calls the API.
- `public/styles.css` the styles.
- `render.yaml` hosting settings for Render.

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/api/drafts` | List drafts, soonest first |
| POST | `/api/plan` | Body `{ "line": "...", "business": "..." }`. Creates one draft per network |
| POST | `/api/drafts/:id/approve` | Approves one draft and schedules it |
| POST | `/api/approve-all` | Approves every draft |

## Meta (Facebook) setup

Approving a Facebook draft creates a scheduled post on every linked Page, at the draft's time. Set one environment variable:

- `META_PAGES`: a JSON list of Pages, each with the Page `id`, a `name` for messages, and its Page access token, for example `[{"id":"123","name":"Sripad","token":"EAA..."}]`.

If a Page fails, the draft shows which one and stays waiting. Approving again only retries the Pages that failed, so no Page gets the same post twice.

Without `META_PAGES`, approved Facebook drafts are only marked as scheduled inside Postazy.

Instagram drafts are not posted yet. Instagram needs an image or video for every post, and Postazy doesn't add one. Approving an Instagram draft shows that reason on the row.

## Not built yet

- Posting to Instagram, X and LinkedIn. Instagram needs an image first. X and LinkedIn need their own developer access.
- Writing with AI. Drafts come from simple templates in `makeText` in `server.js`.
- Saved accounts, a database and team approvals.

## Deploy

Push to GitHub and create a Blueprint on Render from the repo. `render.yaml` sets it up.

To serve it at `post.falsewinger.com`:

1. In Render, open the `postazy` service, go to Settings, then Custom Domains, and add `post.falsewinger.com`.
2. At the DNS provider for `falsewinger.com`, add a CNAME record: name `post`, target the `*.onrender.com` host Render shows for the service.
3. Wait for Render to issue the TLS certificate. Then open https://post.falsewinger.com/healthz and expect `ok`.
