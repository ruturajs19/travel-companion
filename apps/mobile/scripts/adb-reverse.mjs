import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const sdkCandidates = [
  process.env.ANDROID_HOME &&
    join(process.env.ANDROID_HOME, 'platform-tools', 'adb'),
  process.env.ANDROID_SDK_ROOT &&
    join(process.env.ANDROID_SDK_ROOT, 'platform-tools', 'adb'),
  join(homedir(), 'Library', 'Android', 'sdk', 'platform-tools', 'adb'),
  join(homedir(), 'Android', 'Sdk', 'platform-tools', 'adb'),
].filter(Boolean);

const adb =
  sdkCandidates.find((bin) => existsSync(bin)) ??
  (spawnSync('adb', ['version'], { stdio: 'ignore' }).status === 0
    ? 'adb'
    : null);

if (!adb) {
  console.warn('[adb-reverse] adb not found — skipping port forwarding.');
  process.exit(0);
}

for (const port of ['3001', '8081']) {
  const res = spawnSync(adb, ['reverse', `tcp:${port}`, `tcp:${port}`], {
    stdio: 'pipe',
  });
  if (res.status === 0) {
    console.log(`[adb-reverse] Forwarded tcp:${port} -> localhost:${port}`);
  } else {
    const err = res.stderr?.toString().trim() || 'no device connected';
    console.warn(`[adb-reverse] Skipped tcp:${port}: ${err}`);
  }
}
