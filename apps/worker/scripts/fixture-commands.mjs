// Loaded only in the Node subprocess exercising a script. Windows can skip an
// extensionless Bash fixture on PATH and execute the real gh.exe instead.
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

const { spawnSync } = childProcess;
childProcess.spawnSync = (command, args, options) => {
  if (command === "git") return spawnSync(command, args, options);
  if ((command === "gh" || command === "pnpm") && process.env.FIXTURE_BIN) {
    const script = path.join(process.env.FIXTURE_BIN, command);
    return spawnSync(process.env.FIXTURE_BASH, ["--noprofile", "--norc", script, ...args], options);
  }
  throw new Error(`No fixture for ${command}`);
};
syncBuiltinESMExports();

globalThis.fetch = async () => {
  throw new Error("Script fixtures must use local files.");
};
