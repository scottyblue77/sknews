// node --test tests/github.test.mjs  (prüft /api/github: nur angemeldet, nur erlaubte Dateien, Token bleibt auf dem Server)
import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import { test } from "node:test";
import { erlaubt, onRequestGet, onRequestPost } from "../functions/api/github.js";

const { privateKey, publicKey } = nodeCrypto.generateKeyPairSync("ed25519");
const PUB = Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url").toString("base64url");
const note = (c) => { const p = Buffer.from(JSON.stringify(c)).toString("base64url"); return `${p}.${nodeCrypto.sign(null, Buffer.from(p), privateKey).toString("base64url")}`; };
const later = Math.floor(Date.now() / 1000) + 3600;
const admin = `skz_sso=${note({ sub: "Sebastian", role: "admin", exp: later })}`;
const req = (body, cookie = admin, origin) => new Request("https://news.skzone.de/api/github", {
  method: "POST", body: JSON.stringify(body), headers: { cookie, ...(origin ? { origin } : {}) } });
const env = { SKNEWS_TOKEN: "geheim" };

test("erlaubte Pfade", () => {
  assert.equal(erlaubt("/contents/docs/data/wissen.json?ref=main", "GET"), "/contents/docs/data/wissen.json?ref=main");
  assert.equal(erlaubt("/contents/config/interests.json", "PUT"), "/contents/config/interests.json");
  assert.equal(erlaubt("/actions/workflows/collect.yml/dispatches", "POST"), "/actions/workflows/collect.yml/dispatches");
  assert.equal(erlaubt("/contents/functions/api/github.js", "PUT"), null);
  assert.equal(erlaubt("/contents/docs/data/../../x.json", "GET"), null);
  assert.equal(erlaubt("/contents/docs/data/wissen.json", "DELETE"), null);
  assert.equal(erlaubt("/actions/workflows/collect.yml/dispatches", "GET"), null);
});

test("Status zeigt, ob Server-Sync geht", async () => {
  const r = await onRequestGet({ request: new Request("https://news.skzone.de/api/github", { headers: { cookie: admin } }), env, ssoKey: PUB });
  assert.deepEqual(await r.json(), { ok: true, angemeldet: true, token: true });
  const r2 = await onRequestGet({ request: new Request("https://news.skzone.de/api/github"), env, ssoKey: PUB });
  assert.equal((await r2.json()).ok, false);
});

test("abgelehnt: nicht angemeldet, falsche Rolle, fremde Herkunft, verbotener Pfad", async () => {
  const fetchImpl = () => { throw new Error("darf GitHub nicht erreichen"); };
  const body = { path: "/contents/docs/data/wissen.json", method: "GET" };
  assert.equal((await onRequestPost({ request: req(body, ""), env, ssoKey: PUB, fetchImpl })).status, 401);
  assert.equal((await onRequestPost({ request: req(body, `skz_sso=${note({ sub: "k", role: "viewer", exp: later })}`), env, ssoKey: PUB, fetchImpl })).status, 401);
  assert.equal((await onRequestPost({ request: req(body, admin, "https://boese.example"), env, ssoKey: PUB, fetchImpl })).status, 403);
  assert.equal((await onRequestPost({ request: req({ path: "/contents/README.md", method: "PUT", body: { content: "eA==" } }), env, ssoKey: PUB, fetchImpl })).status, 403);
  assert.equal((await onRequestPost({ request: req(body), env: {}, ssoKey: PUB, fetchImpl })).status, 503);
});

test("schreibt immer auf main mit Server-Token", async () => {
  let seen;
  const fetchImpl = async (url, opts) => { seen = { url, opts }; return Response.json({ content: { sha: "neu" } }); };
  const r = await onRequestPost({ request: req({ path: "/contents/docs/data/wissen.json", method: "PUT", body: { message: "Wissen", content: "e30K", sha: "alt", branch: "andere" } }), env, ssoKey: PUB, fetchImpl });
  assert.equal(r.status, 200);
  assert.equal(seen.url, "https://api.github.com/repos/scottyblue77/sknews/contents/docs/data/wissen.json");
  assert.equal(seen.opts.headers.authorization, "Bearer geheim");
  assert.deepEqual(JSON.parse(seen.opts.body), { message: "Wissen", content: "e30K", branch: "main", sha: "alt" });
});
