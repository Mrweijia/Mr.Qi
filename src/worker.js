import { encodeCsv } from "./csv.js";

const base = "ibm-results/";
const runPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const participantPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const armPattern = /^(ibm|pc)$/;
const sessionPattern = /^[1-6]$/;
const defaultHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};
const maxBodyBytes = 2 * 1024 * 1024;

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...defaultHeaders, ...headers } });
}

function error(message, status) {
  return json({ error: message }, status);
}

async function readJson(request) {
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      total += value.byteLength;
      if (total > maxBodyBytes) return undefined;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// 提交：不再校验签名邀请（二级密码已撤掉）。改为校验每一行记录自身的一致性。
async function collect(request, env) {
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json" || !request.body) return error("请求需要 JSON 数据。", 415);
  if (Number(request.headers.get("Content-Length")) > maxBodyBytes) return error("本次数据超过上传大小限制。", 413);

  let body;
  try { body = await readJson(request); } catch { return error("请求里的 JSON 无法读取。", 400); }
  if (body === undefined) return error("本次数据超过上传大小限制。", 413);
  if (!body || typeof body !== "object") return error("缺少答题结果。", 400);
  const { submission, rows } = body;
  if (typeof submission !== "string" || !runPattern.test(submission)) return error("提交编号无效。", 400);
  if (!Array.isArray(rows) || !rows.length || rows.length > 3500) return error("答题记录格式有误。", 400);
  if (!rows.every(row => row && typeof row === "object" && !Array.isArray(row) && Object.keys(row).length <= 100)) {
    return error("答题记录格式有误。", 400);
  }
  const first = rows[0];
  const arm = String(first.arm || "");
  const session = String(first.session || "");
  const pid = String(first.pid || "").toUpperCase();
  if (!armPattern.test(arm)) return error("组别字段有误。", 400);
  if (!sessionPattern.test(session)) return error("轮次字段有误。", 400);
  if (!participantPattern.test(pid)) return error("被试编号字段有误。", 400);
  const consistent = rows.every(row =>
    String(row.arm || "") === arm && String(row.session || "") === session && String(row.pid || "").toUpperCase() === pid
  );
  if (!consistent) return error("同一份记录里的组别/轮次/编号不一致。", 400);
  const columns = new Set(rows.flatMap(Object.keys));
  if (columns.size > 100) return error("本次答题记录字段过多。", 400);

  const key = `${base}${arm}/s${session}/${pid}/${submission}.csv`;
  const csv = encodeCsv(rows);
  const stored = await env.RESULTS.put(key, csv, {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "text/csv; charset=utf-8" },
  });
  return json({ saved: true, key }, stored ? 201 : 200);
}

async function serve(request, env, url) {
  const { pathname } = url;
  // 单链接入口：/ 直接出根 index.html（组别由编号前缀决定）
  if (pathname === "/" || pathname === "/index.html") {
    const page = await env.ASSETS.fetch(request);
    const h = new Headers(page.headers);
    for (const [name, value] of Object.entries(defaultHeaders)) h.set(name, value);
    return new Response(page.body, { status: page.status, headers: h });
  }
  if (pathname === "/run" || pathname === "/run/") {
    return new Response(null, { status: 302, headers: { ...defaultHeaders, Location: "/" } });
  }
  const match = /^\/(experiment|control)(?:\/|\/index\.html)?$/.exec(pathname);
  if (!match) return error("页面不存在。", 404);
  if (pathname !== "/" + match[1] + "/") {
    url.pathname = "/" + match[1] + "/";
    return new Response(null, { status: 302, headers: { ...defaultHeaders, Location: url.href } });
  }
  const asset = await env.ASSETS.fetch(new Request(url.toString(), request));
  const headers = new Headers(asset.headers);
  for (const [name, value] of Object.entries(defaultHeaders)) headers.set(name, value);
  return new Response(asset.body, { status: asset.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/submissions") {
        if (request.method !== "POST") return json({ error: "此接口只接受提交请求。" }, 405, { Allow: "POST" });
        if (!env.RESULTS) return error("收集服务尚未配置，请下载本地备份。", 503);
        return await collect(request, env);
      }
      return await serve(request, env, url);
    } catch {
      return error("服务暂时无法处理请求，请稍后重试。", 503);
    }
  },
};
