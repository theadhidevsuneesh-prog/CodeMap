/** Groups of files that import each other (Tarjan's strongly connected components). */
export function cycles(graph) {
  const index = new Map(), low = new Map(), stack = [], onStack = new Set(), out = [];
  const visit = v => {
    index.set(v, index.size);
    low.set(v, index.get(v));
    stack.push(v);
    onStack.add(v);
    for (const w of graph[v].imports) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) !== index.get(v)) return;
    const group = [];
    let w;
    do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
    if (group.length > 1) out.push(group.sort());
  };
  for (const v of Object.keys(graph)) if (!index.has(v)) visit(v);
  return out;
}

export function dependents(graph) {
  const out = Object.fromEntries(Object.keys(graph).map(f => [f, []]));
  for (const [file, { imports }] of Object.entries(graph)) for (const t of imports) out[t].push(file);
  return out;
}

/** Every file that could break if `file` changes, with its distance. */
export function impact(graph, file) {
  if (!Object.hasOwn(graph, file)) throw new Error(`unknown file: ${file}`);
  const reverse = dependents(graph);
  const distance = new Map([[file, 0]]);
  const queue = [file];
  for (let i = 0; i < queue.length; i++) {
    for (const next of reverse[queue[i]]) {
      if (distance.has(next)) continue;
      distance.set(next, distance.get(queue[i]) + 1);
      queue.push(next);
    }
  }
  distance.delete(file);
  return [...distance].map(([name, depth]) => ({ name, depth }));
}

export function hotspots(graph, top = 5) {
  return Object.keys(graph).map(file => ({ file, affected: impact(graph, file).length }))
    .filter(h => h.affected).sort((a, b) => b.affected - a.affected || a.file.localeCompare(b.file)).slice(0, top);
}
