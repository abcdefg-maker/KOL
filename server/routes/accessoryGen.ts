import { Router, Request, Response } from 'express';
import { submitText3D, checkTask } from '../services/hunyuan3d';

const router = Router();

// 存储任务信息
const tasks = new Map<string, { category: string }>();

/** 提交配件生成任务 */
router.post('/generate', async (req: Request, res: Response) => {
  try {
    const { prompt, category } = req.body;
    if (!prompt || !category) {
      res.status(400).json({ error: '缺少 prompt 或 category' });
      return;
    }

    const enhancedPrompt = `${prompt}, 3D model, game asset, stylized, clean geometry`;
    const taskId = await submitText3D(enhancedPrompt, category);
    tasks.set(taskId, { category });

    res.json({ taskId });
  } catch (err: any) {
    console.error('配件生成提交失败:', err);
    res.status(500).json({ error: err.message });
  }
});

/** 查询任务状态 */
router.get('/task/:taskId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    const taskInfo = tasks.get(taskId);
    const category = taskInfo?.category || 'accessory';

    const result = await checkTask(taskId, category);
    res.json(result);

    if (result.status === 'success' || result.status === 'failed') {
      tasks.delete(taskId);
    }
  } catch (err: any) {
    console.error('任务查询失败:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
