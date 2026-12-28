import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { hookPayload } from './helpers/hook-harness.mjs';
import { readJson, root } from './helpers/repo.mjs';

const events = [
  ['SessionStart', 'session-start', /fork_turns="none"/],
  ['SubagentStart', 'subagent-start', /You are a dispatched subagent/],
];

for (const [event, script, expectedContext] of events) {
  const entry = () => readJson('hooks/hooks.json').hooks[event][0].hooks[0];

  test(`${event} has a PowerShell command and a 15 second timeout`, () => {
    assert.equal(entry().commandWindows, `& "$env:CLAUDE_PLUGIN_ROOT\\hooks\\run-hook.cmd" ${script}`);
    assert.equal(entry().timeout, 15);
  });

  test(`${event} commandWindows prints hook JSON in PowerShell`, { skip: process.platform !== 'win32' }, () => {
    const { commandWindows } = entry();
    assert.ok(commandWindows, `${event} has no commandWindows`);

    const args = ['-NoProfile', '-NonInteractive', '-Command', commandWindows];
    const options = {
      timeout: entry().timeout * 1000,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: root, PLUGIN_ROOT: root },
    };
    let result = spawnSync('pwsh', args, options);
    if (result.error?.code === 'ENOENT') result = spawnSync('powershell.exe', args, options);

    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const context = hookPayload(event, result.stdout);
    assert.match(context, /Read the code a change touches/);
    assert.match(context, expectedContext);
  });
}
