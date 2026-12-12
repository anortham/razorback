import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (process.platform === 'win32') {
  // Windows can resolve bash to the WSL launcher before Git Bash.
  const gitExec = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
  const tools = resolve(gitExec, '../../../usr/bin');
  if (!existsSync(join(tools, 'bash.exe'))) {
    console.error(`Git Bash not found in ${tools}. Install Git for Windows with Bash.`);
    process.exit(2);
  }
  process.env.PATH = `${tools};${process.env.PATH}`;
}

const args = process.argv.slice(2);
if (!args.length) args.push('tests/*.test.mjs');
const result = spawnSync(process.execPath, ['--test', ...args], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
