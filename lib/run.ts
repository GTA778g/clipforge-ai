import { spawn } from "node:child_process";

export type RunOptions = {
  cwd?: string;
  timeoutMs?: number;
  onStderr?: (chunk: string) => void;
};

export type RunResult = { stdout: string; stderr: string };

const MAX_BUFFER = 512 * 1024;

export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;

    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });

    const timer = opts.timeoutMs
      ? setTimeout(() => {
          if (!settled) {
            child.kill("SIGKILL");
            reject(new Error(`${cmd} timed out after ${opts.timeoutMs}ms`));
          }
        }, opts.timeoutMs)
      : null;

    child.stdout?.on("data", (d: Buffer) => {
      stdout = (stdout + d.toString()).slice(-MAX_BUFFER);
    });
    child.stderr?.on("data", (d: Buffer) => {
      const chunk = d.toString();
      stderr = (stderr + chunk).slice(-MAX_BUFFER);
      opts.onStderr?.(chunk);
    });
    child.on("error", (err) => {
      settled = true;
      if (timer) clearTimeout(timer);
      reject(new Error(`failed to start ${cmd}: ${err.message}`));
    });
    child.on("close", (code) => {
      settled = true;
      if (timer) clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} exited with ${code}\n${stderr.slice(-4000)}`));
    });
  });
}

export async function commandAvailable(cmd: string): Promise<boolean> {
  try {
    await run(cmd, ["-version"], { timeoutMs: 8000 });
    return true;
  } catch {
    try {
      await run(cmd, ["--version"], { timeoutMs: 8000 });
      return true;
    } catch {
      return false;
    }
  }
}
