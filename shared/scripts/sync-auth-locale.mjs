#!/usr/bin/env node
/** Copy en/auth.ts to all non-en, non-zh locales and add import to index.ts */
import { readdirSync, readFileSync, writeFileSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const i18nRoot = join(here, '..', 'src', 'i18n');
const enAuth = join(i18nRoot, 'en', 'auth.ts');

const locales = readdirSync(i18nRoot).filter(
  (name) => statSync(join(i18nRoot, name)).isDirectory() && name !== 'externalNotifications',
);

for (const locale of locales) {
  if (locale === 'zh') continue;
  copyFileSync(enAuth, join(i18nRoot, locale, 'auth.ts'));

  const indexPath = join(i18nRoot, locale, 'index.ts');
  let index = readFileSync(indexPath, 'utf8');
  if (!index.includes("import auth from './auth'")) {
    index = index.replace(
      "import admin from './admin';",
      "import admin from './admin';\nimport auth from './auth';",
    );
    index = index.replace(
      '  ...login,',
      '  ...auth,\n  ...login,',
    );
    writeFileSync(indexPath, index);
  }
}

// en index
const enIndexPath = join(i18nRoot, 'en', 'index.ts');
let enIndex = readFileSync(enIndexPath, 'utf8');
if (!enIndex.includes("import auth from './auth'")) {
  enIndex = enIndex.replace(
    "import admin from './admin';",
    "import admin from './admin';\nimport auth from './auth';",
  );
  enIndex = enIndex.replace('  ...login,', '  ...auth,\n  ...login,');
  writeFileSync(enIndexPath, enIndex);
}

// zh index
const zhIndexPath = join(i18nRoot, 'zh', 'index.ts');
let zhIndex = readFileSync(zhIndexPath, 'utf8');
if (!zhIndex.includes("import auth from './auth'")) {
  zhIndex = zhIndex.replace(
    "import admin from './admin';",
    "import admin from './admin';\nimport auth from './auth';",
  );
  zhIndex = zhIndex.replace('  ...login,', '  ...auth,\n  ...login,');
  writeFileSync(zhIndexPath, zhIndex);
}

console.log('Synced auth.ts to all locales');
