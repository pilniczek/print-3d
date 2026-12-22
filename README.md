# print-3d

## PrusaSlicer MCP

PrusaSlicer 3.x runs an MCP server at `http://127.0.0.1:16193/mcp`. `.mcp.json` registers it for Claude Code and reads the API key from `PRUSASLICER_MCP_KEY`.

1. In PrusaSlicer, open Preferences and turn on the MCP server.
2. Put the API key in `.env` (gitignored):

   ```bash
   PRUSASLICER_MCP_KEY=<api-key>
   ```

3. Start Claude Code with `.env` loaded:

   ```bash
   set -a && source .env && set +a && claude
   ```

4. Check the connection with `claude mcp list` - look for `prusaslicer` with `✔ Connected`.

Other port: set `PRUSASLICER_MCP_PORT` in `.env`.

Work on copies of projects. The server can change presets and overwrite project files, and a 3.x project opened in 2.x loses settings.
