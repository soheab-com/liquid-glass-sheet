// Builds the start page, the demo, the docs and the builder as plain files that work at any address. The server serves
// site/dist as it is, so building there puts it live. Give another folder to try it first:
// `node scripts/site.mjs scratch/site`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import hljs from 'highlight.js/lib/common';

const out = process.argv[2] ?? 'site/dist';
rmSync(out, { recursive: true, force: true });
const shared = {
  bundle: true,
  splitting: true,
  chunkNames: 'chunk-[hash]',
  format: 'esm',
  target: ['es2022', 'safari17.4'],
  external: ['fonts/*', 'photos/*'],
  // The builder and the examples import the package by its name, like you would.
  alias: {
    '@soheab-com/liquid-glass-sheet/sheet.css': path.resolve('src/sheet.css'),
    '@soheab-com/liquid-glass-sheet': path.resolve('src/index.ts'),
  },
  minify: true,
  metafile: true,
  outdir: out,
};
/** `import source from './x.js?raw'` gives a file's text: the docs show each example's real source. */
const raw = {
  name: 'raw',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /\?raw$/ }, ({ resolveDir, path: name }) => ({
      path: path.resolve(resolveDir, name.slice(0, -4)),
      namespace: 'raw',
    }));
    onLoad({ filter: /.*/, namespace: 'raw' }, ({ path: file }) => ({
      contents: readFileSync(file, 'utf8'),
      loader: 'text',
    }));
  },
};
const pages = {
  start: ['site/start.js', 'site/start.css', 'site/index.html', ''],
  demo: ['site/demo/demo.js', 'site/demo/demo.css', 'site/demo/index.html', 'demo/'],
  docs: ['site/docs/docs.js', 'site/docs/docs.css', 'site/docs/index.html', 'docs/'],
  builder: ['site/builder/app.ts', 'site/builder/builder.css', 'site/builder/index.html', 'builder/'],
};
const there = Object.entries(pages).filter(([, [script]]) => existsSync(script));
const pick = (at) => Object.fromEntries(there.map(([name, page]) => [name, page[at]]));
const [{ metafile }] = await Promise.all([
  build({ ...shared, plugins: [raw], entryPoints: pick(0) }),
  build({ ...shared, splitting: false, entryPoints: pick(1) }),
]);
for (const name of ['photos', 'fonts']) cpSync(`site/${name}`, `${out}/${name}`, { recursive: true });
rmSync(`${out}/photos/credits.json`);
for (const name of ['icon.svg', 'icon-180.png', 'social.jpg']) cpSync(`site/${name}`, `${out}/${name}`);

function preloads(entry, up) {
  const seen = new Set();
  const walk = (file) => {
    for (const { path: next, kind } of metafile.outputs[file]?.imports ?? [])
      if (kind === 'import-statement' && !seen.has(next)) {
        seen.add(next);
        walk(next);
      }
  };
  walk(`${out}/${entry}.js`);
  return [...seen].map((file) => `<link rel="modulepreload" href="${up}${file.slice(out.length + 1)}">`).join('\n');
}

// Docs: the tables come from the types themselves, and the code is coloured here instead of in the browser. -----------
const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const prose = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
const color = (text, language) => hljs.highlight(text, { language }).value;
const plain = (html) =>
  html.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
const unindent = (text) => {
  const lines = text.replace(/^\n+|\s+$/g, '').split('\n');
  const by = Math.min(...lines.filter((line) => line.trim()).map((line) => line.search(/\S/)));
  return lines.map((line) => line.slice(by)).join('\n');
};
/** The members of an exported interface, with the comments above them. */
function members(source, name) {
  const start = source.search(new RegExp(`^export interface ${name}\\b`, 'm'));
  if (start < 0) throw new Error(`There is no interface ${name}`);
  const body = source.slice(source.indexOf('{\n', start) + 2, source.indexOf('\n}', start));
  const found = [];
  let about = '';
  let member = '';
  let inside = false;
  for (const line of body.split('\n')) {
    const text = line.trim();
    if (!member && (text.startsWith('/**') || inside)) {
      about += ` ${text.replace(/^\/\*\*\s?|^\*\s?|\s*\*\/$/g, '')}`;
      inside = !text.endsWith('*/');
      continue;
    }
    if (!text) continue;
    member += `${member && ' '}${text}`;
    const depth = (member.match(/[{(]/g) ?? []).length - (member.match(/[)}]/g) ?? []).length;
    if (depth || !text.endsWith(';')) continue;
    const [, key, optional, type] = member.match(/^(?:readonly )?(\w+)(\??)(.*);$/);
    found.push({ key, optional: Boolean(optional), type: type.replace(/^:\s*/, ''), about: about.trim() });
    about = member = '';
  }
  return found;
}
function api(name) {
  const given = name === 'LiquidGlassSheet' || name === 'SheetPaintState';
  const rows = members(readFileSync('src/types.ts', 'utf8'), name).map(({ key, optional, type, about }) => {
    const code = /^\(.*\): /.test(type) ? `${key}${type}` : type;
    return `<div class="member"><dt><code>${key}</code>${optional || given ? '' : '<span class="must">needed</span>'}</dt><dd><code class="type">${color(code, 'typescript')}</code>${about ? `<p>${prose(about)}</p>` : ''}</dd></div>`;
  });
  return `<details class="api"><summary><code>${name}</code><span>${rows.length} properties</span></summary><dl>${rows.join('')}</dl></details>`;
}
for (const [name, [, , from, to]] of there) {
  const up = to ? '../' : '';
  let html = readFileSync(from, 'utf8');
  if (name === 'docs')
    html = html
      .replace(/\{\{api (\w+)\}\}/g, (_, type) => api(type))
      .replace(/<pre data-lang="(\w+)">([\s\S]*?)<\/pre>/g, (_, language, text) => {
        const code = unindent(plain(text));
        return `<div class="code"><pre tabindex="0"><code>${color(code, language)}</code></pre><button type="button" class="copy">Copy</button></div>`;
      });
  html = html.replace('</head>', () => `${preloads(name, up)}\n</head>`);
  mkdirSync(`${out}/${to}`, { recursive: true });
  writeFileSync(`${out}/${to}index.html`, html);
}
