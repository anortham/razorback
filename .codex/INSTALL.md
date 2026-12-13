# Installing Razorback for Codex CLI and ChatGPT Desktop

Enable razorback skills in Codex CLI or the ChatGPT desktop app with the Codex plugin install path first. Local clone plus skills symlink remains the development fallback.

## Prerequisites

- Git
- [Goldfish MCP Server](https://github.com/anortham/goldfish) is optional for persistent memory.

Razorback works with native search and file reads. Without Goldfish, keep useful
decisions and handoffs in the existing plan or report.

## Installation

### Preferred: Codex plugin install

1. **Use the repo-scoped Codex marketplace entry** in `.agents/plugins/marketplace.json` to install the `razorback` plugin from this repository.

2. **Enable multi-agent support** (required for parallel execution skills). Add to your Codex config:
   ```toml
   [features]
   multi_agent = true
   ```

3. **Restart Codex** (quit and relaunch the CLI or desktop app) so native skill discovery reloads the installed plugin skills.

4. **Update later** by refreshing the marketplace snapshot first. `codex plugin remove` keeps the snapshot, so a plain remove-and-add reinstalls the same version:
   ```bash
   codex plugin marketplace upgrade
   codex plugin remove razorback@razorback
   codex plugin add razorback@razorback
   ```

### Fallback: local clone plus skills symlink

1. **Clone the razorback repository:**
   ```bash
   git clone https://github.com/anortham/razorback.git ~/.codex/razorback
   ```

2. **Create the skills symlink:**
   ```bash
   mkdir -p ~/.agents/skills
   ln -s ~/.codex/razorback/skills ~/.agents/skills/razorback
   ```

   **Windows (PowerShell):**
   ```powershell
   New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.agents\skills"
   cmd /c mklink /J "$env:USERPROFILE\.agents\skills\razorback" "$env:USERPROFILE\.codex\razorback\skills"
   ```

3. **Enable multi-agent support** (required for parallel execution skills). Add to your Codex config:
   ```toml
   [features]
   multi_agent = true
   ```

4. **Restart Codex** (quit and relaunch the CLI or desktop app) to discover the skills.

## Verify

```bash
codex features list | grep '^multi_agent'
```

If you used the manual fallback, also verify the local skills path:

```bash
ls -la ~/.agents/skills/razorback
```

`multi_agent` should show as enabled. For the manual fallback, the path should be a symlink (or junction on Windows) pointing to your razorback skills directory.

## Updating

For the preferred plugin install path, refresh the marketplace snapshot first. `codex plugin remove` keeps the snapshot, so a plain remove-and-add reinstalls the same version:

```bash
codex plugin marketplace upgrade
codex plugin remove razorback@razorback
codex plugin add razorback@razorback
```

For the manual fallback:

```bash
cd ~/.codex/razorback && git pull
```

Skills update instantly through the fallback symlink. Restart Codex if you want the refreshed skill list reflected in discovery.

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

Optionally delete the clone: `rm -rf ~/.codex/razorback` (Windows: `Remove-Item -Recurse -Force "$env:USERPROFILE\.codex\razorback"`).

## Troubleshooting

### Skills not showing up

1. Restart Codex CLI or the ChatGPT desktop app. Native skill discovery runs at startup.
2. If you used the manual fallback, verify the symlink: `ls -la ~/.agents/skills/razorback`
3. If you used the manual fallback, check skills exist: `ls ~/.codex/razorback/skills`

### Windows junction issues

Junctions normally work without special permissions. If creation fails, try running PowerShell as administrator.

### Desktop built-in agents vs. `razorback:codex-cli`

The same Codex agent lifecycle applies in ChatGPT desktop app sessions that expose `spawn_agent`, `send_input`, `wait_agent`, and `close_agent`. The separate `razorback:codex-cli` skill is for launching an external Codex CLI reviewer or delegate, not for the desktop app's built-in tools.
