import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INVARIANTS as RULE_INVARIANTS } from '../scripts/check-rule-copies.mjs';
import { bashPath, forksStartedBy, hookPayload, locate, runIsolated, runWithClosedStdout, stracePath, withSandbox } from './helpers/hook-harness.mjs';
import { read, readJson, root } from './helpers/repo.mjs';

const hook = join(root, 'hooks/session-start');
const wrapper = join(root, 'hooks/run-hook.cmd');

const zshPath = locate('zsh');

function nestedPayload(stdout) {
  return hookPayload('SessionStart', stdout);
}

function inSandbox(fn) {
  return withSandbox('razorback-session-start-', fn);
}

function runSessionStart(env = {}, pluginRoot = root) {
  return execFileSync('bash', [join(pluginRoot, 'hooks/session-start')], {
    encoding: 'utf8',
    env: { ...process.env, PLUGIN_ROOT: '', CLAUDE_PLUGIN_ROOT: '', CURSOR_PLUGIN_ROOT: '', ANTIGRAVITY_CONVERSATION_ID: '', ...env },
  });
}

function codexEnv(pluginRoot) {
  return { PLUGIN_ROOT: pluginRoot, CLAUDE_PLUGIN_ROOT: pluginRoot, PLUGIN_DATA: tmpdir(), CLAUDE_PLUGIN_DATA: tmpdir(), CLAUDECODE: '1' };
}

function sessionTextFor(harness) {
  const kept = [];
  let owner = harness;
  for (const line of read('skills/using-razorback/references/session-start.md').split(/\r?\n/)) {
    const marker = line.match(/^<!-- (?:harness:([a-z-]+)|\/harness) -->$/);
    if (marker) owner = marker[1] ?? harness;
    else if (owner === harness) kept.push(line);
  }
  return kept.join('\n').trim();
}

function memo(fn) {
  let value;
  let computed = false;
  return () => {
    if (!computed) {
      value = fn();
      computed = true;
    }
    return value;
  };
}

const claudeCode = memo(() => JSON.parse(runSessionStart({ CLAUDE_PLUGIN_ROOT: root })));
const codex = memo(() => JSON.parse(runSessionStart(codexEnv(root))));
const cursor = memo(() => JSON.parse(runSessionStart({ CURSOR_PLUGIN_ROOT: root })));
const fallback = memo(() => JSON.parse(runSessionStart()));

const payloadOf = {
  'claude-code': () => claudeCode().hookSpecificOutput.additionalContext,
  codex: () => codex().hookSpecificOutput.additionalContext,
  cursor: () => cursor().additional_context,
  fallback: () => fallback().additionalContext,
};

const SHORT_ACCESS_TEXT = /Load a razorback skill with the `Skill` tool/;

const ACCESS_TEXT = {
  'claude-code': /\*\*In Claude Code:\*\*/,
  cursor: /\*\*In Cursor:\*\*/,
  codex: /\*\*In Codex \(CLI or desktop app\):\*\*/,
  opencode: /\*\*In OpenCode:\*\*/,
  antigravity: /\*\*In Antigravity:\*\*/,
};

test('session-start emits the Claude Code SessionStart hookSpecificOutput shape', () => {
  const parsed = claudeCode();

  assert.deepEqual(Object.keys(parsed), ['hookSpecificOutput']);
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.equal(typeof parsed.hookSpecificOutput.additionalContext, 'string');
  assert.ok(parsed.hookSpecificOutput.additionalContext.length > 0);
});

test('session-start emits the Cursor snake_case additional_context shape', () => {
  const parsed = cursor();

  assert.deepEqual(Object.keys(parsed), ['additional_context']);
  assert.equal(typeof parsed.additional_context, 'string');
  assert.ok(parsed.additional_context.length > 0);
});

test('session-start injects nothing in Antigravity', () => {
  assert.equal(runSessionStart({ ANTIGRAVITY_CONVERSATION_ID: 'conversation' }), '{}\n');
});

