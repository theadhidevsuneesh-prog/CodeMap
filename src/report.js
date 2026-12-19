import { readFileSync } from 'node:fs';
import { cycles, hotspots } from './graph.js';

export function renderReport(graph, title) {
  const data = { title, graph, cycles: cycles(graph), hotspots: hotspots(graph) };
  // Escape "<" so no file name can close the script tag.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const template = readFileSync(new URL('./template.html', import.meta.url), 'utf8');
  return template.replace('__DATA__', () => json);
}
