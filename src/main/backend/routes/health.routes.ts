import { Request, Response, Router } from 'express';

import type { HealthResponse } from '../types/music.types';

export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
    const response: HealthResponse = {
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
    };
    res.status(200).json(response);
});
