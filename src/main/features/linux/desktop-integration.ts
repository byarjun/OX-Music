import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ICON_SIZES = [16, 24, 32, 48, 64, 72, 96, 128, 256, 512] as const;
const DESKTOP_ENTRY_FILENAME = 'ox-music.desktop';
const ICON_NAME = 'ox-music';
const SYSTEM_DESKTOP_ENTRY = `/usr/share/applications/${DESKTOP_ENTRY_FILENAME}`;

export interface LinuxDesktopIntegrationOptions {
    appImagePath?: string;
    iconsDir: string;
    isPackaged?: boolean;
    platform?: NodeJS.Platform;
    runCacheRefresh?: (applicationsDir: string, hicolorDir: string) => void;
    systemDesktopEntryPath?: string;
    xdgDataHome?: string;
}

export interface LinuxDesktopIntegrationResult {
    iconsUpdated: number;
    skippedReason?: 'not-appimage' | 'not-linux' | 'not-packaged' | 'system-installed';
    wroteDesktopEntry: boolean;
}

export function buildOxDesktopEntry(appImagePath: string): string {
    return [
        '[Desktop Entry]',
        'Name=OX Music',
        'Comment=Desktop music player with synced lyrics and instant search.',
        `Exec=${escapeDesktopExecPath(appImagePath)} %U`,
        `Icon=${ICON_NAME}`,
        'Terminal=false',
        'Type=Application',
        'Categories=AudioVideo;Audio;Player;',
        'StartupWMClass=ox-music',
        'X-OX-Music-AppImage=true',
        '',
    ].join('\n');
}

/**
 * Registers the desktop entry and hicolor icons for packaged Linux AppImage builds
 * so Ubuntu/GNOME shows the OX Music icon in the dock and application launcher.
 * Never overrides a system `.deb` installation at `/usr/share/applications/ox-music.desktop`.
 */
export function ensureLinuxAppImageDesktopEntry(
    options: LinuxDesktopIntegrationOptions,
): LinuxDesktopIntegrationResult {
    const platform = options.platform ?? process.platform;
    if (platform !== 'linux') {
        return { iconsUpdated: 0, skippedReason: 'not-linux', wroteDesktopEntry: false };
    }
    if (!options.isPackaged) {
        return { iconsUpdated: 0, skippedReason: 'not-packaged', wroteDesktopEntry: false };
    }

    const rawAppImage = (options.appImagePath ?? process.env.APPIMAGE ?? '').trim();
    if (!rawAppImage || !path.isAbsolute(rawAppImage) || !fs.existsSync(rawAppImage)) {
        return { iconsUpdated: 0, skippedReason: 'not-appimage', wroteDesktopEntry: false };
    }

    const systemDesktopPath = options.systemDesktopEntryPath ?? SYSTEM_DESKTOP_ENTRY;
    if (fs.existsSync(systemDesktopPath)) {
        return { iconsUpdated: 0, skippedReason: 'system-installed', wroteDesktopEntry: false };
    }

    const dataHome =
        options.xdgDataHome ??
        (process.env.XDG_DATA_HOME && path.isAbsolute(process.env.XDG_DATA_HOME)
            ? process.env.XDG_DATA_HOME
            : path.join(os.homedir(), '.local', 'share'));

    const applicationsDir = path.join(dataHome, 'applications');
    const hicolorDir = path.join(dataHome, 'icons', 'hicolor');
    let iconsUpdated = 0;

    try {
        for (const size of ICON_SIZES) {
            const src = path.join(options.iconsDir, `${size}x${size}.png`);
            const dest = path.join(hicolorDir, `${size}x${size}`, 'apps', `${ICON_NAME}.png`);
            if (syncIconFile(src, dest)) {
                iconsUpdated += 1;
            }
        }
        if (iconsUpdated === 0) {
            const fallbackSrc = path.join(options.iconsDir, 'icon.png');
            const fallbackDest = path.join(hicolorDir, '512x512', 'apps', `${ICON_NAME}.png`);
            if (syncIconFile(fallbackSrc, fallbackDest)) {
                iconsUpdated += 1;
            }
        }

        const desktopPath = path.join(applicationsDir, DESKTOP_ENTRY_FILENAME);
        const nextContent = buildOxDesktopEntry(rawAppImage);
        let wroteDesktopEntry = false;

        if (!isSymlink(desktopPath)) {
            const existingContent = fs.existsSync(desktopPath)
                ? fs.readFileSync(desktopPath, 'utf8')
                : null;
            const shouldWrite =
                existingContent === null ||
                (existingContent !== nextContent &&
                    (existingContent.includes('X-OX-Music-AppImage=true') ||
                        existingContent.includes('StartupWMClass=ox-music')));
            if (shouldWrite) {
                fs.mkdirSync(applicationsDir, { recursive: true });
                fs.writeFileSync(desktopPath, nextContent, { encoding: 'utf8', mode: 0o644 });
                wroteDesktopEntry = true;
            }
        }

        if (iconsUpdated > 0 || wroteDesktopEntry) {
            (options.runCacheRefresh ?? defaultRunCacheRefresh)(applicationsDir, hicolorDir);
        }

        return { iconsUpdated, wroteDesktopEntry };
    } catch {
        return { iconsUpdated, wroteDesktopEntry: false };
    }
}

/**
 * Escapes an executable path for a Desktop Entry `Exec=` value using double quotes.
 * Field codes (`%`) are doubled and embedded newlines are stripped to prevent key injection.
 */
export function escapeDesktopExecPath(rawPath: string): string {
    const cleaned = rawPath.replace(/[\r\n]+/g, '');
    const escaped = cleaned
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/`/g, '\\`')
        .replace(/\$/g, '\\$')
        .replace(/%/g, '%%');
    return `"${escaped}"`;
}

function defaultRunCacheRefresh(applicationsDir: string, hicolorDir: string): void {
    const commands: Array<[string, string[]]> = [
        ['update-desktop-database', [applicationsDir]],
        ['gtk-update-icon-cache', ['-f', '-t', hicolorDir]],
    ];
    for (const [cmd, args] of commands) {
        try {
            const child = spawn(cmd, args, {
                detached: false,
                stdio: 'ignore',
            });
            child.on('error', () => {
                // Command unavailable on this distro
            });
            child.unref?.();
        } catch {
            // Best-effort only; never block app startup
        }
    }
}

function isSymlink(targetPath: string): boolean {
    try {
        return fs.lstatSync(targetPath).isSymbolicLink();
    } catch {
        return false;
    }
}

function syncIconFile(sourcePath: string, destPath: string): boolean {
    if (!fs.existsSync(sourcePath) || isSymlink(destPath)) {
        return false;
    }
    const sourceBuf = fs.readFileSync(sourcePath);
    if (fs.existsSync(destPath)) {
        const existingBuf = fs.readFileSync(destPath);
        if (existingBuf.equals(sourceBuf)) {
            return false;
        }
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, sourceBuf, { mode: 0o644 });
    return true;
}
