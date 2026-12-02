import { test } from "node:test";
import assert from "node:assert/strict";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { parseVideo } from "@/lib/embeds";
import { renderMarkdown } from "@/lib/render";
import { sanitizeHtml } from "@/lib/sanitize";
import { createSchema, fieldsSchema, paramsSchema, saveSchema } from "@/lib/studio/schema";
import { AccessDenied, requireAdmin } from "@/lib/studio/access";
import { sameOrigin } from "@/lib/studio/http";

/* ---------- XSS ---------- */

const PAYLOADS = [
  `<script>alert(1)</script>`,
  `<img src=x onerror=alert(1)>`,
  `<img src="javascript:alert(1)">`,
  `<a href="javascript:alert(1)">x</a>`,
  `<a href="JaVaScRiPt:alert(1)">x</a>`,
  `<a href="&#106;avascript:alert(1)">x</a>`,
  `<a href=" javascript:alert(1)">x</a>`,
  `<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>`,
  `<a href="vbscript:msgbox(1)">x</a>`,
  `<a href="//evil.example/x">x</a>`,
  `<svg onload=alert(1)><circle /></svg>`,
  `<iframe src="https://evil.example"></iframe>`,
  `<div style="background:url(javascript:alert(1))">x</div>`,
  `<p onclick="alert(1)">x</p>`,
  `<form action="https://evil.example"><input name=p></form>`,
  `<button class="embed-play" data-embed="javascript:alert(1)">x</button>`,
  `<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>`,
  `<noscript><p title="</noscript><img src=x onerror=alert(1)>">`,
  `<object data="x"></object><embed src="x">`,
  `<meta http-equiv="refresh" content="0;url=https://evil.example">`,
  `<base href="https://evil.example/">`,
  `<bbu-embed data-i="0" onclick="alert(1)"></bbu-embed>`,
  `[click](javascript:alert(1))`,
  `![x](javascript:alert(1))`,
  `<details open ontoggle=alert(1)>`,
];
const BAD = /<script|onerror|onload|onclick|ontoggle|javascript:|vbscript:|data:text|<iframe|<svg|<form|<object|<embed|<meta|<base|style=|data-embed="javascript|href="\/\//i;

test("sanitiser strips every HTML XSS payload", () => {
  for (const p of PAYLOADS.filter((x) => x.startsWith("<"))) { // Markdown-syntax ones are plain text until rendered (next test)
    const out = sanitizeHtml(p);
    assert.doesNotMatch(out, BAD, `payload survived: ${p} -> ${out}`);
  }
});

test("Markdown render pipeline strips XSS, raw or in Markdown", () => {
  for (const p of PAYLOADS) {
    const { html } = renderMarkdown(`Intro\n\n${p}\n\nOutro`);
    assert.doesNotMatch(html, BAD, `payload survived render: ${p} -> ${html}`);
  }
});

test("normal Markdown still renders", () => {
  const { html } = renderMarkdown("## Heading\n\n**bold** and [a link](https://github.com/Onkarbytes) and `code`\n\n```js\nconst a = 1 < 2;\n```\n\n- [x] done\n\n![alt](/posts/a.jpg)");
  assert.match(html, /<h2>Heading<\/h2>/);
  assert.match(html, /<a href="https:\/\/github.com\/Onkarbytes" target="_blank" rel="noopener noreferrer">a link<\/a>/);
  assert.match(html, /<code class="language-js">const a = 1 &lt; 2;/);
  assert.match(html, /<input type="checkbox" disabled(="")? checked(="")? \/?>/);
  assert.match(html, /<img src="\/posts\/a.jpg" alt="alt"/);
});

