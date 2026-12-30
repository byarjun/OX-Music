export function performAppRestart(
    appApi: {
        exit: (exitCode?: number) => void;
        relaunch: (options?: { args?: string[]; execPath?: string }) => void;
    },
    argv: string[],
    appImagePath?: string,
): void {
    if (appImagePath) {
        appApi.relaunch({
            args: argv.slice(1).concat(['--appimage-extract-and-run']),
            execPath: appImagePath,
        });
    } else {
        appApi.relaunch();
    }
    appApi.exit(0);
}
