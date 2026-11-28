import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
await mkdir(new URL('admin/', output), { recursive: true });

for (const name of ['index.html', 'styles.css', 'admin/index.html', 'admin/app.js']) {
  await copyFile(new URL('public/' + name, root), new URL(name, output));
}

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
