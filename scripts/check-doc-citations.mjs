import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const docsDir = 'docs';
const repoRoot = process.cwd();

const citationPattern =
  /((?:[\w.@-]+\/)+[\w-]+\.[A-Za-z0-9]+):(\d+)(?:[–—-](\d+))?/g;
const codeSpanPattern = /`[^`]*`/g;
const identifierPattern =
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;

const failures = [];
let checked = 0;

async function listMarkdown(dir) {
  const entries = await readdir(join(repoRoot, dir), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await listMarkdown(rel)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(rel);
    }
  }
  return files;
}

function lastSegment(identifier) {
  const parts = identifier.split('.');
  return parts[parts.length - 1];
}

async function checkDoc(relPath) {
  const text = await readFile(join(repoRoot, relPath), 'utf8');
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const isTableRow = trimmed.startsWith('|');
    let rowIdentifier = null;
    if (isTableRow) {
      const cells = trimmed.split('|');
      const firstCell = cells.length > 1 ? cells[1] : '';
      for (const span of firstCell.match(codeSpanPattern) ?? []) {
        const inner = span.slice(1, -1);
        if (identifierPattern.test(inner)) {
          rowIdentifier = lastSegment(inner);
          break;
        }
      }
    }
    for (const span of line.match(codeSpanPattern) ?? []) {
      for (const match of span.matchAll(citationPattern)) {
        const [citation, path, startText, endText] = match;
        checked++;
        const start = Number(startText);
        const end = endText === undefined ? start : Number(endText);
        let sourceLines;
        try {
          sourceLines = (
            await readFile(join(repoRoot, path), 'utf8')
          ).split('\n');
        } catch {
          failures.push(`${relPath}:${i + 1}: ${citation}: file not found`);
          continue;
        }
        if (start > sourceLines.length || end > sourceLines.length) {
          failures.push(
            `${relPath}:${i + 1}: ${citation}: line out of range (file has ${sourceLines.length} lines)`,
          );
          continue;
        }
        if (rowIdentifier !== null) {
          const from = Math.max(1, start);
          const to = Math.min(sourceLines.length, end);
          let found = false;
          for (let n = from; n <= to; n++) {
            if (sourceLines[n - 1].includes(rowIdentifier)) {
              found = true;
              break;
            }
          }
          if (!found) {
            failures.push(
              `${relPath}:${i + 1}: ${citation}: identifier "${rowIdentifier}" not found in the cited lines`,
            );
          }
        }
      }
    }
  }
}

const docs = await listMarkdown(docsDir);
for (const doc of docs.sort()) {
  await checkDoc(doc);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  console.error(`${failures.length} citation failure(s)`);
  process.exit(1);
}

console.log(`OK: checked ${checked} citation(s) in ${docs.length} doc(s)`);
