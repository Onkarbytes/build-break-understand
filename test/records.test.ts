import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteLink, reportId } from "@/lib/challenge";
import { missionsFrom, signalFor, type MissionSource } from "@/lib/missions";
import { marksIn, parseT, toSeconds } from "@/lib/timestamps";

/* ---------- challenge links ---------- */

test("quoteLink: a text fragment that lands on the quoted words", () => {
  assert.equal(quoteLink("/journal/x", "The frame rate sat low"), "/journal/x#:~:text=The%20frame%20rate%20sat%20low");
  // "-" separates the fragment's own parts and brackets would end a Markdown link, so both are encoded
  assert.equal(quoteLink("/j", "a well-known (fix)"), "/j#:~:text=a%20well%2Dknown%20%28fix%29");
  // long quotes become start,end so the address stays short
  assert.equal(quoteLink("/j", "one two three four five six seven eight nine ten"), "/j#:~:text=one%20two%20three%20four,seven%20eight%20nine%20ten");
  assert.equal(quoteLink("/j", "single"), "/j", "one word: just the page");
  assert.equal(quoteLink("/failures#F-001", "two words"), "/failures#F-001", "already has a fragment");
});

test("reportId: the same claim on the same page always gets the same number", () => {
  const a = reportId("/journal/x", "The frame rate");
  assert.match(a, /^AR-[0-9A-Z]{4}$/);
  assert.equal(reportId("/journal/x?t=12#top", "  the FRAME rate "), a, "query, hash, case and outer spaces don't matter");
  assert.notEqual(reportId("/journal/y", "The frame rate"), a);
});

/* ---------- video moments ---------- */

test("timestamps in every shape people write them", () => {
  assert.equal(toSeconds("1:42"), 102);
  assert.equal(toSeconds("01:02:03"), 3723);
  assert.ok(Number.isNaN(toSeconds("1:99")));
  for (const v of ["102", "1:42", "1m42s", "0h1m42s"]) assert.equal(parseT(v), 102, v);
  for (const v of ["", "abc", "1:2:3:4", "-5", "1m-2s"]) assert.ok(Number.isNaN(parseT(v)), v);
});

test("marksIn reads log lines and skips code blocks", () => {
  const body = "Intro at 0:30 is not a line.\n\n- 1:42 First break\n1. [2:05] Second — with a [link](https://x.example)\n\n```\n3:00 inside code\n```\n- 0:10 Cold open";
  assert.deepEqual(marksIn(body).map((m) => [m.t, m.text]), [[10, "Cold open"], [102, "First break"], [125, "Second — with a link"]]);
});

/* ---------- mission board ---------- */

const NOW = Date.parse("2026-12-01T12:00:00Z");
const post = (o: Partial<MissionSource>): MissionSource => ({
  kind: "projects", slug: "p", title: "P", summary: "", status: "building", discipline: "", date: "2026-11-01", updated: "", tags: [], failures: [], ...o,
});

test("signal fades with time since the last update", () => {
  assert.deepEqual([0, 14, 15, 45, 46, 90, 91].map((d) => signalFor(d).label), ["Live", "Live", "Steady", "Steady", "Fading", "Fading", "Lost signal"]);
  assert.equal(signalFor(null).label, "Not launched");
});

test("missionsFrom: phases, freshness, open failures and the standing missions", () => {
  const ms = missionsFrom([
    post({ slug: "a", title: "A", updated: "2026-11-30", failures: [{ status: "fixed" }, { status: "broke" }] }),
    post({ slug: "b", title: "B", status: "shipped", date: "2026-08-01" }),
    post({ kind: "research", slug: "c", title: "C", status: "question", date: "2026-11-20" }),
    post({ kind: "journal", slug: "j", title: "Not a mission" }),
  ], NOW, "2026-12-01");
  const by = Object.fromEntries(ms.map((m) => [m.name, m]));
  assert.equal(by.A.phase, "broke", "an open failure puts a building mission in Broke");
  assert.equal(by.A.open, 1);
  assert.equal(by.A.signal.label, "Live");
  assert.equal(by.B.phase, "understood");
  assert.equal(by.B.signal.label, "Lost signal");
  assert.equal(by.C.phase, "planned");
  assert.equal(by["Not a mission"], undefined, "journal posts aren't missions");
  assert.ok(by.Prometheus && by.Prometheus.days === null, "Prometheus stands on the pad until it has a post");
  assert.equal(by["This site"].updated, "2026-12-01", "the site's mission is as fresh as its last commit");
  // most recently active first, unlaunched last
  assert.equal(ms[ms.length - 1].name, "Prometheus");
  // publishing a project at the same address replaces the standing one
  const replaced = missionsFrom([post({ slug: "prometheus", title: "Prometheus v1", updated: "2026-11-29" })], NOW, "");
  assert.equal(replaced.filter((m) => /Prometheus/.test(m.name)).length, 1);
  assert.equal(replaced.find((m) => /Prometheus/.test(m.name))?.name, "Prometheus v1");
});
