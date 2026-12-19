// Finds source files and the imports between them.
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage', 'vendor', '__pycache__', '.venv', 'venv']);
const JS_EXT = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP.has(entry.name)) walk(path, out); }
    else if (entry.isFile() && [...JS_EXT, '.py'].includes(posix.extname(entry.name))) out.push(path);
  }
  return out;
}

export function jsImports(source) {
  // Drop comments and template literal bodies, keep ordinary strings.
  const code = source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g,
    m => m.startsWith('/') ? ' ' : m.startsWith('`') ? '``' : m);
  const found = new Set();
  const patterns = [
    /(?:^|[;{}\n])\s*import\s*['"]([^'"\n]+)['"]/g,
    /(?:^|[;{}\n])\s*(?:import|export)\b[^'"`;=()]*?\bfrom\s*['"]([^'"\n]+)['"]/g,
    /(?<![.\w'"])(?:require|import)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g,
  ];
  for (const re of patterns) for (const m of code.matchAll(re)) found.add(m[1]);
  return [...found];
}

/** Returns [{ level, module, names }] for Python import statements. */
export function pyImports(source) {
  const code = source.replace(/("""|''')[\s\S]*?\1/g, '').replace(/#[^\n]*/g, '');
  const out = [];
  for (const m of code.matchAll(/^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm)) {
    const names = m[3].replace(/[()]/g, '').split(',').map(n => n.trim().split(/\s+/)[0]).filter(Boolean);
    out.push({ level: m[1].length, module: m[2], names });
  }
  for (const m of code.matchAll(/^[ \t]*import[ \t]+([^\n]+)/gm)) {
    for (const part of m[1].split(',')) out.push({ level: 0, module: part.trim().split(/\s+/)[0], names: [] });
  }
  return out;
}

function resolveJs(from, spec, files) {
  if (!spec.startsWith('.')) return []; // packages are outside the map
  const base = posix.normalize(posix.join(posix.dirname(from), spec));
  const candidates = [base, ...JS_EXT.map(e => base + e), ...JS_EXT.map(e => posix.join(base, `index${e}`))];
  // TypeScript projects often import "./x.js" for x.ts
  const ts = base.replace(/\.[mc]?jsx?$/, '');
  if (ts !== base) candidates.push(`${ts}.ts`, `${ts}.tsx`);
  const hit = candidates.find(c => files.has(c));
  return hit ? [hit] : [];
}

function resolvePy(from, { level, module, names }, files) {
  let dir = posix.dirname(from);
  for (let i = 1; i < level; i++) dir = posix.dirname(dir);
  const path = module.replaceAll('.', '/');
  const roots = level ? [dir] : ['.', 'src', posix.dirname(from)];
  const find = p => [`${p}.py`, posix.join(p, '__init__.py')].map(c => posix.normalize(c)).find(c => files.has(c));
  for (const root of roots) {
    const base = posix.join(root, path);
    const submodules = names.map(n => find(posix.join(base, n))).filter(Boolean);
    if (submodules.length) return submodules;
    const hit = find(base);
    if (hit) return [hit];
  }
  return [];
}

export function scan(root) {
  const base = resolve(root);
  const paths = walk(base);
  const files = new Set(paths.map(p => relative(base, p).split(sep).join('/')));
  const graph = {};
  for (const file of [...files].sort()) {
    const source = readFileSync(join(base, file), 'utf8');
    const targets = file.endsWith('.py')
      ? pyImports(source).flatMap(i => resolvePy(file, i, files))
      : jsImports(source).flatMap(s => resolveJs(file, s, files));
    graph[file] = { lines: source.split('\n').length, imports: [...new Set(targets)].filter(t => t !== file).sort() };
  }
  return graph;
}
