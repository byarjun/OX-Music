export const MIN_LYRICS_OFFSET_MS = -300_000;
export const MAX_LYRICS_OFFSET_MS = 300_000;

export function normalizeLyricsOffsetMs(value: unknown): null | number {
    let numeric: unknown = value;
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) {
            return null;
        }
        numeric = Number(trimmed);
    }

    if (typeof numeric !== 'number' || !Number.isFinite(numeric)) {
        return null;
    }

    const rounded = Math.round(numeric);
    if (rounded < MIN_LYRICS_OFFSET_MS || rounded > MAX_LYRICS_OFFSET_MS) {
        return Math.max(MIN_LYRICS_OFFSET_MS, Math.min(MAX_LYRICS_OFFSET_MS, rounded));
    }

    return rounded === 0 ? 0 : rounded;
}

export function toSafeLyricsOffsetMs(value: unknown, fallback = 0): number {
    return normalizeLyricsOffsetMs(value) ?? normalizeLyricsOffsetMs(fallback) ?? 0;
}
