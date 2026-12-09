{
const $ = id => document.getElementById(id);
const CLUBS = ["Real Madrid","Barcelona","Man United","Liverpool","Arsenal","Man City","Chelsea","Bayern","Juventus","PSG","Mohun Bagan","East Bengal","Kerala Blasters","Neutral"];
// Keep this list the same length as QN in src/worker.js
const QS = ["Best goal you've ever seen live or on TV?","Who's the GOAT, and you get one sentence to defend it.","Your club's best signing of the last ten years?","Which rival player would you secretly love at your club?","Worst referee decision that still makes you angry?","Who wins the Champions League this season?","Favourite kit of all time?","Messi or Ronaldo, and no fence-sitting.","Most underrated player in the world right now?","If you could rewatch one match live, which one?","Which manager would you hire for your club tomorrow?","The 2026 World Cup: best moment for you?"];
const REASONS = { bye: "The other fan blew the full-time whistle.", left: "The other fan has left the ground.", next: "The other fan moved on to someone new." };
const clean = s => String(s || "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯]/g, "").trim().slice(0, 28);

let club = ""; try { club = localStorage.getItem("cb-club") || ""; } catch (e) {}
let ws = null, up = false, state = "home", typeTimer = null, lastType = 0, retry = 1000, pingTimer = null;

/* club picker */
const chips = $("chips"), clubIn = $("clubIn");
CLUBS.forEach(c => { const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = c; b.onclick = () => setClub(c); chips.appendChild(b); });
function setClub(c) { club = clean(c); clubIn.value = club; try { localStorage.setItem("cb-club", club); } catch (e) {} for (const b of chips.children) b.setAttribute("aria-pressed", b.textContent === club); refreshGo(); }
clubIn.oninput = () => setClub(clubIn.value);
setClub(club);

function refreshGo() { $("go").disabled = !up || !club; }
function show(v) { state = v; const view = v === "search" ? "wait" : v === "ended" ? "chat" : v; for (const id of ["home", "wait", "chat"]) $(id).classList.toggle("hide", id !== view); }
function send(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; }

/* chat log */
const log = $("log");
function add(cls, text, sub) { const d = document.createElement("div"); d.className = cls; d.textContent = text; if (sub) { const s = document.createElement("small"); s.textContent = sub; d.appendChild(s); } log.appendChild(d); log.scrollTop = log.scrollHeight; }
function setBar(on) { for (const id of ["msg", "send", "qBtn"]) $(id).disabled = !on; $("next").textContent = on ? "Next fan" : "Find another fan"; $("end").textContent = on ? "Full time" : "Back home"; }
function finish(why) { if (state !== "chat") return; add("sys", why); $("typing").textContent = ""; setBar(false); state = "ended"; }

function startSearch() { if (!club || !send({ type: "find", club })) return; $("waitMsg").textContent = "Hang tight, we're scanning the stands."; show("search"); }

/* server messages */
function onMsg(m) {
  switch (m.type) {
    case "online": { const n = m.n | 0; $("online").textContent = n + " fan" + (n === 1 ? "" : "s") + " online"; if (state === "search") $("waitMsg").textContent = n > 1 ? "Hang tight, we're scanning the stands." : "You're the only fan here right now. Share the link so a mate can join."; break; }
    case "matched":
      if (state !== "search") return;
      log.textContent = ""; show("chat");
      $("myClub").textContent = club; $("theirClub").textContent = clean(m.club) || "Stranger";
      add("sys", "You're connected with a fan. Say hi!"); setBar(true); $("msg").focus(); break;
    case "msg": if (state === "chat" && typeof m.t === "string") { add("m them", m.t.slice(0, 500)); $("typing").textContent = ""; } break;
    case "typing": if (state === "chat") { $("typing").textContent = "Stranger is typing…"; clearTimeout(typeTimer); typeTimer = setTimeout(() => $("typing").textContent = "", 3000); } break;
    case "q": if (state === "chat" && QS[m.i]) add("q", QS[m.i], m.mine ? "You threw in a kick-off question" : "Stranger threw in a kick-off question"); break;
    case "ended": finish(REASONS[m.reason] || REASONS.left); break;
  }
}

/* connection with auto-reconnect */
function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { up = true; retry = 1000; $("dot").classList.remove("off"); $("noRoom").classList.add("hide"); refreshGo(); clearInterval(pingTimer); pingTimer = setInterval(() => send({ type: "ping" }), 25000); if (state === "search") startSearch(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m.type === "string") onMsg(m); };
  ws.onclose = () => {
    up = false; clearInterval(pingTimer); $("dot").classList.add("off"); $("online").textContent = "Offline"; $("noRoom").classList.remove("hide"); refreshGo();
    finish("Connection lost. You've been disconnected from this fan.");
    setTimeout(connect, retry); retry = Math.min(retry * 2, 15000);
  };
}
connect();

/* controls */
$("go").onclick = startSearch;
$("cancel").onclick = () => { send({ type: "cancel" }); show("home"); };
$("next").onclick = () => { if (state === "chat") add("sys", "You moved on."); startSearch(); };
$("end").onclick = () => { if (state === "chat") { send({ type: "leave" }); finish("You ended the chat."); } else show("home"); };
$("qBtn").onclick = () => { if (state === "chat") send({ type: "q" }); };
$("form").onsubmit = e => { e.preventDefault(); const t = $("msg").value.trim().slice(0, 500); if (!t || state !== "chat") return; if (send({ type: "msg", t })) { add("m me", t); $("msg").value = ""; } else add("sys", "That message didn't send."); };
$("msg").oninput = () => { const n = Date.now(); if (state === "chat" && n - lastType > 2000) { lastType = n; send({ type: "typing" }); } };
}
