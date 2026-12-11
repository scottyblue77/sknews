// Speichern ins Repo ohne GitHub-Token im Browser (Cloudflare Pages Function, /api/github).
//
// Das Dashboard speichert Themen, Gespräche (Info-Welt) und Bewertungen in drei Dateien im Repo. Früher ging das nur
// mit einem Token, den man in jedem Browser einzeln eintragen musste; ohne ihn blieb alles im Browser und die Info-Welt
// füllte sich nie dauerhaft. Diese Function reicht genau diese Zugriffe an GitHub weiter, mit einem Token, der nur bei
// Cloudflare liegt:
//   Cloudflare → Workers & Pages → sknews → Einstellungen → Variablen und Geheimnisse (Production):
//   SKNEWS_TOKEN (Secret) = Fine-grained Token nur für dieses Repo, Contents: Read and write, Actions: Read and write.
//   Optional GITHUB_REPO (Standard scottyblue77/sknews).
//
// Nur angemeldete DataWrangler-Benutzer (gleiches Cookie wie die Seite, siehe _middleware.js) und nur diese Pfade:
//   GET/PUT /contents/config/interests.json | docs/data/feedback.json | docs/data/wissen.json   (immer Branch main)
//   POST    /actions/workflows/collect.yml/dispatches                                             (neuer Abruf)
//
// GET  /api/github             → {ok: true|false, angemeldet}  (ob das Dashboard den Server zum Speichern nutzen kann)
// POST /api/github {path, method, body}  → Antwort von GitHub mit gleichem Status

import { signedIn } from "../_middleware.js";

const FILES = ["config/interests.json", "docs/data/feedback.json", "docs/data/wissen.json"];
const DISPATCH = "/actions/workflows/collect.yml/dispatches";

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

// Prüft Pfad und Methode gegen die Liste oben. Gibt den GitHub-Pfad zurück oder null.
export function erlaubt(path, method){
  path = String(path || "");
  method = String(method || "GET").toUpperCase();
  if (path === DISPATCH) return method === "POST" ? path : null;
  const m = path.match(/^\/contents\/([\w./-]+?)(\?ref=main)?$/);
  if (!m || !FILES.includes(m[1]) || m[1].includes("..")) return null;
  if (method === "GET") return `/contents/${m[1]}?ref=main`;
  if (method === "PUT") return `/contents/${m[1]}`;
  return null;
}

// ssoKey nur für Tests (eigener Schlüssel), sonst der öffentliche Schlüssel von DataWrangler aus _middleware.js
async function wer(request, env, ssoKey){
  return signedIn(request.headers.get("cookie"), ssoKey, Date.now(), env.SSO_ROLES);
}

export async function onRequestGet({ request, env, ssoKey }){
  const claims = await wer(request, env, ssoKey);
  return json({ ok: !!(claims && env.SKNEWS_TOKEN), angemeldet: !!claims, token: !!env.SKNEWS_TOKEN });
}

export async function onRequestPost({ request, env, fetchImpl = fetch, ssoKey }){
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ message: "fremde Herkunft" }, 403);
  if (!(await wer(request, env, ssoKey))) return json({ message: "nicht angemeldet" }, 401);
  if (!env.SKNEWS_TOKEN) return json({ message: "SKNEWS_TOKEN fehlt bei Cloudflare" }, 503);

  let b;
  try { b = await request.json(); } catch { return json({ message: "kein JSON" }, 400); }
  const method = String(b?.method || "GET").toUpperCase();
  const path = erlaubt(b?.path, method);
  if (!path) return json({ message: "Pfad nicht erlaubt" }, 403);

  let body;
  if (method === "PUT") {
    const x = b.body || {};
    if (typeof x.content !== "string" || x.content.length > 4_000_000) return json({ message: "Inhalt fehlt oder zu groß" }, 400);
    body = JSON.stringify({ message: String(x.message || "Dashboard").slice(0, 120), content: x.content, branch: "main", ...(x.sha ? { sha: String(x.sha) } : {}) });
  } else if (method === "POST") {
    body = JSON.stringify({ ref: "main" });
  }

  const repo = env.GITHUB_REPO || "scottyblue77/sknews";
  const r = await fetchImpl(`https://api.github.com/repos/${repo}${path}`, {
    method, body,
    headers: { authorization: `Bearer ${env.SKNEWS_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "sknews-dashboard",
      ...(body ? { "content-type": "application/json" } : {}) },
  });
  if (r.status === 204) return new Response(null, { status: 204 });
  const text = await r.text();
  return new Response(text, { status: r.status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
