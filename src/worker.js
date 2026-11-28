import { readInvitation } from './access.js';
import { encodeCsv } from './csv.js';

const base = 'ibm-results/';
const runPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const defaultHeaders = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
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
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  let text = '';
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

async function collect(request, env) {
  const contentType = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) return error('请求需要 JSON 数据。', 415);
  if (Number(request.headers.get('Content-Length')) > maxBodyBytes) return error('本次数据超过上传大小限制。', 413);

  let body;
  try {
    body = await readJson(request);
  } catch {
    return error('请求里的 JSON 无法读取。', 400);
  }
  if (body === undefined) return error('本次数据超过上传大小限制。', 413);
  if (!body || typeof body !== 'object') return error('缺少答题结果。', 400);
  const { invite, submission, rows } = body;
  const issued = await readInvitation(invite, env.IBM_INVITE_SECRET);
  if (!issued) return error('实验链接无效或已过期，请联系主试。', 403);
  const { arm, session, pid } = issued;
  if (typeof submission !== 'string' || !runPattern.test(submission)) return error('提交编号无效。', 400);
  if (!Array.isArray(rows) || !rows.length || rows.length > 3500 || !rows.every(row =>
    row && typeof row === 'object' && !Array.isArray(row) && Object.keys(row).length <= 100 &&
    row.arm === arm && typeof row.pid === 'string' && row.pid.toUpperCase() === pid &&
    String(row.session) === session
  )) return error('答题结果与实验链接不一致，或记录格式有误。', 400);

  const columns = new Set(rows.flatMap(Object.keys));
  if (columns.size > 100) return error('本次答题记录字段过多。', 400);
  const key = `${base}${arm}/s${session}/${pid}/${submission}.csv`;
  const csv = encodeCsv(rows);
  const stored = await env.RESULTS.put(key, csv, {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: { contentType: 'text/csv; charset=utf-8' },
  });
  return json({ saved: true }, stored ? 201 : 200);
}

async function serve(request, env, url) {
  const { pathname, searchParams } = url;
  const match = /^\/(experiment|control)(?:\/|\/index\.html)?$/.exec(pathname);
  if (!match) {
    if (pathname === '/') return new Response('请打开主试发给你的实验链接。', {
      headers: { ...defaultHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
    });
    return error('页面不存在。', 404);
  }
  const invitation = await readInvitation(searchParams.get('invite'), env.IBM_INVITE_SECRET);
  const arm = match[1] === 'experiment' ? 'ibm' : 'pc';
  if (!invitation || invitation.arm !== arm ||
      invitation.pid !== searchParams.get('pid') || invitation.session !== searchParams.get('session')) {
    return new Response('实验链接无效或已过期，请联系主试获取完整链接。', {
      status: 403, headers: { ...defaultHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (pathname !== '/' + match[1] + '/') {
    url.pathname = '/' + match[1] + '/';
    return new Response(null, { status: 302, headers: { ...defaultHeaders, Location: url.href } });
  }
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  for (const [name, value] of Object.entries(defaultHeaders)) headers.set(name, value);
  return new Response(asset.body, { status: asset.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/submissions') {
        if (request.method !== 'POST') return json({ error: '此接口只接受提交请求。' }, 405, { Allow: 'POST' });
        if (!env.RESULTS || !env.IBM_INVITE_SECRET) return error('收集服务尚未配置，请下载本地备份。', 503);
        return await collect(request, env);
      }
      return await serve(request, env, url);
    } catch {
      return error('服务暂时无法处理请求，请稍后重试。', 503);
    }
  },
};
