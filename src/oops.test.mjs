import test from "node:test";
import assert from "node:assert/strict";
import { clean, oops } from "./oops.js";

const URL_ = "https://site.test/api/oops";
const good = { type: "TypeError", message: "x is null", stack: "    at f (https://site.test/a.js:1:2)", path: "/", build: "b-1" };
const send = async (body, { origin = "https://site.test", method = "POST", headers = {} } = {}) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const calls = [], waits = [];
  const req = new Request(URL_, { method, headers: { ...(origin ? { origin } : {}), "content-length": String(text.length), "cf-connecting-ip": "203.0.113.9", cookie: "a=SECRET", "user-agent": "SECRET-UA", ...headers }, ...(method === "POST" ? { body: text } : {}) });
  const res = await oops(req, { waitUntil: (p) => waits.push(p) }, async (...a) => { calls.push(a); return new Response("ok"); });
  await Promise.all(waits);
  return { status: res.status, calls };
};

test("a good report goes on without the visitor's IP address, cookie or browser", async () => {
  const { status, calls } = await send(good);
  assert.equal(status, 204);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1].headers, { "content-type": "application/json" });
  assert.doesNotMatch(calls[0][1].body, /203\.0\.113\.9|SECRET/);
  const p = JSON.parse(calls[0][1].body).properties;
  assert.equal(p.$exception_list[0].type, "TypeError");
  assert.equal(p.$ip, null);
  assert.equal(p.stack, good.stack);
});

test("refused: other site, no origin, null origin, GET, too large, not JSON, no type", async () => {
  const cases = [
    [good, { origin: "https://evil.test" }, 403], [good, { origin: null }, 403], [good, { origin: "null" }, 403],
    [good, { method: "GET" }, 405], ["x".repeat(9000), {}, 413], ["{", {}, 400], [{ message: "x" }, {}, 400],
  ];
  for (const [b, o, want] of cases) {
    const { status, calls } = await send(b, o);
    assert.equal(status, want);
    assert.equal(calls.length, 0);
  }
});

test("Global Privacy Control: nothing goes on", async () => {
  const { status, calls } = await send(good, { headers: { "sec-gpc": "1" } });
  assert.equal(status, 204);
  assert.equal(calls.length, 0);
});

test("every field is checked again and unknown fields are dropped", () => {
  const c = clean({ type: "Joe Smith", message: "at https://x.si/p?tok=SECRET for joe@secret.com in /Users/joe/x", stack: "TypeError: SECRET\n at SECRET\n    at f (https://x.si/a.js?t=SECRET:1:2)\ng@https://x.si/a.js:3:4\nhttps://x.si/a.js:5:6", path: "/a?SECRET", build: "SECRET TEXT", email: "SECRET" });
  assert.doesNotMatch(JSON.stringify(c), /SECRET|joe/i);
  assert.equal(c.type, "Error");
  assert.equal(c.path, "/");
  assert.match(c.stack, /g@https:\/\/x\.si\/a\.js:3:4\nhttps:\/\/x\.si\/a\.js:5:6$/);
});
