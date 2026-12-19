import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { scan, jsImports, pyImports } from '../src/scan.js';
import { cycles, impact, hotspots } from '../src/graph.js';
import { renderReport } from '../src/report.js';

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'cm-'));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}

test('reads JavaScript imports and ignores comments and templates', () => {
  const found = jsImports(`
    import a from './a';
    import {
      b,
    } from "./b.js";
    import './side';
    export * from './c';
    const d = require('./d'), e = await import('./e');
    // import no from './comment';
    /* require('./block') */
    const s = \`import no from './template'\`;
    const url = 'http://x'; export const name = 'not-an-import';
  `);
  assert.deepEqual(found.sort(), ['./a', './b.js', './c', './d', './e', './side']);
});

test('reads Python imports', () => {
  const found = pyImports('import os, app.db as d\nfrom . import util\nfrom ..core.x import (a,\n b)\n# import no\n');
  assert.deepEqual(found.map(i => [i.level, i.module, i.names]),
    [[1, '', ['util']], [2, 'core.x', ['a', 'b']], [0, 'os', []], [0, 'app.db', []]]);
});

test('resolves a mixed project, finds cycles and impact', () => {
  const dir = project({
    'src/index.ts': "import { u } from './util.js';\nimport cfg from './config';",
    'src/util.ts': "export const u = 1;",
    'src/config/index.js': "require('../util'); require('express');",
    'a.py': 'import pkg.b',
    'pkg/__init__.py': '',
    'pkg/b.py': 'import a',
    'node_modules/x/index.js': '',
  });
  try {
    const g = scan(dir);
    assert.deepEqual(g['src/index.ts'].imports, ['src/config/index.js', 'src/util.ts']);
    assert.ok(!Object.keys(g).some(f => f.includes('node_modules')));
    assert.deepEqual(cycles(g), [['a.py', 'pkg/b.py']]);
    assert.deepEqual(impact(g, 'src/util.ts').map(i => i.name).sort(), ['src/config/index.js', 'src/index.ts']);
    assert.equal(hotspots(g)[0].file, 'src/util.ts');
    assert.throws(() => impact(g, 'nope'), /unknown file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('report cannot be broken out of by a title', () => {
  const html = renderReport({}, '</script><script>alert(1)</script>');
  assert.equal(html.split('</script>').length, 2);
});
