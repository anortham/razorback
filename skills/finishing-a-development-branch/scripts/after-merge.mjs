#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { repositoryEnv, reviewBase } from '../../using-razorback/scripts/review-base.mjs';

const USAGE = `Usage: node after-merge.mjs [--apply] [--base BRANCH] [--delete-remote]

Removes clean worktrees and local branches whose work is merged, and fast-forwards the local base.
A clean main worktree on a merged branch goes back to the base first.
Without --apply it only fetches the base and prints what it would do.`;

const LONG_LIVED = /^(main|master|develop|development|dev|trunk|staging|production|gh-pages|release[/-].*)$/;
const DISPOSABLE = new Set([
  'node_modules', 'bower_components', '.venv', 'venv', '__pycache__', 'dist', 'build', 'obj', 'coverage',
  '.next', '.nuxt', '.svelte-kit', '.turbo', '.parcel-cache', '.vite', '.cache', '.gradle', '.tox',
  '.pytest_cache', '.mypy_cache', '.ruff_cache',
]);
const DISPOSABLE_FILE = /(\.(pyc|tsbuildinfo)|(^|\/)\.DS_Store)$/;
// A Rust target folder can also hold trial data that an agent saved there.
const DISPOSABLE_IN_TARGET = /^(debug|release|doc|tmp|package|nextest|flycheck\d*|CACHEDIR\.TAG|\.rustc_info\.json|\.rustdoc_fingerprint\.json)$/;
const LISTED_FILES = 20;

const short = (sha) => sha.slice(0, 12);

function runner(cwd) {
  return (args, dir = cwd) => {
    const result = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: repositoryEnv, maxBuffer: 256 * 1024 * 1024 });
    if (result.error) throw result.error;
    return { ok: result.status === 0, out: result.stdout.trim(), error: result.stderr.trim().split('\n').at(-1) };
  };
}

function samePath(left, right) {
  const real = (path) => (existsSync(path) ? realpathSync.native(path) : path);
  return real(left) === real(right);
}

function listWorktrees(git) {
  return git(['worktree', 'list', '--porcelain']).out.split(/\r?\n\r?\n/).filter(Boolean).map((block, index) => {
    const lines = block.split(/\r?\n/);
    const value = (key) => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);
    return {
      path: value('worktree'),
      branch: value('branch')?.replace('refs/heads/', ''),
      locked: lines.some((line) => line === 'locked' || line.startsWith('locked ')),
      isMain: index === 0,
    };
  });
}

function isDisposable(worktree, entry, trackedPaths) {
  if (DISPOSABLE_FILE.test(entry)) return true;
  const parts = entry.split('/').filter(Boolean);
  return parts.some((part, index) => {
    if (!DISPOSABLE.has(part)) return false;
    const isFolder = index < parts.length - 1 || entry.endsWith('/') || lstatSync(join(worktree, entry)).isSymbolicLink();
    const folder = `${parts.slice(0, index + 1).join('/')}/`;
    return isFolder && !trackedPaths.some((path) => path.startsWith(folder));
  });
}

function preciousIn(worktree, entry, trackedPaths) {
  if (isDisposable(worktree, entry, trackedPaths)) return [];
  const name = basename(entry);
  if (name === 'bin' && existsSync(join(worktree, dirname(entry), 'obj'))) return [];
  if (name === 'target' && entry.endsWith('/')) {
    return readdirSync(join(worktree, entry)).filter((child) => !DISPOSABLE_IN_TARGET.test(child)).map((child) => entry + child);
  }
  return [entry];
}

function trackedFiles(git, path) {
  const listed = git(['ls-files', '-v', '-z'], path);
  if (!listed.ok) throw new Error(`Cannot list tracked files in ${path}: ${listed.error}`);
  return listed.out.split('\0').filter(Boolean).map((entry) => ({ path: entry.slice(2), isUnchecked: /^[Sa-z]/.test(entry) }));
}

