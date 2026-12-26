import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

// A hook can inherit paths that override git -C and select a different checkout.
export const repositoryEnv = Object.fromEntries(Object.entries(process.env).filter(
  ([key]) => !/^GIT_(DIR|WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|PREFIX)$/i.test(key),
));

export function reviewBase(dir, requested, head = 'HEAD') {
  function git(args, optional = false) {
    const result = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: repositoryEnv });
    if (result.error) throw result.error;
    if (optional && result.status === 1) return '';
    if (result.status !== 0) throw new Error(result.stderr.trim() || 'Cannot resolve base');
    return optional && args[0] === 'show-ref' ? true : result.stdout.trim();
  }

  const remote = 'refs/remotes/origin/';
  const exists = ref => git(['show-ref', '--verify', '--quiet', ref], true);
  let ref = requested || git(['symbolic-ref', '--quiet', remote + 'HEAD'], true);
  if (!ref) {
    ref = ['refs/heads/main', 'refs/heads/master'].find(exists);
    if (!ref) throw new Error('Specify a base branch');
  }
  if (requested && !requested.startsWith('refs/')) {
    const name = requested.replace(/^origin\//, '');
    if (exists(remote + name)) ref = remote + name;
    else if (exists('refs/heads/' + requested)) ref = 'refs/heads/' + requested;
  }
  const commit = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']);
  return {
    branch: ref.replace(/^refs\/(?:heads|remotes\/origin)\//, ''),
    sha: git(['merge-base', head, commit]),
  };
}

function branchNames(refs, excluded) {
  const names = refs.split('\n').filter(Boolean).map(ref => ref.replace(/^refs\/(?:heads|remotes\/origin)\//, ''));
  return [...new Set(names)].filter(name => ![...excluded, 'HEAD'].includes(name));
}

// Finished worker branches also match, so this only informs the caller; it never picks the base.
export function unmergedAncestors(dir, baseSha, baseBranch) {
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: repositoryEnv }).stdout?.trim() ?? '';
  const current = git('branch', '--show-current');
  const refs = git('for-each-ref', '--merged', 'HEAD', '--no-merged', baseSha, '--format=%(refname)', 'refs/heads', 'refs/remotes/origin');
  return branchNames(refs, [current, baseBranch]);
}

// A parent branch that got a commit after the cut is no longer an ancestor, but it still holds this branch's first commit.
export function movedParents(dir, baseSha, baseBranch) {
  const git = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: repositoryEnv }).stdout?.trim() ?? '';
  const first = git('rev-list', '--first-parent', '--reverse', `${baseSha}..HEAD`).split('\n')[0];
  if (!first) return [];
  return branchNames(git('for-each-ref', '--contains', first, '--no-merged', 'HEAD', '--no-contains', 'HEAD', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin'),
    [git('branch', '--show-current'), baseBranch]);
}

// The PR shows what the remote base lacks, so commits that exist only on the local base are part of it.
export function unpushedBaseCommits(dir, branch) {
  const result = spawnSync('git', ['-C', dir, 'rev-list', '--count', `refs/remotes/origin/${branch}..refs/heads/${branch}`], { encoding: 'utf8', env: repositoryEnv });
  return result.status === 0 ? Number(result.stdout.trim()) : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { branch, sha } = reviewBase(process.argv[2] || '.', process.argv[3]);
    console.log('BASE_BRANCH=' + shellQuote(branch));
    console.log('BASE_SHA=' + shellQuote(sha));
    const unpushed = unpushedBaseCommits(process.argv[2] || '.', branch);
    if (unpushed) {
      console.error(`note: local ${branch} has ${unpushed} commit(s) that origin/${branch} does not. Those that HEAD holds are in this diff and in the PR until ${branch} is pushed.`);
    }
    const stacked = unmergedAncestors(process.argv[2] || '.', sha, branch);
    if (stacked.length) {
      console.error(`note: the base is ${branch}. HEAD also contains these branches that ${branch} does not: ${stacked.join(', ')}. If this work was cut from one of them, pass it as the base.`);
    }
    const moved = movedParents(process.argv[2] || '.', sha, branch).filter(name => !stacked.includes(name));
    if (moved.length) {
      console.error(`note: the base is ${branch}. HEAD holds commits that also belong to ${moved.join(', ')} and are not on ${branch}; that branch has moved on since. A PR to ${branch} would carry them too. Pass that branch as the base, unless the user named ${branch}.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
