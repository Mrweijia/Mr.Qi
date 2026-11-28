import { mkdir, open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

const [site, directory, arm, session] = process.argv.slice(2);
const token = process.env.IBM_EXPORT_TOKEN;
if (!site || !directory || !/^ibm_export_[a-f0-9]{64}$/.test(token || '')) {
  console.error('请在本机设置 IBM_EXPORT_TOKEN，再运行 node scripts/download-results.mjs <网址> <保存目录> [ibm|pc] [轮次]');
  process.exit(1);
}

const endpoint = new URL('/api/results', site);
if (endpoint.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(endpoint.hostname)) {
  throw new Error('请使用网站的 HTTPS 地址。');
}
const output = resolve(directory);
await mkdir(output, { recursive: true });

async function request(params) {
  const url = new URL(endpoint);
  url.search = params.toString();
  const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || '读取失败，HTTP ' + response.status);
  }
  return response;
}

const query = new URLSearchParams();
if (arm) query.set('arm', arm);
if (session) query.set('session', session);
let cursor;
let saved = 0;
let skipped = 0;

do {
  if (cursor) query.set('cursor', cursor);
  const page = await (await request(query)).json();
  for (const entry of page.entries) {
    if (!/^IBM_[A-Za-z0-9_-]+\.csv$/.test(entry.name)) throw new Error('服务器返回了无效的文件名。');
    const data = await (await request(new URLSearchParams({ key: entry.key }))).arrayBuffer();
    const filename = resolve(output, entry.name);
    const file = await open(filename, 'wx').catch(error => {
      if (error.code !== 'EEXIST') throw error;
      return null;
    });
    if (!file) {
      skipped++;
      continue;
    }
    try {
      await file.writeFile(Buffer.from(data));
    } catch (error) {
      await file.close();
      await unlink(filename);
      throw error;
    }
    await file.close();
    saved++;
  }
  cursor = page.nextCursor;
} while (cursor);

console.log(`已下载 ${saved} 份 CSV，已跳过 ${skipped} 份已有文件。`);