test("video links on their own line become trusted embeds, and only those", () => {
  const { html, videos } = renderMarkdown("Watch:\n\nhttps://youtu.be/dQw4w9WgXcQ\n\nand https://youtu.be/dQw4w9WgXcQ inline");
  assert.equal(videos.length, 1);
  assert.match(html, /data-embed="https:\/\/www.youtube-nocookie.com\/embed\/dQw4w9WgXcQ\?autoplay=1&amp;rel=0"/);
  assert.equal((html.match(/embed-play/g) ?? []).length, 1);
  // A hand-written marker can't inject anything: it maps to a found video or to nothing.
  const forged = renderMarkdown(`<bbu-embed data-i="7"></bbu-embed>`).html;
  assert.doesNotMatch(forged, /embed-play|bbu-embed/);
});

/* ---------- zod ---------- */

const good = { title: "T", date: "2026-11-30", summary: "", status: "", discipline: "", tags: ["a", "a"], cover: "", video: "", links: [], failures: [], updated: "", draft: true };

test("fields schema accepts a normal post and dedupes tags", () => {
  const r = fieldsSchema.parse(good);
  assert.deepEqual(r.tags, ["a"]);
});

test("fields schema rejects bad input", () => {
  const bad: Record<string, unknown>[] = [
    { ...good, date: "2026-02-31" }, { ...good, date: "30/11/2026" },
    { ...good, cover: "javascript:alert(1)" }, { ...good, cover: "//evil.example/x.png" }, { ...good, cover: "/../etc/passwd" },
    { ...good, cover: "http://insecure.example/x.png" },
    { ...good, video: "https://evil.example/watch?v=x" },
    { ...good, links: [{ label: "x", url: "javascript:alert(1)" }] },
    { ...good, links: [{ label: "x", url: "https://user:pw@example.com" }] },
    { ...good, discipline: "Not a discipline" },
    { ...good, title: "x".repeat(201) },
    { ...good, tags: Array.from({ length: 21 }, (_, i) => `t${i}`) },
    { ...good, extra: 1 },
    { ...good, draft: "false" },
  ];
  for (const b of bad) assert.equal(fieldsSchema.safeParse(b).success, false, JSON.stringify(b).slice(0, 120));
});

test("failures: a normal one passes, half-written ones are dropped, bad ones are refused", () => {
  const f = { what: "It broke", why: "", fix: "", status: "broke", area: "Rendering", t: "1:42" };
  assert.deepEqual(fieldsSchema.parse({ ...good, failures: [f, { ...f, what: "  " }] }).failures, [f]);
  const bad: Record<string, unknown>[] = [
    { ...f, status: "solved" }, { ...f, t: "99:99" }, { ...f, t: "1:42<img src=x>" }, { ...f, what: "x".repeat(201) },
    { ...f, area: "x".repeat(41) }, { ...f, extra: 1 },
  ];
  for (const b of bad) assert.equal(fieldsSchema.safeParse({ ...good, failures: [b] }).success, false, JSON.stringify(b).slice(0, 120));
  assert.equal(fieldsSchema.safeParse({ ...good, failures: Array.from({ length: 31 }, () => f) }).success, false, "more than 30");
  assert.equal(fieldsSchema.safeParse({ ...good, updated: "2026-02-31" }).success, false, "impossible date");
  assert.equal(fieldsSchema.safeParse({ ...good, updated: "2026-12-01" }).success, true);
});

