import {
  QueryResponse,
  QueryHistoryItem,
  BenchmarkResult,
  LawArticle,
  TextbookPrinciple,
  User,
  UserRole,
  SystemQuotaConfig,
  TransactionItem,
  CrawlSourceItem,
  CrawlJobItem,
  KnowledgeChunkItem,
  SystemSettingsData,
  PartnerApiKeyItem
} from '../types';

const RAW_API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const IS_VERCEL_HOST =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');
export const API_BASE = RAW_API_BASE
  ? RAW_API_BASE.endsWith('/api/v1')
    ? RAW_API_BASE
    : `${RAW_API_BASE}/api/v1`
  : IS_VERCEL_HOST
    ? 'https://vietlaw-if59.onrender.com/api/v1'
    : '/api/v1';

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('vietlaw_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

async function parseJsonSafe<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return {
      success: false,
      message: res.ok
        ? 'Phản hồi từ máy chủ không đúng định dạng JSON.'
        : `Máy chủ đang khởi động lại hoặc bận (HTTP ${res.status}). Vui lòng thử lại sau giây lát.`
    } as unknown as T;
  }
}

export const api = {
  // --- Auth ---
  async login(emailOrUsername: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrUsername, password })
    });
    return parseJsonSafe(res);
  },

  async getOAuthProviders(origin?: string): Promise<{
    success: boolean;
    google?: {
      configured: boolean;
      mode: 'code' | 'token' | 'unconfigured';
      clientId?: string;
      redirectUri: string;
    };
    facebook?: {
      configured: boolean;
      mode: 'code' | 'token' | 'unconfigured';
      appId?: string;
      redirectUri: string;
    };
  }> {
    const q = origin ? `?origin=${encodeURIComponent(origin)}` : '';
    const res = await fetch(`${API_BASE}/auth/oauth/providers${q}`);
    return parseJsonSafe(res);
  },

  async googleTokenLogin(data: { idToken?: string; accessToken?: string }) {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async facebookTokenLogin(data: { accessToken: string }) {
    const res = await fetch(`${API_BASE}/auth/facebook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async register(data: { username: string; email: string; password: string; fullName: string; studentId?: string; role?: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async getMe() {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async sendForgotOtp(email: string) {
    const res = await fetch(`${API_BASE}/auth/forgot-password/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    return parseJsonSafe(res);
  },

  async verifyOtpAndReset(email: string, otp: string, newPassword: string) {
    const res = await fetch(`${API_BASE}/auth/forgot-password/verify-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, newPassword })
    });
    return parseJsonSafe(res);
  },

  async updateProfile(data: { fullName?: string; email?: string; avatarUrl?: string }) {
    const res = await fetch(`${API_BASE}/auth/profile`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const res = await fetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ currentPassword, newPassword })
    });
    return parseJsonSafe(res);
  },

  // --- Student Query & History ---
  async solveQuery(
    query: string,
    categoryId?: string | null,
    previousQuery?: string | null,
    signal?: AbortSignal
  ): Promise<QueryResponse> {
    const res = await fetch(`${API_BASE}/query/solve`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        query,
        categoryId: categoryId || null,
        previousQuery: previousQuery || null
      }),
      signal
    });
    return parseJsonSafe(res);
  },

  async reviewDocument(content: string, documentType?: string): Promise<{
    success: boolean;
    documentType: string;
    score: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    totalIssues: number;
    issues: Array<{
      category: string;
      severity: 'critical' | 'warning' | 'info';
      clauseText: string;
      description: string;
      legalBasis: string;
      recommendation: string;
    }>;
    validPoints: string[];
    analysisTimestamp: string;
  }> {
    const res = await fetch(`${API_BASE}/query/review`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ content, documentType })
    });
    return parseJsonSafe(res);
  },

  async getHistory(): Promise<{ success: boolean; history: QueryHistoryItem[] }> {
    const res = await fetch(`${API_BASE}/query/history`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async clearHistory(): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/query/history`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getBookmarks(): Promise<{ success: boolean; bookmarks: QueryHistoryItem[] }> {
    const res = await fetch(`${API_BASE}/query/bookmarks`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async toggleBookmark(id: string, note?: string): Promise<{ success: boolean; message: string; item: QueryHistoryItem }> {
    const res = await fetch(`${API_BASE}/query/history/${id}/bookmark`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ note })
    });
    return parseJsonSafe(res);
  },

  // --- Transactions & Billing ---
  async getTransactions(): Promise<{ success: boolean; transactions: TransactionItem[] }> {
    const res = await fetch(`${API_BASE}/transactions`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async upgradePlan(planType: string, paymentMethod?: string): Promise<{
    success: boolean;
    message: string;
    transaction: TransactionItem;
    updatedQuota?: number;
  }> {
    const res = await fetch(`${API_BASE}/transactions/upgrade`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ planType, paymentMethod })
    });
    return parseJsonSafe(res);
  },

  // --- Council / Evaluator Benchmark ---
  async compareTiers(query?: string): Promise<{ success: boolean; data: BenchmarkResult }> {
    const res = await fetch(`${API_BASE}/benchmark/compare-tiers`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ query })
    });
    return parseJsonSafe(res);
  },

  // --- Admin ---
  async getUsers(): Promise<{ success: boolean; users: User[] }> {
    const res = await fetch(`${API_BASE}/admin/users`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async updateUserRole(userId: string, role: UserRole): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ role })
    });
    return parseJsonSafe(res);
  },

  async updateUserStatus(userId: string, status: 'active' | 'locked', lockReason?: string): Promise<{ success: boolean; message: string; user?: any }> {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/status`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status, lockReason })
    });
    return parseJsonSafe(res);
  },

  async updateUserQuota(
    userId: string,
    payload: { action: 'set_remaining' | 'set' | 'add' | 'reset'; amount?: number; quota?: number }
  ): Promise<{ success: boolean; message: string; user?: any }> {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/quota`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return parseJsonSafe(res);
  },

  async getUserHistory(userId: string): Promise<{
    success: boolean;
    user: any;
    history: any[];
  }> {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/history`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getQuotaConfig(): Promise<{ success: boolean; config: SystemQuotaConfig }> {
    const res = await fetch(`${API_BASE}/admin/quota/config`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async updateQuotaConfig(data: Partial<SystemQuotaConfig>): Promise<{ success: boolean; message: string; config: SystemQuotaConfig }> {
    const res = await fetch(`${API_BASE}/admin/quota/config`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async getPipelineStatus(): Promise<{ success: boolean; pipeline: any }> {
    const res = await fetch(`${API_BASE}/admin/pipeline`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getDashboardAnalytics(): Promise<{ success: boolean; data: any }> {
    const res = await fetch(`${API_BASE}/admin/analytics`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  // --- Law Corpus ---
  async getLaws(search?: string, lawCode?: string): Promise<{ success: boolean; articles: LawArticle[] }> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (lawCode) params.append('lawCode', lawCode);
    const res = await fetch(`${API_BASE}/laws/articles?${params.toString()}`);
    return parseJsonSafe(res);
  },

  async createLawArticle(data: Partial<LawArticle>): Promise<{ success: boolean; message: string; article: LawArticle }> {
    const res = await fetch(`${API_BASE}/laws/articles`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async getPrinciples(): Promise<{ success: boolean; principles: TextbookPrinciple[] }> {
    const res = await fetch(`${API_BASE}/laws/principles`);
    return parseJsonSafe(res);
  },

  // --- Knowledge Base & Crawl Management ---
  async getCrawlSources(): Promise<{ success: boolean; sources: CrawlSourceItem[] }> {
    const res = await fetch(`${API_BASE}/admin/crawl/sources`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async createCrawlSource(data: Partial<CrawlSourceItem>): Promise<{ success: boolean; message: string; source: CrawlSourceItem }> {
    const res = await fetch(`${API_BASE}/admin/crawl/sources`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async updateCrawlSource(id: string, data: Partial<CrawlSourceItem>): Promise<{ success: boolean; message: string; source: CrawlSourceItem }> {
    const res = await fetch(`${API_BASE}/admin/crawl/sources/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async deleteCrawlSource(id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/admin/crawl/sources/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async triggerCrawlSource(id: string): Promise<{ success: boolean; message: string; job: CrawlJobItem }> {
    const res = await fetch(`${API_BASE}/admin/crawl/sources/${id}/trigger`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getCrawlJobs(): Promise<{ success: boolean; jobs: CrawlJobItem[] }> {
    const res = await fetch(`${API_BASE}/admin/crawl/jobs`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getKnowledgeChunks(params?: {
    search?: string;
    lawCode?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    count: number;
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
    totalInVectorDb: number;
    chunks: KnowledgeChunkItem[];
  }> {
    const q = new URLSearchParams();
    if (params?.search) q.append('search', params.search);
    if (params?.lawCode) q.append('lawCode', params.lawCode);
    if (params?.status) q.append('status', params.status);
    if (params?.page) q.append('page', String(params.page));
    if (params?.limit) q.append('limit', String(params.limit));
    const res = await fetch(`${API_BASE}/admin/knowledge/chunks?${q.toString()}`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async uploadNewLawDocument(data: {
    title: string;
    lawCode: string;
    documentType?: string;
    fullContent: string;
    articleNumber?: number;
  }): Promise<{ success: boolean; message: string; chunksCount: number; chunks: KnowledgeChunkItem[] }> {
    const res = await fetch(`${API_BASE}/admin/knowledge/upload`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async updateKnowledgeChunk(
    id: string,
    data: { title?: string; content?: string; tags?: string[]; status?: string }
  ): Promise<{ success: boolean; message: string; chunk: KnowledgeChunkItem }> {
    const res = await fetch(`${API_BASE}/admin/knowledge/chunks/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async deleteKnowledgeChunk(id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/admin/knowledge/chunks/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  // --- System Settings & Services ---
  async getSystemSettings(): Promise<{ success: boolean; settings: SystemSettingsData }> {
    const res = await fetch(`${API_BASE}/admin/settings`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async updateSystemSettings(data: Partial<SystemSettingsData>): Promise<{
    success: boolean;
    message: string;
    settings: SystemSettingsData;
  }> {
    const res = await fetch(`${API_BASE}/admin/settings`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async getAllTransactions(): Promise<{
    success: boolean;
    summary: {
      totalRevenue: number;
      completedCount: number;
      totalCount: number;
      successRate: number;
    };
    transactions: TransactionItem[];
  }> {
    const res = await fetch(`${API_BASE}/admin/transactions/all`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getPartnerApiKeys(): Promise<{ success: boolean; count: number; apiKeys: PartnerApiKeyItem[] }> {
    const res = await fetch(`${API_BASE}/admin/apikeys`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async createPartnerApiKey(data: {
    name: string;
    partnerType?: string;
    rateLimitRpm?: number;
    contactEmail: string;
    monthlyLimit?: number;
  }): Promise<{ success: boolean; message: string; apiKey: PartnerApiKeyItem }> {
    const res = await fetch(`${API_BASE}/admin/apikeys`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonSafe(res);
  },

  async togglePartnerApiKey(id: string): Promise<{ success: boolean; message: string; apiKey: PartnerApiKeyItem }> {
    const res = await fetch(`${API_BASE}/admin/apikeys/${id}/toggle`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  // --- Admin Dataset Explorer ---
  async getDatasetStats(): Promise<{ success: boolean; stats: any; message?: string }> {
    const res = await fetch(`${API_BASE}/admin/dataset/stats`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getDatasetSamples(params: {
    source?: 'llm_finetune' | 'retrieval_test' | 'sft_master' | 'rag_textbook';
    search?: string;
    split?: string;
    intent?: string;
    taxonomy?: string;
    taskType?: string;
    category?: string;
    evalStatus?: string;
    canonical?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    source: string;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    items: any[];
    message?: string;
  }> {
    const qs = new URLSearchParams();
    if (params.source) qs.append('source', params.source);
    if (params.search) qs.append('search', params.search);
    if (params.split) qs.append('split', params.split);
    if (params.intent) qs.append('intent', params.intent);
    if (params.taxonomy) qs.append('taxonomy', params.taxonomy);
    if (params.taskType) qs.append('taskType', params.taskType);
    if (params.category) qs.append('category', params.category);
    if (params.evalStatus) qs.append('evalStatus', params.evalStatus);
    if (params.canonical) qs.append('canonical', params.canonical);
    if (params.page) qs.append('page', String(params.page));
    if (params.limit) qs.append('limit', String(params.limit));

    const res = await fetch(`${API_BASE}/admin/dataset/samples?${qs.toString()}`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async getDatasetSampleDetail(sampleId: string): Promise<{ success: boolean; sample: any; message?: string }> {
    const res = await fetch(`${API_BASE}/admin/dataset/samples/${encodeURIComponent(sampleId)}`, {
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  },

  async evaluateRetrievalBenchmark(): Promise<{ success: boolean; message?: string; report: any }> {
    const res = await fetch(`${API_BASE}/admin/dataset/evaluate-retrieval`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    return parseJsonSafe(res);
  }
};