test('session-start falls back to the SDK-standard top-level additionalContext shape', () => {
  const parsed = fallback();

  assert.deepEqual(Object.keys(parsed), ['additionalContext']);
  assert.equal(typeof parsed.additionalContext, 'string');
  assert.ok(parsed.additionalContext.length > 0);
});

test('cursor branch wins when both plugin-root vars are set', () => {
  const parsed = JSON.parse(runSessionStart({ CURSOR_PLUGIN_ROOT: root, CLAUDE_PLUGIN_ROOT: root }));

  assert.deepEqual(Object.keys(parsed), ['additional_context']);
});

test('plugin-root vars win over the conversation id that a host started from Antigravity inherits', () => {
  const ANTIGRAVITY_CONVERSATION_ID = 'conversation';

  assert.deepEqual(Object.keys(JSON.parse(runSessionStart({ ANTIGRAVITY_CONVERSATION_ID, CLAUDE_PLUGIN_ROOT: root }))), ['hookSpecificOutput']);
  assert.deepEqual(Object.keys(JSON.parse(runSessionStart({ ANTIGRAVITY_CONVERSATION_ID, CURSOR_PLUGIN_ROOT: root }))), ['additional_context']);
});

test('every branch injects the razorback bootstrap envelope', () => {
  for (const [branch, payload] of Object.entries(payloadOf)) {
    assert.match(payload(), /You have razorback\./, `${branch} must announce razorback`);
    assert.match(payload(), /razorback:using-razorback/, `${branch} must name the skill`);
  }
});

test('codex branch wins only when both plugin-root vars are set and equal', () => {
  const claudeText = payloadOf['claude-code']();

  assert.notEqual(payloadOf.codex(), claudeText);
  assert.equal(nestedPayload(runSessionStart({ PLUGIN_ROOT: '/other', CLAUDE_PLUGIN_ROOT: root })), claudeText);
  assert.equal(nestedPayload(runSessionStart({ ...codexEnv(root), ANTIGRAVITY_CONVERSATION_ID: 'conversation' })), payloadOf.codex());
  assert.deepEqual(Object.keys(JSON.parse(runSessionStart({ ...codexEnv(root), CURSOR_PLUGIN_ROOT: root }))), ['additional_context']);
});

test('codex session text gives the rules that Codex agents did not find in reference files', () => {
  const text = payloadOf.codex();

  assert.doesNotMatch(text, /with the `Skill` tool|Ultracode/);
  assert.match(text, /read its `SKILL\.md` in full at the path in the skill list/);
  assert.match(text, /fork_turns="none"/);
  assert.match(text, /one empty `write_stdin`/);
});

test('codex session text lists 10 to 14 triggers that name real skills', () => {
  const triggers = payloadOf.codex().match(/^- .+ -> `razorback:[a-z-]+`$/gm) ?? [];

  assert.ok(triggers.length >= 10 && triggers.length <= 14, `${triggers.length} triggers`);
  for (const trigger of triggers) {
    const skill = trigger.match(/`razorback:([a-z-]+)`$/)[1];
    assert.ok(existsSync(join(root, 'skills', skill, 'SKILL.md')), skill);
  }
});

test('claude-code session text says how Ultracode and razorback combine', () => {
  const text = payloadOf['claude-code']();

  assert.match(text, /When Ultracode is on, use the Workflow tool/);
  assert.match(text, /finish line in one sentence/);
  assert.match(text, /references\/workflow-tool\.md/);
});

test('every session text carries the stop rule, the cleanup trigger, and the publication policy', () => {
  for (const harness of ['claude-code', 'codex']) {
    const text = payloadOf[harness]();
    assert.match(text, /When the request is met and checked, stop\./, harness);
    assert.match(text, /"merge it", "I merged it", or a notice of a merged PR/, harness);
    assert.match(text, /## Publication policy/, harness);
  }
});

test('codex branch falls back to its filtered skill when the short session text is missing', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));
    writeFileSync(join(sandbox, 'skills/using-razorback/SKILL.md'), read('skills/using-razorback/SKILL.md'));

    const payload = nestedPayload(runSessionStart(codexEnv(sandbox), sandbox));

    assert.match(payload, ACCESS_TEXT.codex);
    assert.doesNotMatch(payload, ACCESS_TEXT['claude-code']);
    assert.doesNotMatch(payload, /use the 'Skill' tool/);
  });
});

