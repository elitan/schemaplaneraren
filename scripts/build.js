#!/usr/bin/env node
'use strict';
/**
 * Zero-dependency static assembler: builds standalone index.html from modular src/ files.
 * Usage:
 *   node scripts/build.js          # writes index.html
 *   node scripts/build.js --check  # verifies index.html matches src/ (for CI)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const ENGINE_FILES = [
  'src/engine/constants.js',
  'src/engine/model.js',
  'src/engine/fairness.js',
  'src/engine/dp.js',
  'src/engine/search.js',
  'src/engine/timing.js',
  'src/engine/solver.js',
];

const UI_FILES = [
  'src/export/xlsx.js',
  'src/export/pdf.js',
  'src/ui/app.js',
];

const head = read('src/head.html').trimEnd();
const css = read('src/styles.css').trimEnd();
const markup = read('src/markup.html').trimEnd();
const engine = ENGINE_FILES.map(f => `/* === ${f} === */\n${read(f).trimEnd()}`).join('\n\n');
const ui = UI_FILES.map(f => `/* === ${f} === */\n${read(f).trimEnd()}`).join('\n\n');
for (const [label, src] of [['engine', engine], ['ui', ui]]) {
  if (/<\/script>/i.test(src)) {
    console.error(`Build failed: literal </script> found in ${label} sources.`);
    process.exit(1);
  }
}

const out = [
  head,
  '<style>',
  css,
  '</style>',
  '',
  markup,
  '',
  '<script id="engine">',
  engine,
  '</script>',
  '',
  '<script>',
  ui,
  '</script>',
  '',
].join('\n');

const target = path.join(ROOT, 'index.html');
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : '';
  if (cur !== out) {
    console.error('index.html is out of sync with src/. Run: node scripts/build.js');
    process.exit(1);
  }
  console.log('✓ index.html matches src/');
  process.exit(0);
}

fs.writeFileSync(target, out, 'utf8');
console.log(`✓ Built index.html (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB, ${out.split('\n').length} lines)`);
