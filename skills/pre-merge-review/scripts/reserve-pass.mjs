import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [directory, pass, commit] = process.argv.slice(2);
try {
  if (!directory || !commit || !['general', 'security'].includes(pass)) {
    throw new Error('Expected output directory, general or security, and reviewed commit');
  }
  if (pass === 'security') {
    const reviewed = readFileSync(join(directory, 'general.reserved'), 'utf8');
    if (reviewed !== commit) throw new Error('The reviewed commit changed');
    const result = JSON.parse(readFileSync(join(directory, 'reviewer-normalized-general.json'), 'utf8'));
    if (result.review_completed !== true) throw new Error('General review incomplete');
  }
  // A lost response must not allow another dispatch on resume.
  writeFileSync(join(directory, pass + '.reserved'), commit, { flag: 'wx', mode: 0o600 });
} catch (error) {
  console.error('Cannot reserve review pass:', error.message);
  process.exitCode = 1;
}