test('claude-code branch injects the short session text and nothing else', () => {
  const text = sessionTextFor('claude-code');

  assert.match(text, SHORT_ACCESS_TEXT);
  assert.equal(
    payloadOf['claude-code'](),
    `<EXTREMELY_IMPORTANT>\nYou have razorback.\n\n${text}\n</EXTREMELY_IMPORTANT>`,
  );
});

test('claude-code branch drops carriage returns from the short session text', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback/references'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));
    writeFileSync(join(sandbox, 'skills/using-razorback/references/session-start.md'), 'ONE\r\nTWO\r\n');

    assert.match(nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox)), /\n\nONE\nTWO\n<\/EXTREMELY_IMPORTANT>$/);
  });
});

test('claude-code branch falls back to its filtered skill when the short session text is missing or empty', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback/references'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));
    writeFileSync(join(sandbox, 'skills/using-razorback/SKILL.md'), read('skills/using-razorback/SKILL.md'));

    const missing = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));
    writeFileSync(join(sandbox, 'skills/using-razorback/references/session-start.md'), '\n\n');
    const empty = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));

    writeFileSync(join(sandbox, 'skills/using-razorback/references/session-start.md'), '\r\n\r\n');
    const blankCrlf = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));

    assert.equal(empty, missing);
    assert.equal(blankCrlf, missing);
    assert.match(missing, ACCESS_TEXT['claude-code']);
    for (const id of ['cursor', 'codex', 'opencode', 'antigravity']) {
      assert.doesNotMatch(missing, ACCESS_TEXT[id], `claude-code payload must not carry ${id} access text`);
    }
  });
});

test('cursor branch keeps its own access text and strips other harnesses', () => {
  const payload = payloadOf.cursor();

  assert.match(payload, ACCESS_TEXT.cursor);
  for (const id of ['claude-code', 'codex', 'opencode', 'antigravity']) {
    assert.doesNotMatch(payload, ACCESS_TEXT[id], `cursor payload must not carry ${id} access text`);
  }
});

test('unknown-platform fallback injects every harness unfiltered', () => {
  const payload = payloadOf.fallback();

  for (const [id, pattern] of Object.entries(ACCESS_TEXT)) {
    assert.match(payload, pattern, `fallback payload must carry ${id} access text`);
  }
});

test('filtered branches strip the platform-adaptation bullets of other harnesses', () => {
  for (const branch of ['claude-code', 'cursor']) {
    const payload = payloadOf[branch]();

    assert.doesNotMatch(payload, /- \*\*Codex:\*\*/, `${branch} must not carry the Codex tool mapping`);
    assert.doesNotMatch(payload, /- \*\*OpenCode:\*\*/, `${branch} must not carry the OpenCode tool mapping`);
  }
});

test('filtered branches consume the harness markers rather than leaking them', () => {
  for (const branch of ['claude-code', 'codex', 'cursor']) {
    assert.doesNotMatch(payloadOf[branch](), /<!-- \/?harness/, `${branch} must not leak marker comments`);
  }
});

test('filtered branches strip leading YAML frontmatter', () => {
  for (const branch of ['claude-code', 'cursor']) {
    const payload = payloadOf[branch]();

    assert.doesNotMatch(payload, /^---\nname: using-razorback/m, `${branch} must strip YAML frontmatter`);
    assert.doesNotMatch(payload, /^name: using-razorback$/m, `${branch} must not carry frontmatter name`);
  }
});

test('unknown-platform fallback injects SKILL.md verbatim, markers included', () => {
  // Nothing identifies the reader, so nothing may be stripped; the markers ride
  // along as inert HTML comments.
  assert.ok(payloadOf.fallback().includes(read('skills/using-razorback/SKILL.md').trim()));
});

