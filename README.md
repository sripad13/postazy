# ChatBall

Anonymous one-tap chat with a random football fan, at **chatball.thesportzine.com**.

- `public/` — the website (index.html + app.js)
- `server.js` — the Node.js server. It serves the website, pairs waiting fans and relays their messages. Nothing is stored.
- `render.yaml` — hosting settings for Render, already set to chatball.thesportzine.com

Your WordPress site and DNS stay where they are. You only add one CNAME record.

## 1. Put the code on GitHub

1. Make a free account at github.com.
2. Create a **new repository** called `chatball` (Private is fine).
3. On the empty repository page, click **uploading an existing file**, drag in everything inside this folder (`public`, `server.js`, `package.json`, `package-lock.json`, `render.yaml`, `README.md`, `.gitignore`), then **Commit changes**.

## 2. Deploy on Render

1. Make a free account at render.com and sign in with GitHub.
2. Click **New → Blueprint**, pick the `chatball` repository, and click **Apply**. Render reads `render.yaml` and builds the site (2–3 minutes).
3. When it shows **Live**, open the `https://chatball-xxxx.onrender.com` address Render gives you and check the page loads.

## 3. Point chatball.thesportzine.com at it

1. In Render, open the chatball service → **Settings → Custom Domains**. `chatball.thesportzine.com` is already listed (from render.yaml); if not, click **Add Custom Domain** and enter it.
2. Render shows a target like `chatball-xxxx.onrender.com`.
3. In your DNS panel for thesportzine.com, add:

   | Type  | Name / Host | Value / Target               | TTL     |
   |-------|-------------|------------------------------|---------|
   | CNAME | `chatball`  | `chatball-xxxx.onrender.com` | default |

   Use the exact target Render shows. Some panels want the full name `chatball.thesportzine.com` in the Host field; most want just `chatball`.
4. Back in Render, click **Verify**. Once it passes, Render issues the HTTPS certificate automatically (usually a few minutes, sometimes up to an hour).
5. Open https://chatball.thesportzine.com.

## Free vs paid

On Render's free plan the server **sleeps after 15 minutes with no visitors**. The next visitor waits about 30–60 seconds for it to wake. Free plans also have a monthly hours limit.
For a real launch, switch to **Starter ($7/month)**: Render → chatball → Settings → Instance Type, or change `plan: free` to `plan: starter` in render.yaml.

Keep it to **one instance**. Matching happens in the server's memory, so two copies would split fans into separate queues.

## Try it on your computer first (optional)

Install Node.js 20+ from nodejs.org, then in this folder:
```
npm install
npm start
```
Open http://localhost:8787 in two browser windows and tap **Find a fan** in both.

## Changing things

- **Clubs list:** `CLUBS` at the top of `public/app.js`.
- **Kick-off questions:** `QS` in `public/app.js`. If you change how many there are, update `QN` in `server.js` to match.
- Upload the changed files to GitHub; Render redeploys automatically.

## Notes

- No moderation or reporting yet. Messages are capped at 500 characters and each fan is limited to 40 actions per 10 seconds.
- Fans who just left each other aren't rematched for 15 seconds (`REMATCH_GAP` in `server.js`).
