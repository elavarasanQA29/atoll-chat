import { existsSync } from "node:fs";
import path from "node:path";

export const isolatedCommands = ["--import", new URL("./fixture-commands.mjs", import.meta.url).href];

// The remaining Node fixtures need no tools or shell variables.
export const nodeEnv: Record<string, string> = process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};

// Use Git for Windows' own Bash, never the Windows launcher for WSL.
function tools() {
  if (process.platform !== "win32") return { PATH: "/usr/bin:/bin", FIXTURE_BASH: "/bin/bash" };
  const roots = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Git"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs", "Git"),
  ];
  const root = roots.find((dir) => dir && existsSync(path.join(dir, "usr/bin/bash.exe")));
  if (!root) throw new Error("Script tests require Git for Windows with Bash.");
  const bin = path.join(root, "usr/bin");
  return { PATH: [path.join(root, "cmd"), bin].join(path.delimiter), FIXTURE_BASH: path.join(bin, "bash.exe") };
}

// Start from an allowlist. In particular, don't pass credentials, Git overrides or NODE_OPTIONS.
export function fixtureEnv(dir: string): Record<string, string> {
  return {
    ...tools(),
    ...nodeEnv,
    HOME: dir,
    USERPROFILE: dir,
    TEMP: dir,
    TMP: dir,
    TMPDIR: dir,
    GIT_CONFIG_GLOBAL: path.join(dir, "gitconfig"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_ALLOW_PROTOCOL: "file",
    GIT_TERMINAL_PROMPT: "0",
  };
}
