import * as Sentry from '@sentry/electron/main';

declare const __OX_SENTRY_DSN__: string | undefined;

const isDevelopment = process.env.NODE_ENV === 'development' || process.env.DEBUG_PROD === 'true';
const compiledSentryDsn = typeof __OX_SENTRY_DSN__ !== 'undefined' ? __OX_SENTRY_DSN__ : '';
const sentryDsn = (process.env.OX_SENTRY_DSN || compiledSentryDsn || '').trim();

if (sentryDsn && (!isDevelopment || process.env.ELECTRON_SENTRY === 'true')) {
    Sentry.init({
        dsn: sentryDsn,
        tracesSampleRate: 0,
    });
}
