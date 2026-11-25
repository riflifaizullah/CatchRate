import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface RunningApp {
  url: string;
  port: number;
  pid: number;
  healthCheck: () => Promise<boolean>;
  stop: () => Promise<void>;
}

const activeChildren = new Set<ChildProcess>();
let cleanupRegistered = false;

function forceKillSync(child: ChildProcess): void {
  if (child.exitCode !== null || child.killed) return;
  const pid = child.pid;
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      shell: false,
      stdio: 'ignore',
    });
  } else {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

function registerProcessCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;

  const killAll = () => {
    for (const child of activeChildren) {
      forceKillSync(child);
    }
    activeChildren.clear();
  };

  process.on('exit', killAll);
  process.on('SIGINT', () => {
    killAll();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    killAll();
    process.exit(143);
  });
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) {
    activeChildren.delete(child);
    return;
  }

  const closed = new Promise<void>((resolve) => {
    child.once('close', () => resolve());
    child.once('exit', () => resolve());
  });

  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      shell: false,
      stdio: 'ignore',
    });
  } else {
    child.kill('SIGTERM');
  }

  const timer = setTimeout(() => {
    forceKillSync(child);
  }, 1500);
  timer.unref();

  await Promise.race([
    closed,
    new Promise<void>((resolve) => {
      const fallback = setTimeout(resolve, 3000);
      fallback.unref();
    }),
  ]);
  clearTimeout(timer);
  activeChildren.delete(child);
}

async function checkHealthUrl(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const res = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

export async function startApp(
  appDir: string,
  opts?: { readyTimeoutMs?: number; healthTimeoutMs?: number },
): Promise<RunningApp> {
  registerProcessCleanup();

  const readyTimeoutMs = opts?.readyTimeoutMs ?? 8000;
  const healthTimeoutMs = opts?.healthTimeoutMs ?? 3000;
  const serverPath = path.join(appDir, 'server.ts');
  if (!fs.existsSync(serverPath)) {
    throw new Error(`App server.ts not found at ${serverPath}`);
  }

  const child = spawn(process.execPath, [serverPath], {
    cwd: appDir,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeChildren.add(child);

  let stderrBuf = '';
  let stdoutBuf = '';

  const port = await new Promise<number>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            `Timed out after ${readyTimeoutMs}ms waiting for READY from ${serverPath}. stderr: ${stderrBuf.trim()}`,
          ),
        ),
      );
    }, readyTimeoutMs);

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? '';
      for (const line of lines) {
        const match = /^READY (\d+)$/.exec(line.trim());
        if (match) {
          const parsedPort = Number(match[1]);
          if (parsedPort > 0 && parsedPort <= 65535) {
            finish(() => resolve(parsedPort));
            return;
          }
        }
      }
    });

    child.once('error', (err) => {
      finish(() => reject(new Error(`Failed to spawn ${serverPath}: ${err.message}`)));
    });

    child.once('exit', (code, signal) => {
      finish(() =>
        reject(
          new Error(
            `App exited before READY (code=${code}, signal=${signal}) from ${serverPath}. stderr: ${stderrBuf.trim()}`,
          ),
        ),
      );
    });
  }).catch(async (err) => {
    await stopChild(child);
    throw err;
  });

  const url = `http://127.0.0.1:${port}`;
  const healthy = await checkHealthUrl(url, healthTimeoutMs);
  if (!healthy) {
    await stopChild(child);
    throw new Error(`Initial health check failed at ${url}/health`);
  }

  let stopped = false;
  return {
    url,
    port,
    pid: child.pid ?? -1,
    healthCheck: async () => {
      if (stopped || child.exitCode !== null) return false;
      return checkHealthUrl(url, healthTimeoutMs);
    },
    stop: async () => {
      if (stopped) return;
      stopped = true;
      await stopChild(child);
    },
  };
}
