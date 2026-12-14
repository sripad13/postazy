// Postazy server: serves the website and a small JSON API for drafts.
// Plain Node.js, no dependencies. Drafts live in memory and reset on restart.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { facebookConfigured, getPages, scheduleFacebook } = require("./meta");

const PORT = process.env.PORT || 8787;
const PUBLIC = path.join(__dirname, "public");
const MAX_LINE = 280;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

// Networks and the time slot each one posts at (24h clock, local server time).
const NETWORKS = [
  { id: "instagram", name: "Instagram", limit: 2200, slot: [11, 30] },
  { id: "facebook", name: "Facebook", limit: 5000, slot: [18, 0] },
  { id: "x", name: "X", limit: 280, slot: [9, 30] },
  { id: "linkedin", name: "LinkedIn", limit: 3000, slot: [9, 0] }
];

const drafts = new Map(); // id -> draft

const clean = (s) => String(s || "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();

// Turns one line into a draft for each network. This is a template for now;
// AI writing can replace makeText later without changing the API.
function makeText(network, line, business) {
  const core = line.replace(/[.!?]+$/, "");
  switch (network.id) {
    case "instagram": return `${core}. See you soon.`;
    case "facebook": return `${core}. Come by and say hello${business ? ` at ${business}` : ""}.`;
    case "x": return core;
    case "linkedin": return `Quick update from our team: ${core}.`;
    default: return core;
  }
}

function nextSlot([hour, minute], from = new Date()) {
  const d = new Date(from);
  d.setHours(hour, minute, 0, 0);
  if (d <= from) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

function planWeek(line, business) {
  const created = [];
  for (const n of NETWORKS) {
    let text = makeText(n, line, business);
    if (text.length > n.limit) text = text.slice(0, n.limit - 1).trimEnd() + "…";
    const draft = {
      id: crypto.randomUUID(),
      network: n.id,
      networkName: n.name,
      text,
      status: "waiting", // waiting -> scheduled
      scheduledFor: nextSlot(n.slot),
      createdAt: new Date().toISOString()
    };
    drafts.set(draft.id, draft);
    created.push(draft);
  }
  return created;
}

const list = () => [...drafts.values()].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));

// Approves one draft. Facebook drafts are scheduled on every linked Page when Meta is configured.
// Pages that already succeeded are skipped on a retry, so nothing is posted twice.
// Instagram needs an image, so those stay waiting with a reason. Returns true when the draft is scheduled.
async function approve(d) {
  delete d.error;
  if (d.network === "instagram") {
    d.error = "Instagram posts need an image, which Postazy doesn't add yet.";
    return false;
  }
  if (d.network === "facebook" && facebookConfigured()) {
    d.metaIds = d.metaIds || {};
    const failed = [];
    for (const page of getPages()) {
      if (d.metaIds[page.id]) continue;
      try {
        d.metaIds[page.id] = await scheduleFacebook(d, page);
      } catch (e) {
        failed.push(`${page.name}: ${e.message}`);
      }
    }
    if (failed.length) {
      d.error = "Not scheduled on " + failed.join("; ");
      return false;
    }
  }
  d.status = "scheduled";
  return true;
}

function json(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 10000) { reject(new Error("too large")); req.destroy(); } });
    req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
  });
}

async function api(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/drafts") return json(res, 200, { drafts: list() });

  if (req.method === "POST" && url.pathname === "/api/plan") {
    const body = await readBody(req).catch(() => null);
    if (!body) return json(res, 400, { error: "Send JSON." });
    const line = clean(body.line).slice(0, MAX_LINE);
    if (!line) return json(res, 400, { error: "Write one line about your week." });
    const business = clean(body.business).slice(0, 60);
    return json(res, 201, { drafts: planWeek(line, business) });
  }

  const m = url.pathname.match(/^\/api\/drafts\/([\w-]+)\/approve$/);
  if (req.method === "POST" && m) {
    const d = drafts.get(m[1]);
    if (!d) return json(res, 404, { error: "Not found." });
    const ok = await approve(d);
    return json(res, ok ? 200 : 502, { draft: d });
  }

  if (req.method === "POST" && url.pathname === "/api/approve-all") {
    for (const d of drafts.values()) if (d.status !== "scheduled") await approve(d);
    return json(res, 200, { drafts: list() });
  }

  return json(res, 404, { error: "Not found." });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/healthz") { res.writeHead(200); return res.end("ok"); }
  if (url.pathname.startsWith("/api/")) {
    try { return await api(req, res, url); } catch (e) { return json(res, 500, { error: "Something went wrong." }); }
  }

  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  if (file.endsWith(path.sep)) file = path.join(file, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
});

server.listen(PORT, () => console.log(`Postazy running on port ${PORT}`));