function preciousIgnoredFiles(git, path, trackedPaths) {
  const listed = git(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'], path);
  if (!listed.ok) throw new Error(`Cannot list ignored files in ${path}: ${listed.error}`);
  return listed.out.split('\0').filter(Boolean).flatMap((entry) => preciousIn(path, entry, trackedPaths));
}

function nameFiles(paths) {
  const more = paths.length > LISTED_FILES ? ` and ${paths.length - LISTED_FILES} more` : '';
  return paths.slice(0, LISTED_FILES).join(', ') + more;
}

function mainWorktreeBlocker(git, main, { base, worktrees }) {
  const at = `it is checked out in the main worktree ${main.path}`;
  if (!git(['rev-parse', '--verify', '--quiet', `refs/heads/${base}`]).ok) return `${at}, and there is no local ${base}`;
  const holder = worktrees.find((worktree) => worktree.branch === base);
  if (holder) return `${at}, and ${base} is checked out in ${holder.path}`;
  const status = git(['status', '--porcelain', '--untracked-files=normal'], main.path);
  if (!status.ok) return `git status failed in ${main.path}: ${status.error}`;
  return status.out ? `${at}, which has uncommitted or untracked files` : '';
}

function worktreeBlocker(git, worktree, current) {
  if (samePath(worktree.path, current)) return 'it is checked out in the worktree that this command runs in; run the command from the main worktree';
  if (worktree.locked) return `its worktree ${worktree.path} is locked`;
  if (!existsSync(worktree.path)) return `its worktree folder ${worktree.path} is missing; run git worktree repair or git worktree prune`;
  const status = git(['status', '--porcelain', '--untracked-files=normal'], worktree.path);
  if (!status.ok) return `git status failed in ${worktree.path}: ${status.error}`;
  if (status.out) return `its worktree ${worktree.path} has uncommitted or untracked files`;
  const tracked = trackedFiles(git, worktree.path);
  const unchecked = tracked.filter((file) => file.isUnchecked && lstatSync(join(worktree.path, file.path), { throwIfNoEntry: false })).map((file) => file.path);
  if (unchecked.length > 0) return `its worktree ${worktree.path} has files that git status does not check: ${nameFiles(unchecked)}`;
  const precious = preciousIgnoredFiles(git, worktree.path, tracked.map((file) => file.path));
  return precious.length > 0 ? `its worktree ${worktree.path} has ignored files that git would delete: ${nameFiles(precious)}` : '';
}

function hasOwnCommits(git, branch, tip, mainline) {
  const reflog = git(['reflog', 'show', '--format=%gs', `refs/heads/${branch}`]);
  const entries = reflog.out.split('\n');
  if (!mainline.has(tip)) return !entries.every((entry) => /^branch: /i.test(entry));
  return reflog.ok && entries.some((entry) => /^(commit|cherry-pick|revert|am)\b/.test(entry));
}

function mergeProof(git, { branch, tip, base, target, mainline, findMergedPulls, cwd }) {
  const isAncestor = git(['merge-base', '--is-ancestor', tip, target]).ok;
  if (isAncestor && hasOwnCommits(git, branch, tip, mainline)) return { proof: `in ${target}` };
  const { pulls, error } = findMergedPulls(branch, cwd);
  const pull = pulls.find((candidate) => candidate.headRefOid === tip && candidate.baseRefName === base);
  if (pull) return { proof: `PR #${pull.number} merged at this commit` };
  if (isAncestor) return { reason: 'it has no commits of its own, so it can be new work' };
  return { reason: `not merged into ${target}${error ? ` (PR lookup failed: ${error})` : ''}` };
}

function fastForward(git, { base, target, worktrees, apply }) {
  const local = git(['rev-parse', '--verify', '--quiet', `refs/heads/${base}`]).out;
  const remote = git(['rev-parse', target]).out;
  if (!local) return { line: `there is no local ${base}` };
  if (local === remote) return { line: `${base} is up to date at ${short(remote)}` };
  const range = `${short(local)}..${short(remote)}`;
  if (!git(['merge-base', '--is-ancestor', local, remote]).ok) return { line: `did not fast-forward ${base}: it has commits that ${target} does not have` };
  const checkout = worktrees.find((worktree) => worktree.branch === base);
  if (checkout && git(['status', '--porcelain', '--untracked-files=no'], checkout.path).out) {
    return { line: `did not fast-forward ${base}: ${checkout.path} has uncommitted changes` };
  }
  if (!apply) return { line: `would fast-forward ${base} ${range}` };
  const moved = checkout
    ? git(['merge', '--quiet', '--ff-only', '--no-overwrite-ignore', target], checkout.path)
    : git(['update-ref', '-m', `after-merge: fast-forward to ${target}`, `refs/heads/${base}`, remote, local]);
  return moved.ok ? { line: `fast-forwarded ${base} ${range}` } : { line: `did not fast-forward ${base}: ${moved.error}`, failed: true };
}

function deleteRemoteBranch(git, { branch, tip, apply }) {
  const ref = `refs/heads/${branch}`;
  const listed = git(['ls-remote', '--heads', 'origin', ref]);
  if (!listed.ok) return { line: `kept remote branch ${branch}: ${listed.error}`, failed: true };
  if (!listed.out) return {};
  if (listed.out.split(/\s/)[0] !== tip) return { line: `kept remote branch ${branch}: it has other commits than the merged local tip` };
  if (!apply) return { line: `would delete remote branch ${branch} at ${short(tip)}` };
  // The lease makes the remote refuse the delete when somebody pushed after the check above.
  const pushed = git(['push', '--quiet', `--force-with-lease=${ref}:${tip}`, 'origin', `:${ref}`]);
  return pushed.ok ? { line: `deleted remote branch ${branch} at ${short(tip)}` } : { line: `kept remote branch ${branch}: ${pushed.error}`, failed: true };
}

/** Asks GitHub for the merged pull requests of a branch. */
export function mergedPullsFromGitHub(branch, cwd) {
  const args = ['pr', 'list', '--state', 'merged', '--head', branch, '--limit', '50', '--json', 'number,headRefOid,baseRefName'];
  const result = spawnSync('gh', args, { cwd, encoding: 'utf8', env: repositoryEnv });
  if (result.error) return { pulls: [], error: result.error.code === 'ENOENT' ? 'gh is not installed' : result.error.message };
  if (result.status !== 0) return { pulls: [], error: result.stderr.trim().split('\n')[0] || `gh exited ${result.status}` };
  return { pulls: JSON.parse(result.stdout) };
}

function releaseWorktree(git, worktree, { branch, proof, base, worktrees, current, apply }) {
  const blocker = worktree.isMain ? mainWorktreeBlocker(git, worktree, { base, worktrees }) : worktreeBlocker(git, worktree, current);
  if (blocker) return { kept: `merged (${proof}), but ${blocker}` };
  if (worktree.isMain) {
    // By default git switch overwrites an ignored file when the base tracks the same path.
    const switched = apply ? git(['switch', '--quiet', '--no-guess', '--no-overwrite-ignore', base], worktree.path) : { ok: true };
    if (!switched.ok) return { kept: `git did not switch the main worktree ${worktree.path} to ${base}: ${switched.error}`, failed: true };
    return { line: `${apply ? 'switched' : 'would switch'} the main worktree ${worktree.path} from ${branch} to ${base}` };
  }
  const removed = apply ? git(['worktree', 'remove', worktree.path]) : { ok: true };
  if (!removed.ok) return { kept: `git did not remove its worktree ${worktree.path}: ${removed.error}`, failed: true };
  return { line: `${apply ? 'removed' : 'would remove'} worktree ${worktree.path}: clean` };
}

function cleanBranch(git, { ref, tip, worktrees, current, apply, deleteRemote, ...proofInputs }) {
  const branch = ref.replace('refs/heads/', '');
  const keep = (reason, failed = false) => ({ line: `kept branch ${branch}: ${reason}`, failed });
  if (LONG_LIVED.test(branch)) return [keep('it has a long-lived branch name')];

  const { proof, reason } = mergeProof(git, { branch, tip, ...proofInputs });
  if (!proof) return [keep(reason)];

  const outcomes = [];
  const worktree = worktrees.find((candidate) => candidate.branch === branch);
  if (worktree) {
    const { line, kept, failed } = releaseWorktree(git, worktree, { branch, proof, base: proofInputs.base, worktrees, current, apply });
    if (kept) return [keep(kept, failed)];
    outcomes.push({ line });
  }
  if (apply) {
    if (git(['rev-parse', ref]).out !== tip) return [...outcomes, keep('its tip moved during this run', true)];
    // git branch -d refuses a squash merge, so the proof above replaces its check.
    const deleted = git(['branch', '--quiet', '-D', branch]);
    if (!deleted.ok) return [...outcomes, keep(deleted.error, true)];
  }
  outcomes.push({ line: `${apply ? 'deleted' : 'would delete'} branch ${branch} at ${short(tip)}: ${proof}` });
  if (deleteRemote) outcomes.push(deleteRemoteBranch(git, { branch, tip, apply }));
  return outcomes;
}

/** Cleans up merged branches and worktrees. Returns one proof line per item, and whether an action failed. */
export function afterMerge({ cwd, base: requestedBase, apply = false, deleteRemote = false, findMergedPulls = mergedPullsFromGitHub }) {
  const top = runner(cwd)(['rev-parse', '--show-toplevel']);
  if (!top.ok) throw new Error(top.error);
  const git = runner(top.out);
  const base = reviewBase(cwd, requestedBase).branch;
  const hasOrigin = git(['remote', 'get-url', 'origin']).ok;
  if (hasOrigin) {
    const fetched = git(['fetch', '--quiet', 'origin', `+refs/heads/${base}:refs/remotes/origin/${base}`]);
    if (!fetched.ok) throw new Error(`Cannot fetch ${base} from origin: ${fetched.error}`);
  }
  const target = hasOrigin ? `origin/${base}` : base;
  const context = {
    cwd: top.out, base, target, apply, findMergedPulls,
    deleteRemote: deleteRemote && hasOrigin,
    current: top.out,
    worktrees: listWorktrees(git),
    mainline: new Set(git(['rev-list', '--first-parent', target]).out.split('\n')),
  };
  const refs = git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads']).out.split('\n')
    .map((line) => line.split(' '))
    .filter(([ref]) => ref && ref !== `refs/heads/${base}`);
  const outcomes = [fastForward(git, context), ...refs.flatMap(([ref, tip]) => cleanBranch(git, { ref, tip, ...context }))];
  return {
    lines: outcomes.map((outcome) => outcome.line).filter(Boolean),
    failed: outcomes.some((outcome) => outcome.failed === true),
  };
}

function parseArguments(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    if (option === '--apply') options.apply = true;
    else if (option === '--delete-remote') options.deleteRemote = true;
    else if (option === '--help') options.help = true;
    else if (option === '--base' && argv[index + 1]) options.base = argv[index += 1];
    else throw new Error(`Unknown option: ${option}\n${USAGE}`);
  }
  return options;
}

function main(argv) {
  let options;
  try {
    options = parseArguments(argv);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  try {
    const { lines, failed } = afterMerge({ cwd: process.cwd(), ...options });
    console.log(lines.join('\n'));
    if (!options.apply) console.log('Dry run: nothing was changed. Run again with --apply.');
    return failed ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
