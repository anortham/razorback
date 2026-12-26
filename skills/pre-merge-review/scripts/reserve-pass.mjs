import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [directory, pass, commit, mode] = process.argv.slice(2);
try {
  if (!directory || !commit || !['general', 'security'].includes(pass) || (mode && mode !== '--retry')) {
    throw new Error('Expected output directory, general or security, reviewed commit, and optional --retry');
  }
  const file = name => join(directory, name);
  const checkCommit = reserved => {
    if (readFileSync(file(reserved + '.reserved'), 'utf8') !== commit) throw new Error('The reviewed commit changed');
  };
  const completed = name => {
    try {
      return JSON.parse(readFileSync(file(`reviewer-normalized-${name}.json`), 'utf8')).review_completed === true;
    } catch {
      return false;
    }
  };
  if (pass === 'security') {
    checkCommit('general');
    if (!completed('general')) throw new Error('General review incomplete');
  }
  if (mode === '--retry') {
    checkCommit(pass);
    if (completed(pass)) throw new Error(`The ${pass} pass already has a valid result`);
    writeFileSync(file('retry.reserved'), pass, { flag: 'wx', mode: 0o600 });
    for (const name of [`reviewer-output-${pass}.json`, `reviewer-stderr-${pass}.log`]) {
      if (existsSync(file(name))) renameSync(file(name), file('first-' + name));
    }
  } else {
    // A lost response must not allow another dispatch on resume.
    writeFileSync(file(pass + '.reserved'), commit, { flag: 'wx', mode: 0o600 });
  }
} catch (error) {
  console.error('Cannot reserve review pass:', error.message);
  process.exitCode = 1;
}
