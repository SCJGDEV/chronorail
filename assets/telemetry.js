/* ChronoRail anonymous error reports (telemetry Option A, Silas 2026-11-29).
   Same reporter as chronoware.si. No SDK, no cookies, no storage, no account, no location:
   one random id per page load, never saved. Sends only script errors (type, scrubbed message,
   stack lines), the page path and the site version. A rejected promise can carry text from anywhere,
   so it sends its type and stack lines, never its message. Off with Global Privacy Control, and on
   any host other than chronorail.si unless ?telemetry=1.
   PostHog project token: a public write-only key, safe in client code (PostHog's own wording).
   Keep in step with the Privacy Notice in assets/legal.js: a new field means a privacy-text edit. */
(function () {
  "use strict";
  var TOKEN = "phc_BisZYySKCHeizSHxYjbNzCSp9pkfdD5KX5qYD2hyWhSA";
  var URL_CAPTURE = "https://us.i.posthog.com/i/v0/e/";
  var APP = "chronorail";
  var BUILD = "cr-v22";
  var MAX_PER_PAGE = 5;
  var REJECTED = "unhandled promise rejection";
  var SCRUB = [
    [/\/Users\/[^\/\s]+/g, "~"],
    [/[A-Za-z]:\\Users\\[^\\\s]+/g, "~"],
    [/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>"],
    [/\?[^\s)]*/g, ""],
    [/#[^\s)]*/g, ""] /* share links (#shared-<ids>) stay out */
  ];
  function scrub(s) {
    var t = String(s == null ? "" : s);
    for (var i = 0; i < SCRUB.length; i++) t = t.replace(SCRUB[i][0], SCRUB[i][1]);
    return t.slice(0, 2000);
  }
  /* Only the "at file:line:col" lines of a stack: its first line repeats the message. Chromium and Firefox / Safari forms. */
  function frames(stack) {
    return String(stack == null ? "" : stack).split("\n").filter(function (l) {
      return /^\s*at \S.*:\d+:\d+\)?$|^[^@\s]*@\S+:\d+:\d+$/.test(l);
    }).join("\n");
  }
  function on() {
    if (navigator.globalPrivacyControl === true) return false;
    return location.hostname === "chronorail.si" || /[?&]telemetry\b/.test(location.search);
  }
  var pageId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Math.random()).slice(2);
  var sent = 0, seen = {};
  function report(type, message, stack) {
    if (sent >= MAX_PER_PAGE || !on()) return;
    var value = scrub(message).replace(/https?:\/\/\S+/g, "<url>"), where = scrub(stack), key = type + "|" + value + "|" + where.split("\n")[0];
    if (seen[key]) return;
    seen[key] = 1; sent++;
    var body = JSON.stringify({
      api_key: TOKEN, event: "$exception", distinct_id: pageId,
      properties: {
        $process_person_profile: false,
        $geoip_disable: true,
        $exception_list: [{ type: type, value: value, stacktrace: { type: "raw", frames: [] }, mechanism: { handled: false } }],
        $exception_message: value,
        stack: where, app: APP, build: BUILD, path: location.pathname
      }
    });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(URL_CAPTURE, new Blob([body], { type: "text/plain" })))) {
        fetch(URL_CAPTURE, { method: "POST", body: body, keepalive: true, mode: "no-cors" }).catch(function () {});
      }
    } catch (e) { /* never let reporting break the page */ }
  }
  window.addEventListener("error", function (e) {
    var err = e.error;
    report((err && err.name) || "Error", (err && err.message) || e.message, frames(err && err.stack) || (e.filename + ":" + e.lineno + ":" + e.colno));
  });
  window.addEventListener("unhandledrejection", function (e) {
    /* Anything that isn't an Error could name itself with free text, so it gets a fixed type. */
    var err = e.reason instanceof Error ? e.reason : null;
    report((err && err.name) || "UnhandledRejection", REJECTED, frames(err && err.stack));
  });
})();
