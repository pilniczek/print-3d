# print-3d

## Projects

Each project has its own folder in `src/`. Generators used by one project only live in that project's `tools/` folder. Generators shared by several projects live in `src/tools/`.

- [src/tiles/](src/tiles/) - tabletop tile STLs.
- [src/pokladna/](src/pokladna/) - blueprint drawings of the on-board computer parts (A2, A4).
- [src/pet-klicu/](src/pet-klicu/) - five-keys riddle: key drawing, key STLs, their generators and a warded lock opened only by the answer key ([key-lock-design.md](src/pet-klicu/key-lock-design.md), STLs in [stl/lock/](src/pet-klicu/stl/lock/)).
- [src/tools/](src/tools/) - shared drawing generators and title blocks; drawing rules and all generator commands in [src/tools/blueprint.md](src/tools/blueprint.md).

Run `npm install` once for the generator dependencies, then the commands in `src/tools/blueprint.md` from this folder.

## Environment setup

`.mcp.json` reads its secrets from environment variables. They live in `.env` (gitignored). `.env.example` lists every variable. [direnv](https://direnv.net) loads `.env` through `.envrc` (gitignored) whenever a shell enters this folder.

On a new machine:

1. Install direnv and hook it into bash (once per machine):

   ```bash
   sudo apt install direnv
   echo 'eval "$(direnv hook bash)"' >> ~/.bashrc
   ```

2. Create `.env` from the template and fill in the values (see the MCP sections below):

   ```bash
   cp .env.example .env
   ```

3. Create `.envrc` and allow it (run `direnv allow` again after any `.envrc` change):

   ```bash
   echo 'dotenv' > .envrc
   direnv allow
   ```

4. Open a new shell, `cd` into the project and run `claude`. Claude Code reads the variables only at startup, so restart it after you change `.env`.

## PrusaSlicer MCP

PrusaSlicer 3.x runs an MCP server at `http://127.0.0.1:16193/mcp`. `.mcp.json` registers it for Claude Code and reads the API key from `PRUSASLICER_MCP_KEY`.

1. In PrusaSlicer, open Preferences and turn on the MCP server.
2. Copy the API key into `PRUSASLICER_MCP_KEY` in `.env`.
3. Check the connection with `claude mcp list` - look for `prusaslicer` with `✔ Connected`. HTTP 401 means the key in `.env` does not match the one in PrusaSlicer, or Claude Code started before `.env` loaded.

Other port: set `PRUSASLICER_MCP_PORT` in `.env`.

Work on copies of projects. The server can change presets and overwrite project files, and a 3.x project opened in 2.x loses settings.

## Chrome DevTools MCP

Browsing model sites such as Printables uses the `chrome-devtools` MCP server from the user-scope Claude Code config, not from this repo. Check it with `claude mcp list`.

Downloaded models are untrusted. Save each one to its own new folder before importing it into PrusaSlicer.
