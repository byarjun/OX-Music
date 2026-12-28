import { describe, expect, it } from 'vitest';

import {
    hashRawDeviceId,
    parseMacPlatformUuid,
    parseWindowsMachineGuid,
} from '../src/main/features/core/analytics/device-key';

describe('analytics device key helpers', () => {
    it('hashes OS identifiers with SHA-256 domain separation and rejects invalid values', () => {
        const raw = 'ABCD1234-5678-90AB-CDEF-1234567890AB';
        const hashed = hashRawDeviceId(raw);
        expect(hashed).toMatch(/^[0-9a-f]{64}$/);
        expect(hashed).toBe(hashRawDeviceId(`  ${raw.toLowerCase()}\n`));
        expect(hashed).not.toContain('abcd1234');
        expect(hashRawDeviceId('')).toBeNull();
        expect(hashRawDeviceId('short')).toBeNull();
        expect(hashRawDeviceId('00000000-0000-0000-0000-000000000000')).toBeNull();
    });

    it('parses Windows MachineGuid and macOS IOPlatformUUID output', () => {
        const regOut = [
            'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography',
            '    MachineGuid    REG_SZ    11223344-5566-7788-99aa-bbccddeeff00',
        ].join('\r\n');
        expect(parseWindowsMachineGuid(regOut)).toBe('11223344-5566-7788-99aa-bbccddeeff00');

        const macOut = '      "IOPlatformUUID" = "AABBCCDD-1122-3344-5566-778899AABBCC"';
        expect(parseMacPlatformUuid(macOut)).toBe('AABBCCDD-1122-3344-5566-778899AABBCC');
    });
});
