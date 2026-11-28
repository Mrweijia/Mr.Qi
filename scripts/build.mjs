import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/experiment-pages/', root);

for (const [source, route] of [
  ['IBM_实验组.html', 'experiment/'],
  ['IBM_对照组.html', 'control/'],
]) {
  const html = await readFile(new URL(source, root), 'utf8');
  if (!html.includes('window.__IBM_HOSTED')) throw new Error('Missing hosted support in ' + source);
  const folder = new URL(route, output);
  await mkdir(folder, { recursive: true });
  await writeFile(
    new URL('index.html', folder),
    html.replace('<head>', '<head>\n<script>window.__IBM_HOSTED = true;</script>'),
  );
}

// 单链接版：一个入口，组别由被试编号前缀决定（PC… = 对照组）
const unified = await readFile(new URL('IBM_单文件版.html', root), 'utf8');
if (!unified.includes('window.__IBM_HOSTED')) throw new Error('Missing hosted support in IBM_单文件版.html');
await writeFile(
  new URL('index.html', output),
  unified.replace('<head>', '<head>\n<script>window.__IBM_HOSTED = true;</script>'),
);
