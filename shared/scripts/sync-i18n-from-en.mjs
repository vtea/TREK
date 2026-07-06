#!/usr/bin/env node
/** Sync missing keys from en/ to all other locales (English values). */
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const i18nRoot = join(dirname(fileURLToPath(import.meta.url)), '../src/i18n');
const TOP_LEVEL_KEY_RE = /^\s*'([a-z][a-zA-Z0-9.\-_:]*)'\s*:/gm;
const KEY_VALUE_RE = /^\s*'([^']+)'\s*:\s*'((?:\\'|[^'])*)'/;

function listLocales() {
  return readdirSync(i18nRoot).filter(
    (n) => statSync(join(i18nRoot, n)).isDirectory() && n !== 'externalNotifications',
  );
}

function extractExistingKeys(content) {
  const keys = new Set();
  for (const m of content.matchAll(TOP_LEVEL_KEY_RE)) {
    keys.add(m[1]);
  }
  return keys;
}

function extractEnEntries(content) {
  const map = new Map();
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(KEY_VALUE_RE);
    if (m) {
      map.set(m[1], m[2].replace(/\\'/g, "'"));
      continue;
    }
    const keyMatch = lines[i].match(/^\s*'([^']+)'\s*:\s*$/);
    if (keyMatch && i + 1 < lines.length) {
      const valueLine = lines[i + 1].trim();
      const valueMatch = valueLine.match(/^'((?:\\'|[^'])*)',?$/) || valueLine.match(/^"((?:\\"|[^"])*)",?$/);
      if (valueMatch) {
        map.set(keyMatch[1], valueMatch[1].replace(/\\'/g, "'").replace(/\\"/g, '"'));
        i++;
      }
    }
  }
  return map;
}

function escapeForTs(s) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function listDomainFiles(locale) {
  return readdirSync(join(i18nRoot, locale))
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .sort();
}

for (const file of listDomainFiles('en')) {
  const enPath = join(i18nRoot, 'en', file);
  const enEntries = extractEnEntries(readFileSync(enPath, 'utf8'));
  for (const locale of listLocales()) {
    if (locale === 'en') continue;
    const locPath = join(i18nRoot, locale, file);
    if (!existsSync(locPath)) {
      writeFileSync(locPath, readFileSync(enPath, 'utf8'));
      continue;
    }
    let content = readFileSync(locPath, 'utf8');
    const existing = extractExistingKeys(content);
    const toAdd = [];
    for (const [key, value] of enEntries) {
      if (!existing.has(key)) {
        toAdd.push(`  '${key}': '${escapeForTs(value)}',`);
        existing.add(key);
      }
    }
    if (toAdd.length > 0) {
      content = content.replace(/\n};\s*\nexport default/, `\n${toAdd.join('\n')}\n};\nexport default`);
      writeFileSync(locPath, content);
    }
  }
}
console.log('Locale sync complete');
