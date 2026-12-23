import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { fixtureEnv, isolatedCommands } from "./fixture-env.ts";

it("restricts Git to local fixtures and leaves the caller's environment behind", () => {
  const dir = path.join(tmpdir(), "fixture with spaces");
  vi.stubEnv("FIXTURE_HOST_ONLY", "not for children");
  try {
    const env = fixtureEnv(dir);
    expect(env.FIXTURE_HOST_ONLY).toBeUndefined();
    expect(env.HOME).toBe(dir);
    expect(env.GIT_CONFIG_GLOBAL).toBe(path.join(dir, "gitconfig"));
    expect(env.GIT_CONFIG_NOSYSTEM).toBe("1");
    expect(env.GIT_ALLOW_PROTOCOL).toBe("file");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("routes tool names to Bash fixtures and refuses other commands and fetches", () => {
  // Replace the underlying launcher first, so even a missing guard cannot invoke a real CLI.
  const capture = `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    childProcess.spawnSync = (command, args) => [command, ...args];
    syncBuiltinESMExports();
  `;
  const checks = `
    import assert from 'node:assert/strict';
    import { spawnSync } from 'node:child_process';
    import path from 'node:path';
    assert.throws(() => spawnSync('gh', []), /No fixture/);
    process.env.FIXTURE_BIN = 'mock tools';
    for (const name of ['gh', 'pnpm']) {
      assert.deepEqual(spawnSync(name, ['example']), [
        process.env.FIXTURE_BASH, '--noprofile', '--norc', path.join('mock tools', name), 'example',
      ]);
    }
    assert.throws(() => spawnSync('wrangler', []), /No fixture/);
    await assert.rejects(fetch('data:,local'), /local files/);
  `;
  const args = ["--import", `data:text/javascript,${encodeURIComponent(capture)}`, ...isolatedCommands, "--input-type=module", "--eval", checks];
  const result = spawnSync(process.execPath, args, { encoding: "utf8", env: fixtureEnv(tmpdir()) });
  expect(result.status, result.stderr).toBe(0);
});
