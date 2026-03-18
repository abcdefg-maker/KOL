import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { analyzeCustomization, type HairModelInfo } from '../services/openai';
import { generateClothingTextures } from '../services/gemini';

const router = Router();

const CATALOG_PATH = path.join(__dirname, '..', '..', 'client', 'public', 'models', 'hairs', 'catalog.json');

function loadHairCatalog(): HairModelInfo[] {
  try {
    const raw = fs.readFileSync(CATALOG_PATH, 'utf-8');
    const data = JSON.parse(raw);
    return data.hairs || [];
  } catch {
    console.error('Failed to load hair catalog');
    return [];
  }
}

/** GET /api/avatar/hair-catalog — 返回可用发型列表 */
router.get('/hair-catalog', (_req, res) => {
  const hairs = loadHairCatalog();
  res.json(hairs);
});

/** POST /api/avatar/customize — AI 角色定制 */
router.post('/customize', async (req, res) => {
  const { description } = req.body;

  if (!description || typeof description !== 'string') {
    res.status(400).json({ error: '请输入角色描述' });
    return;
  }

  try {
    const hairs = loadHairCatalog();
    const result = await analyzeCustomization(description, hairs);
    res.json(result);
  } catch (err: any) {
    console.error('Customize error:', err.message);
    if (err.message.includes('API key')) {
      res.status(500).json({ error: 'OpenAI API key 未配置' });
    } else {
      res.status(500).json({ error: '定制请求失败: ' + err.message });
    }
  }
});

/** POST /api/avatar/generate-texture — 生成衣服纹理贴图 */
router.post('/generate-texture', async (req, res) => {
  const { topPrompt, bottomPrompt } = req.body;

  if (!topPrompt && !bottomPrompt) {
    res.status(400).json({ error: '请提供至少一个纹理描述' });
    return;
  }

  try {
    const result = await generateClothingTextures(topPrompt || null, bottomPrompt || null);
    res.json(result);
  } catch (err: any) {
    console.error('Texture generation error:', err.message);
    if (err.message.includes('API key')) {
      res.status(500).json({ error: 'Google Gemini API key 未配置' });
    } else {
      res.status(500).json({ error: '纹理生成失败: ' + err.message });
    }
  }
});

export default router;
