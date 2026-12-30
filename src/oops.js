// Error-report relay (SCJG Self-Healing Loop, rule 2). The page posts its scrubbed report here and this Worker
// passes it on, so the browser never contacts PostHog and PostHog never sees the visitor's IP address or headers.
// Everything is checked again: only the fields below leave, each limited to its own pattern. Nothing is stored.
const POSTHOG = "https://us.i.posthog.com/i/v0/e/";
const TOKEN = "phc_BisZYySKCHeizSHxYjbNzCSp9pkfdD5KX5qYD2hyWhSA"; // public write-only project token, not a secret
const APP = "chronorail";
const MAX_BYTES = 8192;

const SCRUB = [
  [/\/(?:Users|home)\/[^/\s]+/g, "~"],
  [/[A-Za-z]:\\Users\\[^\\\s]+/g, "~"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>"],
  [/[?#][^\s)]*/g, ""],
];
const scrub = (s) => SCRUB.reduce((t, [re, r]) => t.replace(re, r), typeof s === "string" ? s : "");
const FRAME = /^\s*at \S.*:\d+:\d+\)?$|^[^@\s]*@\S+:\d+:\d+$|^https?:\/\/\S+:\d+:\d+$/;

/** The report with only known fields in known shapes, or null. */
export function clean(b) {
  if (!b || typeof b !== "object" || typeof b.type !== "string") return null;
  return {
    type: /^[A-Za-z]{0,40}(?:Error|Exception|Rejection)$/.test(b.type) ? b.type : "Error",
    message: scrub(b.message).replace(/https?:\/\/\S+/g, "<url>").slice(0, 500),
    stack: scrub(b.stack).split("\n").filter((l) => FRAME.test(l)).join("\n").slice(0, 2000),
    path: typeof b.path === "string" && /^\/[\w./-]{0,120}$/.test(b.path) ? b.path : "/",
    build: typeof b.build === "string" && /^[\w.-]{1,24}$/.test(b.build) ? b.build : "",
  };
}

const answer = (status) => new Response(null, { status, headers: { "cache-control": "no-store" } });

/** POST /api/oops. Answers before PostHog does; a lost report is never retried. */
export async function oops(req, ctx, post = fetch) {
  if (req.method !== "POST") return answer(405);
  if (req.headers.get("origin") !== new URL(req.url).origin) return answer(403);
  if (req.headers.get("sec-gpc") === "1") return answer(204);
  if (!(Number(req.headers.get("content-length")) <= MAX_BYTES)) return answer(413);
  let r = null;
  try {
    const text = await req.text();
    if (text.length <= MAX_BYTES) r = clean(JSON.parse(text));
  } catch { /* not JSON */ }
  if (!r) return answer(400);
  const body = JSON.stringify({
    api_key: TOKEN, event: "$exception", distinct_id: crypto.randomUUID(), // used once, never kept
    properties: {
      $process_person_profile: false, $geoip_disable: true, $ip: null,
      $exception_list: [{ type: r.type, value: r.message, stacktrace: { type: "raw", frames: [] }, mechanism: { handled: false } }],
      $exception_message: r.message, stack: r.stack, app: APP, build: r.build, path: r.path,
    },
  });
  ctx.waitUntil(post(POSTHOG, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(5000) })
    .then((x) => x.body?.cancel()).catch(() => {}));
  return answer(204);
}
