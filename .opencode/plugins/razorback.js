/**
 * Razorback plugin for OpenCode.ai
 *
 * Registers razorback's skills directory via the config hook — no symlinks required.
 * Injects razorback bootstrap on the first user message via messages.transform
 * (not system.transform) to avoid per-turn token bloat and multi-system-message
 * issues with some models (Qwen, etc).
 *
 * The plugin removes the frontmatter and the blocks for other harnesses, then appends
 * OpenCode-specific tool mapping so the execution model stays consistent
 * across harnesses.
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Strip leading YAML frontmatter (supports LF and CRLF)
const stripFrontmatter = (content) => {
  const match = content.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n+|$)([\s\S]*)$/);
  return match ? match[1] : content;
};

const HARNESS_OPEN = /^<!-- harness:([a-z-]+) -->$/;
const HARNESS_CLOSE = '<!-- /harness -->';

// Drop harness blocks belonging to other harnesses, matching hooks/session-start.
// Fails open so a filter bug or all-other-harness file never injects an empty payload.
const filterHarnessBlocks = (content, keep) => {
  const lines = content.split(/\r?\n/);
  const kept = [];
  let skip = false;

  for (const line of lines) {
    const openMatch = line.match(HARNESS_OPEN);
    if (openMatch) {
      skip = openMatch[1] !== keep;
      continue;
    }
    if (line === HARNESS_CLOSE) {
      skip = false;
      continue;
    }
    if (!skip) kept.push(line);
  }

  const filtered = kept.join('\n').replace(/\n+$/, '');
  return filtered || content.replace(/\r\n/g, '\n').replace(/\n+$/, '');
};

// Opening of every injected bootstrap part. The already-injected guard matches
// it at the start of a part, so a prompt that merely mentions the tag is not
// mistaken for the bootstrap.
export const BOOTSTRAP_MARKER = '<EXTREMELY_IMPORTANT>\nYou have razorback.';

export const RazorbackPlugin = async ({ client, directory }) => {
  const razorbackSkillsDir = path.resolve(__dirname, '../../skills');
  let cachedBootstrap;

  // Helper to generate bootstrap content lazily once per plugin instance
  const getBootstrapContent = () => {
    if (cachedBootstrap !== undefined) return cachedBootstrap;

    const skillPath = path.join(razorbackSkillsDir, 'using-razorback', 'SKILL.md');
    let fullContent;
    try {
      fullContent = fs.readFileSync(skillPath, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        cachedBootstrap = null;
        return null;
      }
      throw err;
    }

    const content = filterHarnessBlocks(stripFrontmatter(fullContent), 'opencode');

    const toolMapping = `**Tool Mapping for OpenCode:**
When skills reference tools, substitute OpenCode equivalents:
- \`TodoWrite\` → \`todowrite\`
- \`TaskCreate\`/\`TaskUpdate\` → \`todowrite\`
- \`Agent\` tool (dispatching subagents) → opencode's \`Task\` tool. The built-in \`general\` subagent is suitable for most implementer work. Multiple \`Task\` calls in one turn run in parallel. Users can also \`@mention\` subagents manually.
- \`Skill\` tool → opencode's native \`skill\` tool. Skill ids are bare names, so drop the \`razorback:\` prefix skills use when they name each other (\`razorback:brainstorming\` → \`skill\` with \`name: "brainstorming"\`)
- \`Read\`/\`Write\`/\`Edit\`/\`Bash\` → your native tools

Use OpenCode's native \`skill\` tool to list and load skills.`;

    cachedBootstrap = `${BOOTSTRAP_MARKER}

**IMPORTANT: The using-razorback skill content is included below. It is ALREADY LOADED - you are currently following it. Do NOT use the skill tool to load "using-razorback" again - that would be redundant.**

${content}

${toolMapping}
</EXTREMELY_IMPORTANT>`;
    return cachedBootstrap;
  };

  return {
    // Inject skills path into live config so OpenCode discovers razorback skills
    // without requiring manual symlinks or config file edits.
    // This works because Config.get() returns a cached singleton — modifications
    // here are visible when skills are lazily discovered later.
    config: async (config) => {
      config.skills = config.skills || {};
      config.skills.paths = config.skills.paths || [];
      if (!config.skills.paths.includes(razorbackSkillsDir)) {
        config.skills.paths.push(razorbackSkillsDir);
      }
    },

    // Inject bootstrap into the first user message of each session.
    // Using a user message instead of a system message avoids:
    //   1. Token bloat from system messages repeated every turn
    //   2. Multiple system messages breaking Qwen and other models
    //
    // WARNING: this hook key is under the `experimental.` prefix. If OpenCode
    // stabilizes the API (renames to e.g. `chat.messages.transform`), this
    // plugin will silently stop injecting the bootstrap until the key below
    // is updated. Track OpenCode release notes when upgrading.
    'experimental.chat.messages.transform': async (_input, output) => {
      try {
        if (!output.messages.length) return;
        const firstUser = output.messages.find(m => m.info.role === 'user');
        if (!firstUser || !firstUser.parts.length) return;
        if (firstUser.parts.some(p => p.type === 'text' && p.text.startsWith(BOOTSTRAP_MARKER))) return;
        const bootstrap = getBootstrapContent();
        if (!bootstrap) return;
        const ref = firstUser.parts[0];
        firstUser.parts.unshift({ ...ref, type: 'text', text: bootstrap });
      } catch (err) {
        console.warn('razorback: messages.transform hook failed:', err);
      }
    }
  };
};
