import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import os from 'os';
import AdmZip from 'adm-zip';
import obj2gltf from 'obj2gltf';
import { configManager } from './configManager';

const HUNYUAN_HOST = 'ai3d.tencentcloudapi.com';
const HUNYUAN_SERVICE = 'ai3d';
const HUNYUAN_VERSION = '2025-05-13';
const OUTPUT_DIR = path.join(__dirname, '..', '..', 'client', 'public', 'models', 'accessories');

// ===== TC3-HMAC-SHA256 签名 =====

function sha256(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function getTencentCredentials(): { secretId: string; secretKey: string } {
  const secretId = configManager.getApiKey('tencent_secret_id');
  const secretKey = configManager.getApiKey('tencent_secret_key');
  if (!secretId || !secretKey) {
    throw new Error('腾讯云 SecretId/SecretKey 未配置，请在 config.json 中填入');
  }
  return { secretId, secretKey };
}

function signTencentRequest(action: string, payload: string): Record<string, string> {
  const { secretId, secretKey } = getTencentCredentials();

  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);

  const canonicalHeaders = `content-type:application/json\nhost:${HUNYUAN_HOST}\nx-tc-action:${action.toLowerCase()}\n`;
  const signedHeaders = 'content-type;host;x-tc-action';
  const hashedPayload = sha256(payload);
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedPayload}`;

  const credentialScope = `${date}/${HUNYUAN_SERVICE}/tc3_request`;
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${sha256(canonicalRequest)}`;

  const secretDate = hmacSha256(`TC3${secretKey}`, date);
  const secretService = hmacSha256(secretDate, HUNYUAN_SERVICE);
  const secretSigning = hmacSha256(secretService, 'tc3_request');
  const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex');

  return {
    'Content-Type': 'application/json',
    Host: HUNYUAN_HOST,
    'X-TC-Action': action,
    'X-TC-Version': HUNYUAN_VERSION,
    'X-TC-Timestamp': String(timestamp),
    'X-TC-Region': 'ap-guangzhou',
    Authorization: `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

// ===== 文生3D =====

/**
 * 提交混元3D 文生3D 任务
 */
export async function submitText3D(prompt: string, category: string): Promise<string> {
  const payload = JSON.stringify({ Prompt: prompt });
  const headers = signTencentRequest('SubmitHunyuanTo3DJob', payload);

  const res = await fetch(`https://${HUNYUAN_HOST}`, {
    method: 'POST',
    headers,
    body: payload,
  });

  const json = (await res.json()) as Record<string, any>;
  if (json.Response?.Error) {
    throw new Error(`混元3D 提交失败: ${json.Response.Error.Code} - ${json.Response.Error.Message}`);
  }

  const jobId = json.Response?.JobId;
  if (!jobId) throw new Error('混元3D 返回无 JobId');
  return jobId;
}

/**
 * 查询混元3D 任务状态，完成时下载 GLB 并保存
 */
export async function checkTask(
  jobId: string, category: string
): Promise<{ status: string; modelUrl?: string }> {
  const payload = JSON.stringify({ JobId: jobId });
  const headers = signTencentRequest('QueryHunyuanTo3DJob', payload);

  const res = await fetch(`https://${HUNYUAN_HOST}`, {
    method: 'POST',
    headers,
    body: payload,
  });

  const json = (await res.json()) as Record<string, any>;
  if (json.Response?.Error) {
    throw new Error(`混元3D 查询失败: ${json.Response.Error.Code} - ${json.Response.Error.Message}`);
  }

  const status = json.Response?.Status as string | undefined;

  if (status === 'DONE') {
    console.log('混元3D DONE response:', JSON.stringify(json.Response, null, 2));

    const files3d = json.Response?.ResultFile3Ds as { Url: string; Type: string }[] | undefined;
    const resultUrls = json.Response?.ResultUrls as string[] | undefined;

    let downloadUrl: string | undefined;
    if (files3d && files3d.length > 0) {
      const glbFile = files3d.find((f) => f.Type?.toUpperCase() === 'GLB');
      downloadUrl = glbFile?.Url || files3d[0]?.Url;
    } else if (resultUrls && resultUrls.length > 0) {
      downloadUrl = resultUrls.find((u) => u.toLowerCase().includes('.glb')) || resultUrls[0];
    }

    if (!downloadUrl) {
      console.error('混元3D 无下载链接, Response:', JSON.stringify(json.Response));
      return { status: 'failed' };
    }

    const modelId = `hunyuan_${jobId.slice(-8)}`;
    const categoryDir = path.join(OUTPUT_DIR, category);
    fs.mkdirSync(categoryDir, { recursive: true });
    const fileName = `${modelId}.glb`;
    const filePath = path.join(categoryDir, fileName);

    if (!fs.existsSync(filePath)) {
      const glbRes = await fetch(downloadUrl);
      if (!glbRes.ok) throw new Error(`下载混元3D GLB 失败: ${glbRes.status}`);
      const rawBuffer = Buffer.from(await glbRes.arrayBuffer());

      // 检测 ZIP
      if (rawBuffer[0] === 0x50 && rawBuffer[1] === 0x4B) {
        const zip = new AdmZip(rawBuffer);
        const entries = zip.getEntries();
        console.log('ZIP 内容:', entries.map((e) => `${e.entryName} (${e.header.size} bytes)`));

        const glbEntry = entries.find((e) => e.entryName.toLowerCase().endsWith('.glb'));
        if (glbEntry) {
          fs.writeFileSync(filePath, glbEntry.getData());
        } else {
          const objEntry = entries.find((e) => e.entryName.toLowerCase().endsWith('.obj'));
          if (!objEntry) {
            throw new Error(`ZIP 中无 GLB 或 OBJ: ${entries.map((e) => e.entryName).join(', ')}`);
          }

          const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hunyuan3d-'));
          for (const entry of entries) {
            const outPath = path.join(tmpDir, entry.entryName);
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, entry.getData());
          }

          const objPath = path.join(tmpDir, objEntry.entryName);
          const glb = await obj2gltf(objPath, { binary: true });
          fs.writeFileSync(filePath, glb);
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      } else {
        fs.writeFileSync(filePath, rawBuffer);
      }
    }

    return {
      status: 'success',
      modelUrl: `/models/accessories/${category}/${fileName}`,
    };
  }

  if (status === 'FAIL') {
    const errMsg = json.Response?.ErrorMessage || '未知错误';
    throw new Error(`混元3D 生成失败: ${errMsg}`);
  }

  return { status: 'processing' };
}
