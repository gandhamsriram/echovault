import { Router } from 'express';
import { getHealth, getServicesHealth } from '../controllers/healthController.js';

export const healthRouter = Router();

healthRouter.get('/', getHealth);
healthRouter.get('/services', getServicesHealth);
