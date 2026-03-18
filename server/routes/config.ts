import { Router, Request, Response } from 'express';
import { configManager } from '../services/configManager';

const router = Router();

/** 获取 API Key 配置状态 */
router.get('/status', (_req: Request, res: Response) => {
  res.json(configManager.getStatus());
});

/** 设置 API Key */
router.post('/apikey', (req: Request, res: Response) => {
  const { provider, key } = req.body;
  if (!provider || !key) {
    res.status(400).json({ error: '缺少 provider 或 key' });
    return;
  }

  configManager.setApiKey(provider, key);
  res.json({ success: true });
});

export default router;
