// ChatBall server: serves the website and matches fans over WebSockets.
// Messages are relayed straight to the partner and never stored.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8787;
const PUBLIC = path.join(__dirname, "public");
const QN = 12;              // number of kick-off questions in public/app.js (QS array)
const REMATCH_GAP = 15000;  // ms before the same two fans can be matched again
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

const clean = s => String(s || "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯]/g, "").trim().slice(0, 28);

/* static files */
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/healthz") { res.writeHead(200); return res.end("ok"); }
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (file.endsWith(path.sep)) file = path.join(file, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
});

/* matching */
const fans = new Map(); // id -> fan
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://x");
  const origin = req.headers.origin;
  // Only accept connections from pages on this same site
  if (url.pathname !== "/ws" || (origin && new URL(origin).host !== req.headers.host)) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws));
});

const send = (f, o) => { if (f && f.ws.readyState === 1) f.ws.send(JSON.stringify(o)); };
const broadcastCount = () => { const n = fans.size; for (const f of fans.values()) send(f, { type: "online", n }); };
const partnerOf = f => (f.st === "chat" ? fans.get(f.p) : null);

function endChat(f, reason) {
  if (f.st !== "chat") return;
  const now = Date.now(), p = fans.get(f.p);
  if (p && p.p === f.id) { Object.assign(p, { st: "ended", p: null, last: f.id, lastAt: now }); send(p, { type: "ended", reason }); }
  Object.assign(f, { st: "idle", last: f.p, lastAt: now, p: null });
}

function match(f) {
  const now = Date.now();
  let best = null;
  for (const b of fans.values()) {
    if (b === f || b.st !== "search") continue;
    if ((b.id === f.last && now - f.lastAt < REMATCH_GAP) || (b.last === f.id && now - b.lastAt < REMATCH_GAP)) continue;
    if (!best || b.since < best.since) best = b;
  }
  if (!best) return;
  f.st = best.st = "chat"; f.p = best.id; best.p = f.id;
  send(f, { type: "matched", club: best.club });
  send(best, { type: "matched", club: f.club });
}

wss.on("connection", ws => {
  const f = { id: crypto.randomUUID(), ws, club: "", st: "idle", p: null, since: 0, last: null, lastAt: 0, win: 0, cnt: 0, alive: true };
  fans.set(f.id, f);
  broadcastCount();

  ws.on("pong", () => { f.alive = true; });
  ws.on("message", (raw, isBinary) => {
    if (isBinary) return;
    let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
    const now = Date.now();
    if (now - f.win > 10000) { f.win = now; f.cnt = 0; }
    if (++f.cnt > 40) return; // flood control: 40 actions per 10 seconds
    f.alive = true;
    switch (m && m.type) {
      case "ping": send(f, { type: "pong" }); break;
      case "find": endChat(f, "next"); f.club = clean(m.club); f.st = "search"; f.since = now; match(f); break;
      case "cancel": if (f.st === "search") f.st = "idle"; break;
      case "leave": endChat(f, "bye"); break;
      case "msg": { const t = String(m.t || "").trim().slice(0, 500), p = partnerOf(f); if (t && p) send(p, { type: "msg", t }); break; }
      case "typing": { const p = partnerOf(f); if (p) send(p, { type: "typing" }); break; }
      case "q": { const p = partnerOf(f); if (p) { const i = crypto.randomInt(QN); send(f, { type: "q", i, mine: true }); send(p, { type: "q", i, mine: false }); } break; }
    }
  });
  const gone = () => { if (!fans.has(f.id)) return; endChat(f, "left"); fans.delete(f.id); broadcastCount(); };
  ws.on("close", gone);
  ws.on("error", gone);
});

// Drop connections that stopped answering (phones going to sleep, lost signal)
setInterval(() => {
  for (const f of fans.values()) {
    if (!f.alive) { f.ws.terminate(); continue; }
    f.alive = false;
    try { f.ws.ping(); } catch (e) {}
  }
}, 30000);

server.listen(PORT, () => console.log("ChatBall on port " + PORT));
