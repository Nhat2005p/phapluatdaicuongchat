import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load .env from root or cwd
const envCandidates = [
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '../../../.env')
];

function loadEnvFiles(overrideNonEmpty = false): void {
  for (const envPath of envCandidates) {
    if (!fs.existsSync(envPath)) continue;
    if (!overrideNonEmpty) {
      dotenv.config({ path: envPath, override: false });
    } else {
      try {
        const parsed = dotenv.parse(fs.readFileSync(envPath));
        for (const [k, v] of Object.entries(parsed)) {
          if (v && v.trim() !== '') {
            process.env[k] = v.trim();
          }
        }
      } catch {
        // ignore read error
      }
    }
  }
}

loadEnvFiles(false);

function cleanEnvVal(val?: string): string {
  const trimmed = (val || '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('your_') ||
    trimmed === 'CHANGE_ME' ||
    trimmed === 'xxx'
  ) {
    return '';
  }
  return trimmed;
}

export function reloadEnvConfig(): void {
  loadEnvFiles(true);
}

export const config = {
  port: parseInt(process.env.PORT || '8000', 10),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vietlaw_assist',
  jwtSecret: process.env.JWT_SECRET || 'vietlaw_secret_key_pbl6_2026_dut',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Google Gemini API (dùng kèm RAG để sinh câu trả lời hoàn chỉnh / fallback dự phòng)
  geminiApiKey: cleanEnvVal(process.env.GEMINI_API_KEY),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  // VietLawAssist Cloud V2 AI Engine (Microservice: BGE-M3 + BGE-Reranker + Symbolic Engine + vLLM Qwen 7B/14B GPU L4)
  vietlawV2Url: cleanEnvVal(process.env.VIETLAW_V2_URL),
  vietlawV2Token: cleanEnvVal(process.env.VIETLAW_V2_TOKEN),
  vietlawV2ModelType: process.env.VIETLAW_V2_MODEL_TYPE || 'cloud-v2',
  vietlawV2TimeoutMs: parseInt(process.env.VIETLAW_V2_TIMEOUT_MS || '45000', 10),
  // LLM_FIRST=1: ưu tiên gọi RAG + Gemini API thay vì để Bộ giải Động rule-based trả lời sớm
  llmFirst: process.env.LLM_FIRST === '1',
  llmTimeoutMs: parseInt(process.env.LLM_TIMEOUT_MS || '90000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  get smtp() {
    return {
      user: process.env.SMTP_USER || 'nhatpham.241105@gmail.com',
      pass: process.env.SMTP_PASS || '',
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587', 10)
    };
  },
  get oauth() {
    return {
      frontendUrl: cleanEnvVal(process.env.FRONTEND_URL) || 'http://localhost:3000',
      googleClientId: cleanEnvVal(process.env.GOOGLE_CLIENT_ID),
      googleClientSecret: cleanEnvVal(process.env.GOOGLE_CLIENT_SECRET),
      googleRedirectUri: cleanEnvVal(process.env.GOOGLE_REDIRECT_URI),
      facebookAppId: cleanEnvVal(process.env.FACEBOOK_APP_ID),
      facebookAppSecret: cleanEnvVal(process.env.FACEBOOK_APP_SECRET),
      facebookRedirectUri: cleanEnvVal(process.env.FACEBOOK_REDIRECT_URI)
    };
  }
};

