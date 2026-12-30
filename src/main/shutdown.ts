export interface ShutdownTask {
    name: string;
    run: () => Promise<unknown> | unknown;
    timeoutMs: number;
}

export function createShutdownCoordinator(tasks: ShutdownTask[]) {
    let runningPromise: null | Promise<void> = null;
    let completed = false;

    const run = (): Promise<void> => {
        if (completed) {
            return Promise.resolve();
        }
        if (runningPromise) {
            return runningPromise;
        }
        runningPromise = Promise.allSettled(
            tasks.map(async (task) => {
                await runWithTimeout(task.run, task.timeoutMs);
            }),
        ).then(() => {
            completed = true;
            runningPromise = null;
        });
        return runningPromise;
    };

    return {
        isShutdownComplete: () => completed,
        isShuttingDown: () => runningPromise !== null,
        run,
    };
}

export async function runWithTimeout(
    task: () => Promise<unknown> | unknown,
    timeoutMs: number,
): Promise<boolean> {
    let timer: null | ReturnType<typeof setTimeout> = null;
    try {
        let timedOut = false;
        await Promise.race([
            Promise.resolve().then(task),
            new Promise<void>((resolve) => {
                timer = setTimeout(() => {
                    timedOut = true;
                    resolve();
                }, timeoutMs);
                timer.unref?.();
            }),
        ]);
        return !timedOut;
    } finally {
        if (timer) {
            clearTimeout(timer);
        }
    }
}
