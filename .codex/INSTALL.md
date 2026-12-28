# Install razorback for Codex CLI and ChatGPT desktop

Choose one method per user profile. Git is required. [Goldfish MCP Server](https://github.com/anortham/goldfish) is optional for persistent memory.

## Marketplace install

Use a current Codex CLI in a terminal under the same user profile as the desktop app. If the marketplace is already configured, skip the first command.

```bash
codex plugin marketplace add anortham/razorback
codex plugin add razorback@razorback
codex plugin list --marketplace razorback
```

The repository's [marketplace entry](../.agents/plugins/marketplace.json) lists the plugin as `razorback@razorback`. Look for **installed, enabled**. Restart Codex or ChatGPT desktop and check for `using-razorback` in a new session. Delegation is optional and depends on the session's available tools.

On Windows, install Git for Windows with Git Bash. PowerShell starts the hooks, and Git Bash runs their scripts. Open `/hooks` in Codex to review and trust the razorback hooks after installation and updates.

## Skills only, without the CLI

For local development or a desktop install without the CLI, link the clone's skills into your user skills directory. Check that the destination does not already exist.

**macOS or Linux**

```bash
git clone https://github.com/anortham/razorback.git ~/.codex/razorback
mkdir -p ~/.agents/skills
ln -s ~/.codex/razorback/skills ~/.agents/skills/razorback
ls -l ~/.agents/skills/razorback/using-razorback/SKILL.md
```

**Windows PowerShell**

```powershell
git clone https://github.com/anortham/razorback.git "$HOME\.codex\razorback"
New-Item -ItemType Directory -Force -Path "$HOME\.agents\skills"
New-Item -ItemType Junction -Path "$HOME\.agents\skills\razorback" -Target "$HOME\.codex\razorback\skills"
Test-Path "$HOME\.agents\skills\razorback\using-razorback\SKILL.md"
```

The last command should list the file or return `True`. Restart the app and check for `using-razorback` in a new session.

## Updating

Refresh the marketplace snapshot before installing again. Removing the plugin alone leaves the old snapshot in place.

```bash
codex plugin marketplace upgrade razorback
codex plugin add razorback@razorback
codex plugin list --marketplace razorback
```

For the skills-only install, run `git -C ~/.codex/razorback pull --ff-only` instead. Restart the app after either update.

After each plugin update, open `/hooks` in Codex and trust the razorback hooks again. Codex does not run a changed hook until you trust it.

## Uninstalling

If you installed via the Codex plugin path, remove the `razorback` plugin from Codex:

```bash
codex plugin remove razorback@razorback
```

If you used the manual fallback:

```bash
rm ~/.agents/skills/razorback
```

**Windows (PowerShell):**
```powershell
Remove-Item "$env:USERPROFILE\.agents\skills\razorback"
```

Keep the clone if you have local work or another host uses it.

## Show skill descriptions

Codex 0.177 and later hides skill descriptions by default (feature `omit_skill_descriptions`), so an agent sees only skill names and paths. The razorback session text lists the most important triggers. To show every description, set this in `~/.codex/config.toml` and restart Codex:

```toml
[features]
omit_skill_descriptions = false
```

This adds about 3,000 tokens to each session. Remove a duplicate registration first (see below), or you pay twice.

## Troubleshooting

- If `codex plugin` is unknown, update the CLI or use the skills-only method.
- If the CLI lists an enabled plugin but desktop does not show it, check that both use the same Codex home and that your workspace allows plugins.
- If skills appear twice, the plugin and a link are both registered. Look for a razorback link in `~/.agents/skills` and `~/.codex/skills`, and keep only the plugin or only the link. The [toolkit doctor](../README.md#toolkit-doctor) with `--home "$HOME"` finds both.
