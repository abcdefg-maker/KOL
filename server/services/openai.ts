import OpenAI from 'openai';
import { configManager } from './configManager';

export interface HairModelInfo {
  id: string;
  file: string;
  name: string;
  nameZh: string;
  tags: string[];
}

export interface CustomizeResult {
  hair?: {
    modelId: string;
    modelUrl: string;
    reason: string;
  };
  clothing?: {
    top: string;
    bottom: string;
  };
  texturePrompts?: {
    top: string | null;
    bottom: string | null;
  };
  interpretation: string;
}

function getClient(): OpenAI {
  const apiKey = configManager.getApiKey('openai_api_key');
  if (!apiKey) {
    throw new Error('OpenAI API key not configured. Set it via POST /api/config');
  }
  return new OpenAI({ apiKey });
}

export async function analyzeCustomization(
  description: string,
  availableHairs: HairModelInfo[]
): Promise<CustomizeResult> {
  const client = getClient();

  const hairListText = availableHairs
    .map(h => `- id: "${h.id}", name: "${h.name}" (${h.nameZh}), tags: [${h.tags.join(', ')}]`)
    .join('\n');

  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `You are a 3D avatar customization assistant for a stylized stickman character. Analyze user's description and return JSON with hair model selection and clothing colors.

Available hair models:
${hairListText}

Common color reference (use these exact hex values when user mentions these colors):
- 黑色/black: #1a1a1a
- 白色/white: #F5F5F5
- 红色/red: #DC2626
- 蓝色/blue: #2563EB
- 深蓝/navy/藏青: #1E3A5F
- 绿色/green: #16A34A
- 黄色/yellow: #EAB308
- 粉色/pink: #EC4899
- 紫色/purple: #7C3AED
- 橙色/orange: #EA580C
- 灰色/gray: #6B7280
- 棕色/brown: #92400E
- 米色/beige/卡其: #D4B896
- 牛仔蓝/denim: #4A6FA5
- 军绿/army green: #4B5320
- 酒红/burgundy/枣红: #722F37
- 卡其色/khaki: #C3B091

Return a JSON object with this exact structure:
{
  "hair": {
    "modelId": "the best matching hair id from the list above, or null if user didn't mention hair",
    "reason": "brief reason for the match in Chinese"
  },
  "clothing": {
    "top": "hex color string like #DC2626, or null if not mentioned",
    "bottom": "hex color string like #1a1a1a, or null if not mentioned"
  },
  "texturePrompts": {
    "top": "detailed English description of the upper garment's fabric texture/pattern/style for AI image generation, e.g. 'red and black plaid flannel shirt fabric with visible weave pattern', or null if not mentioned",
    "bottom": "detailed English description of the lower garment's fabric texture/pattern/style, e.g. 'dark blue washed denim jeans fabric with subtle fading', or null if not mentioned"
  },
  "interpretation": "brief summary of what you understood from the description, in Chinese"
}

Rules:
- Match hair based on style description (length, type, accessories)
- For clothing colors, use the exact hex values from the color reference above when possible
- The color should visually match what the user described — e.g. "黑色衣服" must be dark (#1a1a1a), not gray
- "衣服" or "衣裳" without specifying top/bottom means BOTH top and bottom
- "上衣/外套/T恤/卫衣/衬衫" = top only; "裤子/裙子/短裤" = bottom only
- If user mentions a color for hair but not a specific style, still pick the closest matching model
- If user only mentions hair OR clothing, set the other to null values
- texturePrompts must be in English and describe an ABSTRACT artistic pattern, NOT a real product or photograph
- Focus on: color palette, abstract pattern style (geometric, organic, gradient), artistic mood
- NEVER mention real brand names, product names, or describe a real-world garment photo
- Use artistic/abstract language to avoid copyright issues with AI image generation
- Example: "蓝色卫衣" → texturePrompts.top: "soft blue abstract brushstroke pattern with cozy cotton-like grain texture"
- Example: "牛仔裤" → texturePrompts.bottom: "indigo blue abstract crosshatch pattern with faded wash gradient effect"
- Example: "红色格子衬衫" → texturePrompts.top: "red and black geometric grid pattern with warm woven texture feel"
- Always respond in valid JSON`
      },
      {
        role: 'user',
        content: description
      }
    ]
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Empty response from OpenAI');
  }

  const parsed = JSON.parse(content);

  const result: CustomizeResult = {
    interpretation: parsed.interpretation || description,
  };

  if (parsed.hair?.modelId) {
    const matched = availableHairs.find(h => h.id === parsed.hair.modelId);
    if (matched) {
      result.hair = {
        modelId: matched.id,
        modelUrl: `/models/hairs/${matched.file}`,
        reason: parsed.hair.reason || '',
      };
    }
  }

  if (parsed.clothing?.top || parsed.clothing?.bottom) {
    result.clothing = {
      top: parsed.clothing.top || null,
      bottom: parsed.clothing.bottom || null,
    };
  }

  if (parsed.texturePrompts?.top || parsed.texturePrompts?.bottom) {
    result.texturePrompts = {
      top: parsed.texturePrompts.top || null,
      bottom: parsed.texturePrompts.bottom || null,
    };
  }

  return result;
}
