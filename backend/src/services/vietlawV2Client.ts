import { config } from '../config/env.js';

export interface VietLawV2SolveParams {
  query: string;
  intentCode?: string | null;
  forcedCategory?: string | null;
  modelType?: string;
  signal?: AbortSignal;
}

export interface VietLawV2SolveResult {
  answer: string;
  mode: string;
  latencyMs: number;
  provenance?: Record<string, any>;
  symbolicAnchor?: Record<string, any> | null;
}

const ARCHETYPE_MAP: Record<string, string> = {
  CIVIL_INHERIT: 'CIVIL_INHERIT',
  CRIMINAL_AGE: 'CRIMINAL_AGE',
  TRUE_FALSE: 'TRUE_FALSE',
  TRUE_FALSE_EXPLAIN: 'TRUE_FALSE',
  QPPL_STRUCT: 'QPPL_STRUCT',
  VPPL_4_ELEMENTS: 'VPPL_4_ELEMENTS',
  COMPARISON: 'COMPARISON',
  DEFINITION: 'DEFINITION'
};

export class VietLawV2Client {
  private static lastHealthOk = false;
  private static lastHealthAt = 0;

  public static isConfigured(): boolean {
    return Boolean(config.vietlawV2Url);
  }

  private static getBaseUrl(): string {
    return config.vietlawV2Url.replace(/\/+$/, '');
  }

  public static async isHealthy(): Promise<boolean> {
    if (!this.isConfigured()) return false;
    const now = Date.now();
    if (now - this.lastHealthAt < 20000) {
      return this.lastHealthOk;
    }
    try {
      const res = await fetch(`${this.getBaseUrl()}/health`, {
        signal: AbortSignal.timeout(5000)
      });
      const ok = res.ok;
      this.lastHealthOk = ok;
      this.lastHealthAt = now;
      return ok;
    } catch {
      this.lastHealthOk = false;
      this.lastHealthAt = now;
      return false;
    }
  }

  /**
   * Gọi AI Engine VietLawAssist Cloud V2 (FastAPI + BGE-M3 + BGE-Reranker + Symbolic Engine + vLLM Qwen 7B/14B GPU L4).
   * Trả về null nếu endpoint không khả dụng / timeout / lỗi để hệ thống tự động fallback sang RAG + Gemini.
   */
  public static async solve(params: VietLawV2SolveParams): Promise<VietLawV2SolveResult | null> {
    if (!this.isConfigured()) return null;

    const startTime = Date.now();
    const baseUrl = this.getBaseUrl();
    const archetypeMode =
      (params.forcedCategory && ARCHETYPE_MAP[params.forcedCategory]) ||
      (params.intentCode && ARCHETYPE_MAP[params.intentCode]) ||
      'AUTO';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (config.vietlawV2Token) {
      headers.Authorization = `Bearer ${config.vietlawV2Token}`;
    }

    const timeoutMs = config.vietlawV2TimeoutMs;
    const abortSignal = params.signal
      ? AbortSignal.any([params.signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);

    try {
      const res = await fetch(`${baseUrl}/api/v1/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: params.query.trim(),
          model_type: params.modelType || config.vietlawV2ModelType,
          archetype_mode: archetypeMode,
          stream: false
        }),
        signal: abortSignal
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn(
          `⚠️ [VietLaw-V2 Microservice] HTTP ${res.status} từ ${baseUrl}/api/v1/chat: ${errText.slice(0, 200)}. Chuyển fallback sang RAG + Gemini.`
        );
        return null;
      }

      const data: any = await res.json();
      const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
      if (answer.length < 15) {
        console.warn('⚠️ [VietLaw-V2 Microservice] Phản hồi rỗng/quá ngắn. Chuyển fallback sang RAG + Gemini.');
        return null;
      }

      const latencyMs = Date.now() - startTime;
      console.log(
        `✅ [VietLaw-V2 Microservice] Trả lời thành công trong ${latencyMs}ms (mode=${data?.mode || archetypeMode}, model=${params.modelType || config.vietlawV2ModelType}).`
      );
      return {
        answer,
        mode: data?.mode || archetypeMode,
        latencyMs,
        provenance: data?.provenance,
        symbolicAnchor: data?.symbolic_anchor || null
      };
    } catch (err: any) {
      console.warn(
        `⚠️ [VietLaw-V2 Microservice] Lỗi kết nối/timeout (${err?.message || 'unknown'}). Chuyển fallback sang RAG + Gemini.`
      );
      return null;
    }
  }
}
