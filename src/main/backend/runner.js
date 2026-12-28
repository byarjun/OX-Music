// eslint-disable-next-line @typescript-eslint/no-require-imports
const { startBackendServer } = require('../../../out/backend/server.js');

startBackendServer(5000)
    .then(() => {
        console.log('[OxBackend Runner] Ready and listening on port 5000');
    })
    .catch((err) => {
        console.error('[OxBackend Runner] Error starting server:', err);
    });
