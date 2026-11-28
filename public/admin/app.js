const login = document.querySelector('#login');
const tokenField = document.querySelector('#token');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const filters = document.querySelector('#filters');
const arm = document.querySelector('#arm');
const session = document.querySelector('#session');
const pid = document.querySelector('#pid');
const records = document.querySelector('#records');
const summary = document.querySelector('#summary');
const zip = document.querySelector('#zip');
const next = document.querySelector('#next');
const signOut = document.querySelector('#sign-out');
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });

let token = '';
let activeQuery = new URLSearchParams();
let nextCursor = '';
let busy = false;

async function api(params) {
  const response = await fetch('/api/results?' + params.toString(), {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
  });
  if (response.ok) return response;
  const body = await response.json().catch(() => ({}));
  throw new Error(body.error || '请求失败，请稍后重试。');
}

async function execute(action) {
  if (busy) return;
  busy = true;
  status.textContent = '正在读取数据…';
  try {
    await action();
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
  }
}

function selectedFilters() {
  const query = new URLSearchParams();
  if (arm.value) query.set('arm', arm.value);
  if (session.value) query.set('session', session.value);
  if (pid.value.trim()) query.set('pid', pid.value.trim());
  return query;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function render(entries) {
  records.replaceChildren();
  for (const entry of entries) {
    const row = records.insertRow();
    for (const value of [entry.pid, entry.arm === 'ibm' ? '实验组' : '对照组', entry.session, date.format(new Date(entry.uploaded))]) {
      row.insertCell().textContent = value;
    }
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'secondary', textContent: '下载 CSV' });
    button.addEventListener('click', () => execute(async () => {
      const response = await api(new URLSearchParams({ key: entry.key }));
      download(await response.blob(), entry.name);
    }));
    row.insertCell().append(button);
  }
  summary.textContent = entries.length ? '本页 ' + entries.length + ' 份答题记录' : '没有符合条件的答题记录';
  zip.disabled = !entries.length;
  next.hidden = !nextCursor;
}

async function load(query) {
  const body = await (await api(query)).json();
  activeQuery = query;
  nextCursor = body.nextCursor || '';
  render(body.entries);
}

login.addEventListener('submit', event => {
  event.preventDefault();
  execute(async () => {
    token = tokenField.value.trim();
    try {
      await load(new URLSearchParams());
    } catch (error) {
      token = '';
      throw error;
    }
    tokenField.value = '';
    login.hidden = true;
    signOut.hidden = false;
    results.hidden = false;
  });
});

signOut.addEventListener('click', () => {
  if (busy) return;
  token = '';
  tokenField.value = '';
  filters.reset();
  session.disabled = true;
  pid.disabled = true;
  records.replaceChildren();
  results.hidden = true;
  signOut.hidden = true;
  login.hidden = false;
  status.textContent = '';
  tokenField.focus();
});
arm.addEventListener('change', () => {
  session.disabled = !arm.value;
  if (session.disabled) session.value = '';
  session.dispatchEvent(new Event('change'));
});
session.addEventListener('change', () => {
  pid.disabled = !session.value;
  if (pid.disabled) pid.value = '';
});
filters.addEventListener('submit', event => {
  event.preventDefault();
  execute(() => load(selectedFilters()));
});
next.addEventListener('click', () => execute(() => {
  const query = new URLSearchParams(activeQuery);
  query.set('cursor', nextCursor);
  return load(query);
}));
zip.addEventListener('click', () => execute(async () => {
  const query = new URLSearchParams(activeQuery);
  query.set('format', 'zip');
  download(await (await api(query)).blob(), 'IBM-results.zip');
}));
