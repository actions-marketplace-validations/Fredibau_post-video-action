// GitHub Action entry: schedule one video to TikTok, Instagram Reels and YouTube Shorts with the PostReplay API.
// Reads its inputs from PR_* environment variables (set in action.yml). Node 18+, no dependencies.
import { readFile, appendFile } from "node:fs/promises";
import { basename } from "node:path";

const API = process.env.POSTREPLAY_API ?? "https://www.postreplay.com/api/v1";
const env = name => (process.env[name] ?? "").trim();
const yes = name => env(name).toLowerCase() === "true";
class Stop extends Error {}

main().catch(e => {
  if (!(e instanceof Stop)) { console.log(`::error::${e.message ?? e}`); process.exitCode = 1; }
});

async function main() {
  const token = env("PR_TOKEN");
  if (!token) fail("The token input is empty. Add a repository secret with a PostReplay access token (https://www.postreplay.com/agents).");
  const file = env("PR_FILE"), at = env("PR_AT");
  let mediaId = env("PR_MEDIA");
  if (!file && !mediaId) fail("Set file (path to the MP4) or media-id.");
  if (!at) fail("Set at: an ISO time like 2027-01-12T18:00, or now.");

  const targets = [];
  if (env("PR_TIKTOK")) targets.push({ platform: "tiktok", account: env("PR_TIKTOK") });
  if (env("PR_INSTAGRAM")) targets.push({ platform: "instagram", account: env("PR_INSTAGRAM") });
  if (env("PR_YOUTUBE")) {
    if (!env("PR_TITLE")) fail("YouTube needs youtube-title.");
    targets.push({ platform: "youtube", account: env("PR_YOUTUBE"), title: env("PR_TITLE"), made_for_kids: false });
  }
  if (!targets.length) fail("Name at least one account: tiktok, instagram or youtube.");

  const call = async (method, path, body, headers = {}) => {
    const json = !(body instanceof Uint8Array);
    const res = await fetch(API + path, {
      method, body: json ? JSON.stringify(body) : body,
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "postreplay-github-action", ...(json && { "Content-Type": "application/json" }), ...headers },
    });
    const data = await res.json().catch(() => ({}));
    // 207 and 422 still carry the post with an error per target; anything else outside 2xx is an error.
    if (!res.ok && res.status !== 422) fail(`${method} ${path} → ${res.status}: ${data.error?.message ?? JSON.stringify(data)}`);
    return data;
  };

  if (!mediaId) {
    const media = await call("POST", "/media", await readFile(file), { "Content-Type": "video/mp4", "X-Filename": basename(file) });
    mediaId = media.media_id;
    console.log(`Uploaded ${mediaId}`);
  }
  await output("media-id", mediaId);

  const post = {
    media_id: mediaId, scheduled_at: at, caption: process.env.PR_CAPTION ?? "", ai_generated: yes("PR_AI"), targets,
    ...(env("PR_TIMEZONE") && { timezone: env("PR_TIMEZONE") }), ...(env("PR_BRAND") && { brand: env("PR_BRAND") }),
  };

  const check = await call("POST", "/posts/validate", post);
  if (!check.valid) fail("Not valid:\n" + check.issues.map(i => `- ${i.field ? i.field + ": " : ""}${i.message}`).join("\n"));
  if (yes("PR_DRY_RUN")) { console.log("Valid. Nothing scheduled (dry-run)."); await output("status", "valid"); return; }

  // The Idempotency-Key makes a re-run of the same workflow run return the same post instead of posting twice.
  const created = await call("POST", "/posts", post, { "Idempotency-Key": env("PR_KEY") || `gh-${Date.now()}` });
  console.log(`${created.id}: ${created.status}`);
  for (const t of created.targets ?? []) console.log(`  ${t.platform.padEnd(9)} ${t.status}${t.error ? " - " + t.error : ""}`);
  await output("post-id", created.id);
  await output("status", created.status);
  if ((created.targets ?? []).some(t => t.error)) fail("At least one platform was refused (see above).");
}

async function output(name, value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${name}=${String(value ?? "").replace(/\r?\n/g, " ")}\n`);
}

// Report and stop by throwing, not process.exit(), so Node closes its sockets cleanly.
function fail(message) {
  for (const line of String(message).split("\n")) console.log(`::error::${line}`);
  process.exitCode = 1;
  throw new Stop();
}
