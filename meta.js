// Meta (Facebook Page) scheduling through the Graph API.
// Needs two environment variables: META_PAGE_ID and META_PAGE_TOKEN (a Page access token).
// Instagram is not sent from here: Instagram posts need an image or video, which Postazy doesn't add yet.
const GRAPH = "https://graph.facebook.com/v21.0";
const MIN_LEAD_S = 10 * 60;            // Meta needs scheduled posts at least 10 minutes ahead
const MAX_LEAD_S = 75 * 24 * 60 * 60;  // and at most 75 days ahead

const facebookConfigured = () => Boolean(process.env.META_PAGE_ID && process.env.META_PAGE_TOKEN);

// Creates an unpublished Page post that Meta publishes at the draft's time. Returns Meta's post id.
async function scheduleFacebook(draft) {
  const now = Math.floor(Date.now() / 1000);
  let when = Math.floor(new Date(draft.scheduledFor).getTime() / 1000);
  if (when - now < MIN_LEAD_S) when = now + MIN_LEAD_S;
  if (when - now > MAX_LEAD_S) throw new Error("Facebook only schedules up to 75 days ahead.");

  const body = new URLSearchParams({
    message: draft.text,
    published: "false",
    scheduled_publish_time: String(when),
    access_token: process.env.META_PAGE_TOKEN
  });
  const res = await fetch(`${GRAPH}/${process.env.META_PAGE_ID}/feed`, { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) throw new Error((data.error && data.error.message) || "Facebook rejected the post.");
  return data.id;
}

module.exports = { facebookConfigured, scheduleFacebook };
