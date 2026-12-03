#!/usr/bin/env node
// Entry point. In the published package the TypeScript sources are shipped as
// type-stripped JavaScript in dist/ (Node refuses to strip types inside
// node_modules). In the source repo, Node >= 22.18 runs src/*.ts directly.
import { existsSync } from 'node:fs';

const dist = new URL('../dist/cli.js', import.meta.url);
const { main } = await import(existsSync(dist) ? dist.href : new URL('../src/cli.ts', import.meta.url).href);
process.exitCode = await main(process.argv.slice(2));