test('every branch carries every check-rule-copies invariant', () => {
  assert.ok(RULE_INVARIANTS.length > 0, 'no invariant parsed from check-rule-copies.mjs');
  for (const [branch, payload] of Object.entries(payloadOf)) {
    const text = payload();
    for (const phrase of RULE_INVARIANTS) {
      assert.ok(text.includes(phrase), `${branch} payload is missing rule invariant: "${phrase}"`);
    }
  }
});

test('harness filtering fails open when the skill carries no markers', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));

    const unmarked = read('skills/using-razorback/SKILL.md')
      .split('\n')
      .filter((line) => !/^<!-- \/?harness/.test(line))
      .join('\n');
    writeFileSync(join(sandbox, 'skills/using-razorback/SKILL.md'), unmarked);

    const payload = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));
    const unmarkedBody = unmarked.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();

    for (const [id, pattern] of Object.entries(ACCESS_TEXT)) {
      assert.match(payload, pattern, `markerless skill must inject ${id} access text unfiltered`);
    }
    assert.ok(payload.includes(unmarkedBody), 'markerless skill body must be injected verbatim');
  });
});

test('harness filtering fails open rather than injecting an empty payload', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));

    // Every line belongs to another harness, so a filter without an empty-result
    // guard would strip the skill down to nothing.
    writeFileSync(
      join(sandbox, 'skills/using-razorback/SKILL.md'),
      '<!-- harness:codex -->\nCODEX ONLY BOOTSTRAP\n<!-- /harness -->\n',
    );

    const payload = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));

    assert.match(payload, /CODEX ONLY BOOTSTRAP/, 'an empty filter result must fall back to full content');
  });
});

test('hooks.json dispatches session-start through bash with the unchanged polyglot command', () => {
  const entry = readJson('hooks/hooks.json').hooks.SessionStart[0].hooks[0];

  assert.equal(entry.type, 'command');
  assert.equal(entry.shell, 'bash');
  assert.equal(entry.command, '"${CLAUDE_PLUGIN_ROOT}/hooks/run-hook.cmd" session-start');
});

