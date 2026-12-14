// Meta (Facebook Page) scheduling through the Graph API.
// Pages come from META_PAGES: a JSON list like [{"id":"123","name":"Sripad","token":"EAA..."}].
// Each approved Facebook draft is scheduled on every Page in the list.
// Instagram is not sent from here: Instagram posts need an image or video, which Postazy doesn't add yet.
const GRAPH = "https://graph.facebook.com/v21.0";
const MIN_LEAD_S = 10 * 60;            // Meta needs scheduled posts at least 10 minutes ahead
const MAX_LEAD_S = 75 * 24 * 60 * 60;  // and at most 75 days ahead

// Reads the Page list once per call so a change in the environment takes effect after a restart.
function getPages() {
  const raw = process.env.META_PAGES;
  if (!raw) return [];
  let pages;
  try { pages = JSON.parse(raw); } catch (e) { throw new Error("META_PAGES is not valid JSON."); }
  if (!Array.isArray(pages)) throw new Error("META_PAGES must be a list.");
  return pages.filter((p) => p && p.id && p.token).map((p) => ({ id: String(p.id), name: p.name || String(p.id), token: p.token }));
}

const facebookConfigured = () => getPages().length > 0;

// Creates an unpublished post on one Page that Meta publishes at the draft's time. Returns Meta's post id.
async function scheduleFacebook(draft, page) {
  const now = Math.floor(Date.now() / 1000);
  let when = Math.floor(new Date(draft.scheduledFor).getTime() / 1000);
  if (when - now < MIN_LEAD_S) when = now + MIN_LEAD_S;
  if (when - now > MAX_LEAD_S) throw new Error("Facebook only schedules up to 75 days ahead.");

  const body = new URLSearchParams({
    message: draft.text,
    published: "false",
    scheduled_publish_time: String(when),
    access_token: page.token
  });
  const res = await fetch(`${GRAPH}/${page.id}/feed`, { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) throw new Error((data.error && data.error.message) || "Facebook rejected the post.");
  return data.id;
}

module.exports = { facebookConfigured, getPages, scheduleFacebook };
