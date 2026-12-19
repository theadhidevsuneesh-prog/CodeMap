#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { scan } from '../src/scan.js';
import { cycles, impact, hotspots } from '../src/graph.js';
import { renderReport } from '../src/report.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, impact: { type: 'string' }, 'fail-on-cycles': { type: 'boolean' } },
});
const root = positionals[0] ?? '.';
const graph = scan(root);
const found = cycles(graph);

console.log(`${Object.keys(graph).length} files, ${found.length} import cycle(s)`);
for (const c of found) console.log(`  cycle: ${c.join(' <-> ')}`);
for (const h of hotspots(graph)) console.log(`  ${h.file}: a change can affect ${h.affected} file(s)`);
if (values.impact) {
  console.log(`\nIf ${values.impact} changes:`);
  for (const { name, depth } of impact(graph, values.impact.replaceAll('\\', '/'))) {
    console.log(`  ${name} (${depth === 1 ? 'direct' : `${depth} steps away`})`);
  }
}
if (values.out) {
  writeFileSync(values.out, renderReport(graph, basename(resolve(root))));
  console.log(`report written to ${values.out}`);
}
if (values['fail-on-cycles'] && found.length) process.exitCode = 1;
