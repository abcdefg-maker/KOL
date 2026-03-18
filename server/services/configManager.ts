import path from 'path';
import fs from 'fs';

interface Config {
  apiKeys: Record<string, string>;
}

const CONFIG_PATH = path.join(__dirname, '..', 'config.json');

export class ConfigManager {
  private config: Config;

  constructor() {
    this.config = this.loadFromFile();
  }

  private loadFromFile(): Config {
    try {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return { apiKeys: {} };
    }
  }

  private saveToFile(): void {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(this.config, null, 2), 'utf-8');
  }

  getApiKey(provider: string): string | undefined {
    // 每次读取最新配置，避免手动修改 config.json 后需要重启
    this.config = this.loadFromFile();
    const val = this.config.apiKeys[provider];
    return val && val.length > 0 ? val : undefined;
  }

  setApiKey(provider: string, key: string): void {
    this.config.apiKeys[provider] = key;
    this.saveToFile();
  }

  /** 返回已配置的 provider 列表（不暴露密钥） */
  getStatus(): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(this.config.apiKeys)) {
      result[key] = !!val && val.length > 0;
    }
    return result;
  }
}

export const configManager = new ConfigManager();
