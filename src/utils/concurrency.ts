export async function runWithConcurrency<T>(
  tasks: ReadonlyArray<() => Promise<T>>,
  limit: number,
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  const workerCount = Math.min(Math.max(limit, 1), tasks.length);
  const workers = Array.from({ length: workerCount }, worker);
  await Promise.all(workers);
  return results;
}
