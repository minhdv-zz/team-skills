Backup copies of the MCP/app connection scripts (live copies are in ~/.config/texturecraft/, token in ~/.config/texturecraft/control-token, chmod 600; create it with `head -c 24 /dev/urandom | base64 | tr -d '/+=' > control-token`).
- launch.sh [file.tcraft]: starts TextureCraft on port 7878 with TEXTURECRAFT_CONTROL_TOKEN from the token file (the app then does not write a random /tmp token).
- mcp.sh: what `~/.claude.json` mcpServers.texturecraft-app runs (exports the token, `texturecraft-cli mcp --bridge 7878`).
- connect.sh [file.tcraft]: run FIRST in every session: starts the app if port 7878 is free, writes the token to /tmp/texturecraft-control-7878.token, restarts only THIS Claude's bridge (anchored pkill, parent = the claude process), checks app auth. Paths inside are absolute to this machine: adjust if the AppImage moves.

## 2026-12-14: TextureCraft 0.7.3 + two apps at once
- Files saved by 0.7.3 are format 3; the old 0.6.1 extract cannot open them. `launch.sh` now runs `texturecraft_0.7.3_extracted` (backup of the old scripts: `~/.config/texturecraft/.bak_0.6.1/`).
- `launch.sh [-p PORT] [file]` (default 7878). `connect.sh [A.tcraft [B.tcraft]]`: A on 7878 (MCP `texturecraft-app`), B on 7879 (MCP `texturecraft-app2`, wrapper `mcp2.sh`, registered with `claude mcp add -s user`). It launches an app only if its port is free and a file was given, restarts this session's bridges, prints project/path/modified per port.
- 0.7.3 `texturecraft-cli mcp --bridge` rejects `--read-root/--write-root` and warns it is deprecated (replacement: Edit > Settings > AI Agents).
- A newly registered MCP server only appears after `/mcp` reconnect or a new session.
