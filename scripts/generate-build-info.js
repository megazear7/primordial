import { execSync } from 'child_process';
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

try {
  const commitHash = execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim();
  const buildDate = new Date().toISOString().split('T')[0];
  const buildInfo = `export const commitHash = '${commitHash}';\nexport const buildDate = '${buildDate}';\n`;
  writeFileSync(path.join(__dirname, '..', 'src', 'build-info.ts'), buildInfo);
} catch {
  writeFileSync(path.join(__dirname, '..', 'src', 'build-info.ts'), `export const commitHash = 'unknown';\nexport const buildDate = 'unknown';\n`);
}