test('hooks/session-start keeps its hardened bash contract', () => {
  const script = read('hooks/session-start');

  assert.match(script, /^#!\/usr\/bin\/env bash/);
  assert.match(script, /set -euo pipefail/);
  assert.match(script, /escape_for_json/);
  // printf, not heredoc: bash 5.3+ hangs on heredocs here.
  assert.match(script, /printf/);
  assert.doesNotMatch(script, /<<-?\s*['"]?EOF/);
});

test('harness filtering treats a marker with an invalid id as ordinary content', () => {
  inSandbox((sandbox) => {
    mkdirSync(join(sandbox, 'hooks'), { recursive: true });
    mkdirSync(join(sandbox, 'skills/using-razorback'), { recursive: true });
    copyFileSync(hook, join(sandbox, 'hooks/session-start'));
    writeFileSync(
      join(sandbox, 'skills/using-razorback/SKILL.md'),
      [
        '<!-- harness:claude-code -->',
        'KEEP CLAUDE',
        '<!-- /harness -->',
        '<!-- harness:Not Valid -->',
        'ODD MARKER LINE',
        '<!-- harness:codex -->',
        'DROP CODEX',
        '<!-- /harness -->',
        'TAIL',
        '',
        '',
      ].join('\n'),
    );

    const payload = nestedPayload(runSessionStart({ CLAUDE_PLUGIN_ROOT: sandbox }, sandbox));

    assert.match(payload, /KEEP CLAUDE\n<!-- harness:Not Valid -->\nODD MARKER LINE\nTAIL\n<\/EXTREMELY_IMPORTANT>$/);
    assert.doesNotMatch(payload, /DROP CODEX/);
  });
});

test('session-start emits the Claude Code shape when PATH is empty', () => {
  const payload = nestedPayload(runIsolated(bashPath, [hook], { CLAUDE_PLUGIN_ROOT: root }));

  assert.match(payload, /You have razorback\./);
  assert.match(payload, SHORT_ACCESS_TEXT);
  assert.doesNotMatch(payload, ACCESS_TEXT.cursor);
  assert.doesNotMatch(payload, /Error reading using-razorback skill/);
});

test('session-start emits the Codex text when PATH is empty', () => {
  assert.equal(nestedPayload(runIsolated(bashPath, [wrapper, 'session-start'], codexEnv(root))), payloadOf.codex());
});

test('session-start emits the Cursor shape when PATH is empty', () => {
  const parsed = JSON.parse(runIsolated(bashPath, [hook], { CURSOR_PLUGIN_ROOT: root }));

  assert.deepEqual(Object.keys(parsed), ['additional_context']);
  assert.match(parsed.additional_context, ACCESS_TEXT.cursor);
  assert.doesNotMatch(parsed.additional_context, ACCESS_TEXT['claude-code']);
});

test('the command that agy plugin import writes injects nothing when PATH is empty', () => {
  const stdout = runIsolated(
    bashPath,
    ['./hooks/run-hook.cmd', 'session-start'],
    { PLUGIN_ROOT: root, ANTIGRAVITY_CONVERSATION_ID: 'conversation' },
    { cwd: root },
  );

  assert.equal(stdout, '{}\n');
});

test('run-hook.cmd dispatches session-start when PATH is empty', () => {
  const payload = nestedPayload(runIsolated(bashPath, [wrapper, 'session-start'], { CLAUDE_PLUGIN_ROOT: root }));

  assert.match(payload, /You have razorback\./);
  assert.doesNotMatch(payload, /Error reading using-razorback skill/);
});

test('session-start run by bare filename from hooks/ still resolves the plugin root', () => {
  const payload = nestedPayload(
    runIsolated(bashPath, ['session-start'], { CLAUDE_PLUGIN_ROOT: root }, { cwd: join(root, 'hooks') }),
  );

  assert.match(payload, SHORT_ACCESS_TEXT);
  assert.doesNotMatch(payload, /Error reading using-razorback skill/);
});

test('run-hook.cmd run by bare filename from hooks/ still dispatches session-start', () => {
  const payload = nestedPayload(
    runIsolated(bashPath, ['run-hook.cmd', 'session-start'], { CLAUDE_PLUGIN_ROOT: root }, { cwd: join(root, 'hooks') }),
  );

  assert.match(payload, SHORT_ACCESS_TEXT);
});

test('session-start reached through a backslash path still reads the skill', { skip: process.platform === 'win32' }, () => {
  inSandbox((sandbox) => {
    symlinkSync(join(root, 'hooks'), join(sandbox, 'hooks'));
    symlinkSync(join(root, 'skills'), join(sandbox, 'skills'));
    symlinkSync(hook, join(sandbox, 'hooks\\session-start'));

    const payload = nestedPayload(
      runIsolated(bashPath, ['hooks\\session-start'], { CLAUDE_PLUGIN_ROOT: root }, { cwd: sandbox }),
    );

    assert.match(payload, SHORT_ACCESS_TEXT);
    assert.doesNotMatch(payload, /Error reading using-razorback skill/);
  });
});

test('session-start exits 0 silently when stdout is closed early', () => {
  inSandbox((sandbox) => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      for (const args of [[hook], [wrapper, 'session-start']]) {
        const { status, stderr } = runWithClosedStdout(sandbox, args);
        assert.equal(status, 0, `${args.join(' ')} exited ${status}`);
        assert.equal(stderr, '', `${args.join(' ')} wrote to stderr`);
      }
    }
  });
});

test('run-hook.cmd run by zsh without bash on PATH dispatches session-start through zsh', { skip: !zshPath }, () => {
  inSandbox((sandbox) => {
    const binDir = join(sandbox, 'bin');
    mkdirSync(binDir);
    symlinkSync(zshPath, join(binDir, 'zsh'));

    const payload = nestedPayload(runIsolated(zshPath, [wrapper, 'session-start'], { PATH: binDir, CLAUDE_PLUGIN_ROOT: root }));

    assert.match(payload, /You have razorback\./);
  });
});

test('run-hook.cmd exits 0 silently when neither bash nor zsh is on PATH', { skip: !zshPath }, () => {
  const result = spawnSync(zshPath, [wrapper, 'session-start'], {
    encoding: 'utf8',
    env: { PATH: '', HOME: tmpdir(), CLAUDE_PLUGIN_ROOT: root },
  });

  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});

test('session-start and run-hook.cmd start no child processes', { skip: !stracePath }, () => {
  inSandbox((sandbox) => {
    for (const args of [[hook], [wrapper, 'session-start']]) {
      assert.deepEqual(forksStartedBy(sandbox, args), [], `${args.join(' ')} started child processes`);
    }
  });
});

test('hooks/session-start uses bash builtins only', () => {
  const script = read('hooks/session-start');

  assert.doesNotMatch(script, /\$\(/);
  assert.doesNotMatch(script, /\b(awk|cat|dirname|sed|grep|pwd)\b/);
  assert.doesNotMatch(script, /<</);
  assert.match(script, /^case "\$0" in$/m);
  assert.match(script, /IFS= read -r -d '' using_razorback_content < "\$skill_md"/);
  assert.match(script, /while IFS= read -r line/);
  assert.match(script, /^emit_json\(\) \{$/m);
  assert.match(script, /trap '' PIPE/);
  assert.match(script, /printf "\$@" 2>\/dev\/null \|\| true/);
  assert.doesNotMatch(script, /^\s*printf '\{/m);
});

test('hooks/run-hook.cmd stays a polyglot that resolves bash without PATH or dirname', () => {
  const script = read('hooks/run-hook.cmd');
  const [cmdHalf, bashHalf] = script.split('\nCMDBLOCK\n');

  assert.match(script, /^: << 'CMDBLOCK'\n@echo off\n/);
  assert.equal(typeof bashHalf, 'string');

  assert.match(cmdHalf, /^setlocal$/m);
  assert.match(cmdHalf, /if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\\Programs\\Git\\bin\\bash\.exe"/);
  assert.match(cmdHalf, /'"%SystemRoot%\\System32\\where\.exe" \$PATH:bash 2\^>nul'/);
  assert.match(cmdHalf, /if not "%%~xB"==""/);
  assert.match(cmdHalf, /"%SystemRoot%\\System32\\"/);
  assert.match(cmdHalf, /"%SystemRoot%\\Sysnative\\"/);
  assert.match(cmdHalf, /"%LOCALAPPDATA%\\Microsoft\\WindowsApps\\"/);
  assert.match(cmdHalf, /razorback: no bash found on Windows/);
  assert.match(cmdHalf, /\n"%BASH_EXE%" "%HOOK_DIR%%~1" %2 %3 %4 %5 %6 %7 %8 %9\nexit \/b %ERRORLEVEL%$/);
  assert.doesNotMatch(cmdHalf, /^where bash/m);
  assert.doesNotMatch(cmdHalf, /\(\n[^)]*"%BASH_EXE%"/);

  assert.doesNotMatch(bashHalf, /\$\(/);
  assert.doesNotMatch(bashHalf, /\bdirname\b/);
  assert.match(bashHalf, /^case "\$0" in$/m);
  assert.match(bashHalf, /if \[ -n "\$\{BASH:-\}" \]; then\n\s+shell="\$BASH"/);
  assert.match(bashHalf, /elif command -v bash >\/dev\/null 2>&1; then\n\s+shell="bash"/);
  assert.match(bashHalf, /elif command -v zsh >\/dev\/null 2>&1; then\n\s+shell="zsh"/);
  assert.match(bashHalf, /else\n\s+exit 0\nfi/);
  assert.match(bashHalf, /exec "\$shell" "\$\{SCRIPT_DIR\}\/\$\{SCRIPT_NAME\}" "\$@"/);
});
