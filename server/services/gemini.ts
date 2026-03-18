import { GoogleGenAI } from '@google/genai';
import { configManager } from './configManager';

export interface TextureGenerationResult {
  top?: string;    // base64 data URL (data:image/png;base64,...)
  bottom?: string;
  errors?: string[];
}

const TEXTURE_PREFIX = `You are a texture artist. Paint an entirely original abstract pattern on a square canvas.
Rules:
- This is a purely fictional, hand-painted digital artwork — NOT a photograph of any real product
- Top-down flat view, no 3D perspective, no shadows, no physical objects
- No brand logos, no text, no recognizable trademarks
- Do NOT replicate any existing copyrighted image or product photo
- The result should look like a stylized game texture asset
- Square format, vibrant colors, clean edges

Theme: `;

function getClient(): GoogleGenAI {
  const apiKey = configManager.getApiKey('google_gemini_api_key');
  if (!apiKey) {
    throw new Error('Google Gemini API key not configured');
  }
  return new GoogleGenAI({ apiKey });
}

/**
 * Generate a single clothing texture image via Gemini API.
 * Returns a base64 data URL string. Retries up to maxRetries on failure.
 */
async function generateClothingTexture(prompt: string, maxRetries = 2): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt > 0) {
        console.log(`[Gemini] Retry attempt ${attempt}...`);
        // Wait before retry to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

      const ai = getClient();
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: TEXTURE_PREFIX + prompt,
        config: {
          responseModalities: ['IMAGE'],
          // @ts-ignore - imageConfig exists but types may lag behind
          imageConfig: {
            aspectRatio: '1:1',
          },
        },
      });

      // Log full response structure for debugging
      const candidate = response.candidates?.[0];
      console.log('[Gemini] Response finishReason:', candidate?.finishReason);
      if (!candidate?.content?.parts) {
        console.log('[Gemini] Full response:', JSON.stringify({
          candidates: response.candidates?.map(c => ({
            finishReason: c.finishReason,
            safetyRatings: c.safetyRatings,
            hasParts: !!c.content?.parts,
          })),
          promptFeedback: (response as any).promptFeedback,
        }));
        throw new Error(`No response parts from Gemini (finishReason: ${candidate?.finishReason || 'no candidate'})`);
      }
      const parts = candidate.content.parts;

      for (const part of parts) {
        if (part.inlineData) {
          const mime = part.inlineData.mimeType || 'image/png';
          return `data:${mime};base64,${part.inlineData.data}`;
        }
      }

      throw new Error('No image data in Gemini response');
    } catch (err: any) {
      lastError = err;
      console.warn(`[Gemini] Attempt ${attempt} failed:`, err.message);
    }
  }

  throw lastError || new Error('Texture generation failed after retries');
}

/**
 * Generate clothing textures for top and/or bottom.
 * Runs sequentially to avoid Gemini API rate limiting on free tier.
 */
export async function generateClothingTextures(
  topPrompt: string | null,
  bottomPrompt: string | null
): Promise<TextureGenerationResult> {
  const result: TextureGenerationResult = {};
  const errors: string[] = [];

  if (topPrompt) {
    try {
      console.log('[Gemini] Generating top texture...');
      result.top = await generateClothingTexture(topPrompt);
      console.log('[Gemini] Top texture generated successfully');
    } catch (err: any) {
      console.error('[Gemini] Top texture failed:', err.message);
      errors.push(err.message);
    }
  }

  if (bottomPrompt) {
    try {
      console.log('[Gemini] Generating bottom texture...');
      result.bottom = await generateClothingTexture(bottomPrompt);
      console.log('[Gemini] Bottom texture generated successfully');
    } catch (err: any) {
      console.error('[Gemini] Bottom texture failed:', err.message);
      errors.push(err.message);
    }
  }

  if (errors.length > 0) {
    result.errors = errors;
  }

  return result;
}
