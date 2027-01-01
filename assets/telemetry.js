/* ChronoRail anonymous error reports (telemetry Option A, Silas 2026-11-29).
   Same reporter as chronoware.si. No SDK, no cookies, no storage, no account, no location,
   no id of any kind. Sends only script errors (type, scrubbed message,
   stack lines), the page path and the site version. A rejected promise can carry text from anywhere,
   so it sends its type and stack lines, never its message. Off with Global Privacy Control, and on
   any host other than chronorail.si unless ?telemetry=1.
   Reports go to our own Worker (src/oops.js), which passes them to PostHog without the visitor's IP address.
   Keep in step with the Privacy Notice in assets/legal.js: a new field means a privacy-text edit. */
(function () {
  "use strict";
  var BUILD = "cr-v23";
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
  var sent = 0, seen = {};
  function report(type, message, stack) {
    if (sent >= MAX_PER_PAGE || !on()) return;
    var value = scrub(message).replace(/https?:\/\/\S+/g, "<url>"), where = scrub(stack), key = type + "|" + value + "|" + where.split("\n")[0];
    if (seen[key]) return;
    seen[key] = 1; sent++;
    var body = JSON.stringify({ type: type, message: value, stack: where, path: location.pathname, build: BUILD });
    try {
      /* fetch, not sendBeacon: iOS Safari sends sendBeacon with "Origin: null", which the Worker refuses. */
      fetch("/api/oops", { method: "POST", body: body, keepalive: true, credentials: "omit" }).catch(function () {});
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