test("video log lines become seek buttons built only from the matched digits", () => {
  const yt = parseVideo("https://youtu.be/dQw4w9WgXcQ");
  const body = "- 0:00 Cold open\n- 1:42 <img src=x onerror=alert(1)> It breaks\n- 1:02:03 \"><script>alert(1)</script>\n\nAt 4:12 inline, not a log line.";
  const { html, marks } = renderMarkdown(body, yt);
  assert.deepEqual(marks.map((m) => m.t), [0, 102, 3723]);
  assert.equal((html.match(/class="tlog-ts"/g) ?? []).length, 3);
  assert.match(html, /<button type="button" class="tlog-ts" data-t="102" aria-label="Play from 1:42">1:42<\/button>/);
  assert.doesNotMatch(html, BAD);
  assert.doesNotMatch(html, /data-t="4/, "a timestamp mid-sentence stays text");
  // no YouTube video, no log: the same lines stay plain text
  assert.doesNotMatch(renderMarkdown(body).html, /tlog-ts/);
});

test("half-typed link rows are dropped, not rejected", () => {
  assert.deepEqual(fieldsSchema.parse({ ...good, links: [{ label: "", url: "" }, { label: "Src", url: "" }] }).links, []);
});

test("save, create and params schemas", () => {
  assert.equal(saveSchema.safeParse({ fields: good, body: "x".repeat(200_001) }).success, false);
  assert.equal(saveSchema.safeParse({ fields: good, body: "ok", admin: true }).success, false);
  assert.equal(createSchema.safeParse({ kind: "journal" }).success, true);
  assert.equal(createSchema.safeParse({ kind: "users" }).success, false);
  assert.equal(paramsSchema.safeParse({ kind: "journal", id: "ok-slug" }).success, true);
  for (const id of ["../x", "a b", "A", "-x", "x-", "a'--", "x".repeat(121)]) assert.equal(paramsSchema.safeParse({ kind: "journal", id }).success, false, id);
});

/* ---------- Access JWT ---------- */

const TEAM = "https://bbu-test.cloudflareaccess.com";
const AUD = "a".repeat(64);

test("requireAdmin: valid token passes; everything else fails closed", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    if (String(url) === `${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } });
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;
  process.env.CF_ACCESS_TEAM_DOMAIN = TEAM;
  process.env.CF_ACCESS_AUD = AUD;
  process.env.ADMIN_EMAILS = "Owner@Example.com, second@example.com";
  const sign = (claims: Record<string, unknown>, opts: { key?: CryptoKey; iss?: string; aud?: string; exp?: string | number } = {}) =>
    new SignJWT({ email: "owner@example.com", type: "app", ...claims }).setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(opts.iss ?? TEAM).setAudience(opts.aud ?? AUD).setSubject("user-1").setIssuedAt().setExpirationTime(opts.exp ?? "5m")
      .sign(opts.key ?? privateKey);
  const h = (t?: string) => new Headers(t ? { "cf-access-jwt-assertion": t } : {});
  try {
    assert.deepEqual(await requireAdmin(h(await sign({}))), { email: "owner@example.com", dev: false });
    const reject = async (headers: Headers, why: string) => assert.rejects(requireAdmin(headers), AccessDenied, why);
    await reject(h(), "no token");
    await reject(h("not.a.jwt"), "garbage");
    await reject(h(await sign({}, { key: other.privateKey })), "wrong signing key");
    await reject(h(await sign({}, { iss: "https://evil.cloudflareaccess.com" })), "wrong issuer");
    await reject(h(await sign({}, { aud: "b".repeat(64) })), "wrong audience");
    await reject(h(await sign({}, { exp: Math.floor(Date.now() / 1000) - 120 })), "expired");
    await reject(h(await sign({ email: "stranger@example.com" })), "not on ADMIN_EMAILS");
    await reject(h(await sign({ email: undefined })), "no email (service token)");
    const unsigned = (await sign({})).split(".").slice(0, 2).join(".") + ".";
    await reject(h(unsigned), "alg none / stripped signature");
    process.env.ADMIN_EMAILS = "";
    await reject(h(await sign({})), "missing config fails closed");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("same-origin check blocks cross-site writes", () => {
  const req = (method: string, headers: Record<string, string>) => new Request("https://bbu.example/api/admin/posts", { method, headers });
  assert.equal(sameOrigin(req("POST", { origin: "https://bbu.example", "sec-fetch-site": "same-origin" })), true);
  assert.equal(sameOrigin(req("POST", { origin: "https://evil.example" })), false);
  assert.equal(sameOrigin(req("POST", { "sec-fetch-site": "cross-site" })), false);
  assert.equal(sameOrigin(req("PUT", {})), false);
  assert.equal(sameOrigin(req("GET", {})), true);
});
