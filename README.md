# CodeMap

See how the files in a repository depend on each other, and what a change could break. Works on JavaScript, TypeScript and Python. No dependencies.

![CodeMap report](docs/screenshot.png)

## Use it

Needs Node 22 or newer.

```sh
node bin/codemap.js path/to/project --out report.html
node bin/codemap.js path/to/project --impact src/db.js
node bin/codemap.js path/to/project --fail-on-cycles   # for CI
npm test
```

The report is one self-contained HTML file. Click a file to highlight everything that depends on it, directly or indirectly. Files in an import cycle are red.

## How it works

Imports are read with pattern matching, resolved to files inside the project, and turned into a graph. Cycles come from Tarjan's strongly connected components; impact is a breadth-first search over reverse edges.

## Limits

It is not a full parser, so unusual syntax can be missed or misread. Path aliases (such as `@/lib` in `tsconfig.json`), computed import paths and third-party packages are not followed. The layout gets crowded and slow beyond a few hundred files.
