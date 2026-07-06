#!/usr/bin/env node
/** Remove duplicate top-level translation keys, keeping the first occurrence. */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const i18nRoot = join(dirname(fileURLToPath(import.meta.url)), '../src/i18n');
const TOP_LEVEL_KEY_RE = /^\s*'([a-z][a-zA-Z0-9.\-_:]*)'\s*:/;

function listLocales() {
  return readdirSync(i18nRoot).filter(
    (n) => statSync(join(i18nRoot, n)).isDirectory() && n !== 'externalNotifications',
  );
}

function listDomainFiles(locale) {
  return readdirSync(join(i18nRoot, locale))
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .sort();
}

function dedupeFile(content) {
  const lines = content.split('\n');
  const seen = new Set();
  const out = [];
  let removed = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(TOP_LEVEL_KEY_RE);
    if (match) {
      const key = match[1];
      if (seen.has(key)) {
        removed++;
        i++;
        while (i < lines.length) {
          const next = lines[i];
          if (TOP_LEVEL_KEY_RE.test(next) || /^\s*};\s*$/.test(next)) {
            i--;
            break;
          }
          i++;
        }
        continue;
      }
      seen.add(key);
    }
    out.push(line);
  }

  return { content: out.join('\n'), removed };
}

let totalRemoved = 0;
for (const locale of listLocales()) {
  for (const file of listDomainFiles(locale)) {
    const path = join(i18nRoot, locale, file);
    const original = readFileSync(path, 'utf8');
    const { content, removed } = dedupeFile(original);
    if (removed > 0) {
      writeFileSync(path, content);
      totalRemoved += removed;
      console.log(`${locale}/${file}: removed ${removed} duplicate keys`);
    }
  }
}
console.log(`Done. Removed ${totalRemoved} duplicate entries total.`);
