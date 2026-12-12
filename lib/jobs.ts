type Job = { name: string; fn: () => Promise<void> };

const queue: Job[] = [];
let running = false;

export function enqueue(name: string, fn: () => Promise<void>): void {
  queue.push({ name, fn });
  void pump();
}

export function queueLength(): number {
  return queue.length + (running ? 1 : 0);
}

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const job = queue.shift()!;
      const started = Date.now();
      try {
        await job.fn();
        console.log(`[job] ${job.name} done in ${Math.round((Date.now() - started) / 1000)}s`);
      } catch (err) {
        console.error(`[job] ${job.name} failed:`, (err as Error).message);
      }
    }
  } finally {
    running = false;
  }
}
