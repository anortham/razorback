# Install razorback for OpenCode

## OpenCode 2.x

Use [native skills](https://opencode.ai/docs/skills/) and [startup instructions](https://opencode.ai/docs/instructions/). This loads the skill set and the routing guide directly. The 1.x JavaScript plugin's message hook and tool mapping do not run in this setup.

1. Clone the repository with Git, or reuse an existing clone.

   ```bash
   git clone https://github.com/anortham/razorback.git ~/razorback
   ```

2. Edit `~/.config/opencode/opencode.json` for all projects or the project's `opencode.json` for one workspace. Append to existing arrays and preserve other settings. Adjust both paths if you cloned elsewhere.

   ```json
   {
     "skills": ["~/razorback/skills"],
     "instructions": ["~/razorback/skills/using-razorback/SKILL.md"]
   }
   ```

3. Restart OpenCode and open a new session. Run this in a terminal after startup.

   ```bash
   opencode api skill.list
   ```

Look for `using-razorback` with a path inside the clone. If the first result is empty, allow discovery to finish and run it again. Ask the agent to load `brainstorming` with its native `skill` tool. OpenCode uses bare skill names.

## Updating and removing

Run `git -C ~/razorback pull --ff-only` and restart OpenCode. To uninstall, remove only the two entries you added to the arrays. The clone can be shared with other hosts.

## Migrating from OpenCode 1.x

Check `opencode --version`. The legacy plugin uses the 1.x `config` and `experimental.chat.messages.transform` hooks. On 2.5.1, installation can report success even though loading fails with “Plugin must export a default definition”. Remove the razorback entry from the old `plugin` or current `plugins` list before using the native setup above. Check for old symlinks under `~/.config/opencode/plugins/` and `~/.config/opencode/skills/` if you see duplicates.

If you still use 1.x, use this legacy configuration in `opencode.json`.

```json
{
  "plugin": ["razorback@git+https://github.com/anortham/razorback.git"]
}
```

Restart and ask OpenCode to load `brainstorming`. To pin a release, append `#` and a [release tag](https://github.com/anortham/razorback/releases) to the Git URL. Change the tag and restart to update.

## Troubleshooting on 2.x

- Run `opencode debug config` from the project to see which files OpenCode reads.
- If skills are missing, confirm the clone contains `skills/using-razorback/SKILL.md` and compare its path with both entries.
- If skills load only on request, check the `instructions` array and start a new session.
