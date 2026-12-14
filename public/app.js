// Postazy demo: plan a week from one line, then approve the drafts.
(() => {
  const form = document.getElementById("plan-form");
  const err = document.getElementById("plan-error");
  const list = document.getElementById("drafts");
  const approveRow = document.getElementById("approve-row");
  const status = document.getElementById("status");
  const approveAll = document.getElementById("approve-all");

  const when = (iso) => new Date(iso).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });

  function render(drafts) {
    list.innerHTML = "";
    for (const d of drafts) {
      const row = document.createElement("div");
      row.className = "draft";

      const net = document.createElement("span");
      net.className = "net";
      net.textContent = d.networkName;

      const text = document.createElement("span");
      text.className = "text";
      text.textContent = d.text;

      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = d.status === "scheduled" ? "Scheduled · " + when(d.scheduledFor) : "Waiting for you · " + when(d.scheduledFor);
      if (d.error) meta.textContent += " · " + d.error;

      const btn = document.createElement("button");
      btn.className = "btn ghost small";
      btn.textContent = d.status === "scheduled" ? "Scheduled" : "Approve";
      btn.disabled = d.status === "scheduled";
      btn.addEventListener("click", () => approveOne(d.id));

      row.append(net, text, meta, btn);
      list.append(row);
    }
    const waiting = drafts.filter((d) => d.status !== "scheduled").length;
    approveRow.hidden = drafts.length === 0;
    status.textContent = waiting ? waiting + " waiting for approval" : "Everything is scheduled";
    approveAll.disabled = waiting === 0;
  }

  async function call(url, options) {
    const res = await fetch(url, options);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Something went wrong.");
    return body;
  }

  // A failed approval comes back as an error on the draft, so the list is always reloaded and the reason shows on its row.
  async function approveOne(id) {
    try { await call("api/drafts/" + id + "/approve", { method: "POST" }); } catch (e) { /* reason is shown on the row */ }
    render((await call("api/drafts")).drafts);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    err.hidden = true;
    const line = document.getElementById("line").value.trim();
    const business = document.getElementById("business").value.trim();
    try {
      const body = await call("api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line, business })
      });
      render(body.drafts);
    } catch (e) { err.hidden = false; err.textContent = e.message; }
  });

  approveAll.addEventListener("click", async () => {
    try {
      const body = await call("api/approve-all", { method: "POST" });
      render(body.drafts);
    } catch (e) { err.hidden = false; err.textContent = e.message; }
  });

  // Show anything already planned when the page loads.
  call("api/drafts").then((b) => { if (b.drafts.length) render(b.drafts); }).catch(() => {});
})();
