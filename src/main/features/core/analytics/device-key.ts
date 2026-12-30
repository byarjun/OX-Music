import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const DEVICE_KEY_DOMAIN = 'ox-music-install-device-v1';
const MIN_RAW_ID_LENGTH = 8;
const FAILED_RETRY_COOLDOWN_MS = 60_000;

let cachedDeviceKey: null | string = null;
let lastFailureAt = 0;

/**
 * Hashes a raw OS machine identifier locally with SHA-256 and a product domain prefix.
 * Raw machine identifiers are never transmitted or persisted by OX Music.
 */
export function hashRawDeviceId(raw: null | string | undefined): null | string {
    if (typeof raw !== 'string') {
        return null;
    }
    const normalized = raw.trim().toLowerCase();
    if (normalized.length < MIN_RAW_ID_LENGTH) {
        return null;
    }
    if (/^[0-]+$/.test(normalized)) {
        return null;
    }
    return createHash('sha256').update(`${DEVICE_KEY_DOMAIN}:${normalized}`).digest('hex');
}

export function parseMacPlatformUuid(output: string): null | string {
    const match = /"IOPlatformUUID"\s*=\s*"([^"]+)"/i.exec(output);
    return match?.[1]?.trim() || null;
}

export function parseWindowsMachineGuid(output: string): null | string {
    const match = /MachineGuid\s+REG_SZ\s+([0-9a-f-]+)/i.exec(output);
    return match?.[1]?.trim() || null;
}

export function resolveAnalyticsDeviceKey(): null | string {
    if (cachedDeviceKey !== null) {
        return cachedDeviceKey;
    }
    if (lastFailureAt > 0 && Date.now() - lastFailureAt < FAILED_RETRY_COOLDOWN_MS) {
        return null;
    }
    let raw: null | string = null;
    try {
        if (process.platform === 'linux') {
            raw = readLinuxMachineId();
        } else if (process.platform === 'win32') {
            const out = execFileSync(
                'reg',
                [
                    'query',
                    'HKLM\\SOFTWARE\\Microsoft\\Cryptography',
                    '/v',
                    'MachineGuid',
                    '/reg:64',
                ],
                {
                    encoding: 'utf8',
                    stdio: ['ignore', 'pipe', 'ignore'],
                    timeout: 2000,
                    windowsHide: true,
                },
            );
            raw = parseWindowsMachineGuid(out);
        } else if (process.platform === 'darwin') {
            const out = execFileSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
                timeout: 2000,
                windowsHide: true,
            });
            raw = parseMacPlatformUuid(out);
        }
    } catch {
        raw = null;
    }
    const hashed = hashRawDeviceId(raw);
    if (hashed) {
        cachedDeviceKey = hashed;
        lastFailureAt = 0;
    } else {
        lastFailureAt = Date.now();
    }
    return hashed;
}

function readLinuxMachineId(): null | string {
    for (const filePath of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
        try {
            const text = fs.readFileSync(filePath, 'utf8').trim();
            if (text) {
                return text;
            }
        } catch {
            // Try next fallback location
        }
    }
    return null;
}
