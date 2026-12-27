#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = `Usage: node scripts/sync-antigravity-skills.mjs [--target DIR] [--dry-run]

Links each razorback skill into an Antigravity skills folder (default ~/.gemini/config/skills)
and removes dead links that point into razorback.`;

function linkTarget(linkPath) {
  if (!fs.lstatSync(linkPath, { throwIfNoEntry: false })?.isSymbolicLink()) return undefined;
  return path.resolve(path.dirname(linkPath), fs.readlinkSync(linkPath));
}

// A clone that moved or a removed worktree leaves dead links to its old path, so the names count too.
function isRazorbackLink({ name, target }, { skillsDir, skillNames }) {
  const parent = path.dirname(target);
  if (parent === path.resolve(skillsDir)) return true;
  if (path.basename(parent) !== 'skills') return false;
  if (path.basename(path.dirname(parent)) === 'razorback') return true;
  return !fs.existsSync(target) && path.basename(target) === name && skillNames.includes(name);
}

/** Compares the razorback skill names with the links in an Antigravity skills folder. */
export function inspectSkillLinks({ skillsDir, skillNames, targetDir }) {
  const entries = fs.existsSync(targetDir) ? fs.readdirSync(targetDir) : [];
  const links = entries.map((name) => ({ name, target: linkTarget(path.join(targetDir, name)) }))
    .filter((link) => link.target && isRazorbackLink(link, { skillsDir, skillNames }));
  const dead = links.filter(({ target }) => !fs.existsSync(target)).map(({ name }) => name);
  const linked = links.map(({ name }) => name).filter((name) => !dead.includes(name));
  const present = new Set(entries.filter((name) => !dead.includes(name)));
  return {
    dead,
    linked,
    missing: skillNames.filter((name) => !present.has(name)).toSorted(),
    foreign: skillNames.filter((name) => present.has(name) && !linked.includes(name)),
  };
}

function sync({ targetDir, dryRun }) {
  const skillsDir = path.join(fs.realpathSync(path.join(import.meta.dirname, '..')), 'skills');
  const skillNames = fs.readdirSync(skillsDir).filter((name) => fs.existsSync(path.join(skillsDir, name, 'SKILL.md')));
  const { dead, missing, foreign } = inspectSkillLinks({ skillsDir, skillNames, targetDir });
  if (!dryRun) {
    fs.mkdirSync(targetDir, { recursive: true });
    for (const name of dead) fs.unlinkSync(path.join(targetDir, name));
    for (const name of missing) fs.symlinkSync(path.join(skillsDir, name), path.join(targetDir, name), 'junction');
  }
  for (const name of dead) console.log(`${dryRun ? 'would remove' : 'removed'} dead link ${name}`);
  for (const name of missing) console.log(`${dryRun ? 'would link' : 'linked'} ${name}`);
  for (const name of foreign) console.log(`kept ${name}: the entry in ${targetDir} is not a razorback link`);
  console.log(dryRun
    ? `Dry run: would create ${missing.length} links and remove ${dead.length} dead links in ${targetDir}`
    : `${missing.length} links created, ${dead.length} dead links removed in ${targetDir}`);
}

function parseArguments(argv) {
  const options = { targetDir: path.join(os.homedir(), '.gemini', 'config', 'skills'), dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--dry-run') options.dryRun = true;
    else if (argv[index] === '--target' && argv[index + 1]) options.targetDir = path.resolve(argv[index += 1]);
    else {
      console.error(`Unknown option: ${argv[index]}\n${USAGE}`);
      process.exit(2);
    }
  }
  return options;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) sync(parseArguments(process.argv.slice(2)));
