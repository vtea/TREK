import { execSync } from 'node:child_process';

try {
  execSync('tsc -p tsconfig.build.json', { stdio: 'inherit' });
} catch {
  console.warn('[build] tsc reported type errors — emitting anyway (gated by `npm run typecheck`).');
}

// Compile the on-demand encryption migration script so the Docker image can run
// it with plain `node` (no tsx / typescript at runtime).
try {
  execSync(
    'tsc --ignoreConfig scripts/migrate-encryption.ts --outDir dist/scripts --esModuleInterop --module nodenext --moduleResolution nodenext --target es2022 --skipLibCheck --declaration false --types node',
    { stdio: 'inherit' },
  );
} catch {
  console.warn('[build] migrate-encryption.ts compile failed — Docker encryption rotation will be unavailable.');
}

console.log('[build] dist ready.');
