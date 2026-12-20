const COOKIE = "orange_archive_session";
const encoder = new TextEncoder();

function reply(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
function toBase64Url(buffer) {
  let binary = "";
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function authenticated(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const raw = (request.headers.get("Cookie") || "").split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="));
  if (!raw) return false;
  const token = decodeURIComponent(raw.slice(COOKIE.length + 1));
  const [expires, signature, extra] = token.split(".");
  if (extra || !expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Math.floor(Date.now() / 1000)) return false;
  const expected = await hmac(expires, env.ADMIN_PASSWORD);
  return signature === expected;
}
function sessionCookie(value, age) {
  return `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
}
async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}
function validHttpUrl(value, optional = false) {
  if (optional && !value) return true;
  try { const u = new URL(value); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}
async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/login" && request.method === "POST") {
    const input = await readBody(request);
    if (!env.ADMIN_PASSWORD || !input || input.password !== env.ADMIN_PASSWORD) return reply({ error: "비밀번호가 올바르지 않습니다." }, 401);
    const expiry = String(Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60);
    const token = `${expiry}.${await hmac(expiry, env.ADMIN_PASSWORD)}`;
    return reply({ ok: true }, 200, { "set-cookie": sessionCookie(token, 7 * 24 * 60 * 60) });
  }
  if (pathname === "/api/logout" && request.method === "POST") {
    return reply({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
  }
  if (pathname === "/api/admin-check" && request.method === "GET") {
    return (await authenticated(request, env)) ? reply({ ok: true }) : reply({ error: "로그인이 필요합니다." }, 401);
  }
  if (pathname === "/api/data" && request.method === "GET") {
    const [items, settings] = await Promise.all([
      env.DB.prepare("SELECT id,type,data,created_at,updated_at FROM items ORDER BY created_at DESC").all(),
      env.DB.prepare("SELECT key,value FROM settings").all()
    ]);
    return reply({
      items: items.results.map(row => ({ ...row, data: JSON.parse(row.data) })),
      settings: Object.fromEntries(settings.results.map(row => [row.key, row.value]))
    });
  }
  if (!(await authenticated(request, env))) return reply({ error: "관리자 로그인이 필요합니다." }, 401);

  if (pathname === "/api/items" && request.method === "POST") {
    const input = await readBody(request);
    if (!input || !["notice", "character", "diary"].includes(input.type) || !input.data || typeof input.data !== "object") return reply({ error: "입력값을 확인해 주세요." }, 400);
    if (input.type === "character") {
      if (!input.data.title || !validHttpUrl(input.data.image) || !Array.isArray(input.data.sites)) return reply({ error: "캐릭터 제목, 이미지 URL, 제작 사이트 목록을 확인해 주세요." }, 400);
      if (input.data.sites.some(site => !site.name || !validHttpUrl(site.url))) return reply({ error: "제작 사이트 이름과 URL을 확인해 주세요." }, 400);
    }
    const id = crypto.randomUUID(), now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO items(id,type,data,created_at,updated_at) VALUES(?,?,?,?,?)")
      .bind(id, input.type, JSON.stringify(input.data), now, now).run();
    return reply({ ok: true, id });
  }
  const match = pathname.match(/^\/api\/items\/([a-f0-9-]+)$/i);
  if (match && request.method === "PATCH") {
    const input = await readBody(request);
    if (!input || !input.data || typeof input.data !== "object") return reply({ error: "입력값을 확인해 주세요." }, 400);
    if (input.type && !["notice", "character", "diary"].includes(input.type)) return reply({ error: "잘못된 분류입니다." }, 400);
    await env.DB.prepare("UPDATE items SET data=?,updated_at=? WHERE id=?")
      .bind(JSON.stringify(input.data), new Date().toISOString(), match[1]).run();
    return reply({ ok: true });
  }
  if (match && request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM items WHERE id=?").bind(match[1]).run();
    return reply({ ok: true });
  }
  if (pathname === "/api/settings" && request.method === "PUT") {
    const input = await readBody(request);
    if (!input || typeof input.intro !== "string" || typeof input.askUrl !== "string" || !validHttpUrl(input.askUrl)) return reply({ error: "소개글 또는 ASK URL을 확인해 주세요." }, 400);
    for (const key of ["intro", "askUrl"]) {
      await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
        .bind(key, input[key]).run();
    }
    return reply({ ok: true });
  }
  return reply({ error: "요청을 찾을 수 없습니다." }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await handleApi(request, env); }
      catch (error) { return reply({ error: "서버 처리 중 오류가 발생했습니다." }, 500); }
    }
    return env.ASSETS.fetch(request);
  }
};
