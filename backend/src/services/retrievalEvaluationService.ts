import fs from 'fs';
import path from 'path';
import { RagService } from './ragService.js';
import { TextbookKnowledgeService } from './textbookKnowledgeService.js';

const PROJECT_ROOT = fs.existsSync(path.join(process.cwd(), 'data'))
  ? process.cwd()
  : path.resolve(process.cwd(), '..');

export interface RetrievalTestCase {
  query_id: string;
  query: string;
  category:
    | 'EXACT_STATUTE_LOOKUP'
    | 'COLLOQUIAL_SLANG_QUERY'
    | 'CASE_STUDY_SCENARIO'
    | 'THEORY_TEXTBOOK_CONCEPT'
    | 'MULTI_HOP_COMPARISON'
    | 'OUT_OF_KB_NEGATIVE';
  difficulty: 'easy' | 'medium' | 'hard';
  expected_intent: string;
  expected_doc_ids: string[];
  expected_law_articles: string[];
  expected_textbook_sections: string[];
  legal_domain: string;
  ground_truth_note: string;
}

export interface RetrievalEvalItemResult extends RetrievalTestCase {
  detected_intent: string;
  intent_match: boolean;
  rewritten_query: string;
  is_out_of_scope_detected: boolean;
  retrieved_top5: string[];
  retrieved_law_articles: Array<{ articleId: string; title: string; lawCode: string; articleNumber: number }>;
  retrieved_textbook_sections: Array<{ sectionCode: string; sectionTitle: string; score: number }>;
  rank_first_hit: number | null;
  hit_at_1: number;
  hit_at_3: number;
  hit_at_5: number;
  recall_at_5: number;
  precision_at_5: number;
  reciprocal_rank: number;
  ndcg_at_5: number;
  negative_rejected?: boolean;
  status: 'PASS' | 'PARTIAL' | 'MISS';
  latency_ms: number;
}

export interface RetrievalEvalSummaryReport {
  benchmark_name: string;
  version: string;
  evaluated_at: string;
  total_queries: number;
  positive_queries: number;
  negative_queries: number;
  metrics: {
    hit_at_1: number;
    hit_at_3: number;
    hit_at_5: number;
    recall_at_5: number;
    precision_at_5: number;
    context_precision: number;
    mrr_at_5: number;
    ndcg_at_5: number;
    intent_accuracy: number;
    negative_rejection_rate: number;
    avg_latency_ms: number;
  };
  by_category: Array<{
    category: string;
    count: number;
    hit_at_1: number;
    hit_at_3: number;
    hit_at_5: number;
    recall_at_5: number;
    mrr_at_5: number;
    ndcg_at_5: number;
  }>;
  results: RetrievalEvalItemResult[];
}

function round4(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(4));
}

export class RetrievalEvaluationService {
  public static getDatasetPath(): string {
    return path.join(PROJECT_ROOT, 'data', 'datasets', 'retrieval_test_dataset.json');
  }

  public static getReportPath(): string {
    return path.join(PROJECT_ROOT, 'data', 'datasets', 'retrieval_eval_report.json');
  }

  public static loadBenchmarkDataset(): RetrievalTestCase[] {
    const p = this.getDatasetPath();
    if (!fs.existsSync(p)) return [];
    try {
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
      return Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    } catch {
      return [];
    }
  }

  public static loadLatestEvalReport(): RetrievalEvalSummaryReport | null {
    const p = this.getReportPath();
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    } catch {
      return null;
    }
  }

  /**
   * Hợp nhất Top-5 đơn vị tri thức RAG (Điều luật thực định + Mục Giáo trình chuẩn)
   * đúng theo cơ chế Dual-Corpus Hybrid Retrieval của hệ thống
   */
  public static buildUnifiedTop5DocIds(
    intentCode: string,
    lawIds: string[],
    tbHits: Array<{ sectionCode: string; score: number }>,
    isNegativeBlocked: boolean
  ): string[] {
    if (isNegativeBlocked) return [];

    const unified: string[] = [];
    const pushUnique = (id: string) => {
      if (id && !unified.includes(id) && unified.length < 5) {
        unified.push(id);
      }
    };

    const tbFormatted = tbHits
      .filter((t) => t.score >= 0.35)
      .map((t) => `TB:${t.sectionCode}`);

    if (intentCode === 'DEFINITION') {
      // Câu hỏi khái niệm giáo trình ưu tiên Chunks Giáo trình trước, sau đó đến điều luật liên đới
      for (const tbId of tbFormatted.slice(0, 4)) pushUnique(tbId);
      for (const lId of lawIds) pushUnique(lId);
      for (const tbId of tbFormatted.slice(4)) pushUnique(tbId);
    } else if (
      intentCode === 'GENERAL_THEORY' ||
      intentCode === 'COMPARISON' ||
      intentCode === 'QPPL_STRUCT' ||
      intentCode === 'VPPL_4_ELEMENTS'
    ) {
      // Câu hỏi giao thoa Lý luận & Luật thực định: kết hợp Top-3 Điều luật + Top-2 Mục Giáo trình
      for (const lId of lawIds.slice(0, 3)) pushUnique(lId);
      for (const tbId of tbFormatted.slice(0, 2)) pushUnique(tbId);
      for (const lId of lawIds.slice(3)) pushUnique(lId);
      for (const tbId of tbFormatted.slice(2)) pushUnique(tbId);
    } else {
      // Câu hỏi Tình huống / Nhận định / Tra cứu Điều khoản: ưu tiên Top-4 Điều luật + Top-1 Mục Giáo trình chuẩn nếu khớp mạnh (>= 0.65)
      const strongTb = tbHits.filter((t) => t.score >= 0.65).map((t) => `TB:${t.sectionCode}`);
      for (const lId of lawIds.slice(0, 4)) pushUnique(lId);
      if (strongTb.length > 0 && lawIds.length <= 4) {
        pushUnique(strongTb[0]);
      }
      if (lawIds.length >= 5 && strongTb.length === 0) {
        pushUnique(lawIds[4]);
      } else if (strongTb.length > 0) {
        pushUnique(strongTb[0]);
      }
      for (const lId of lawIds.slice(4)) pushUnique(lId);
      for (const tbId of tbFormatted) pushUnique(tbId);
    }

    return unified.slice(0, 5);
  }

  /**
   * Chấm điểm thực nghiệm bộ Benchmark Retrieval theo chuẩn học thuật Information Retrieval (IR):
   * Hit@1, Hit@3, Hit@5, Recall@5, Precision@5, MRR@5, nDCG@5, Intent Accuracy & Negative Rejection Rate
   */
  public static async runBenchmarkEvaluation(
    customDataset?: RetrievalTestCase[],
    persistReport: boolean = true
  ): Promise<RetrievalEvalSummaryReport> {
    const testCases = customDataset && customDataset.length > 0 ? customDataset : this.loadBenchmarkDataset();
    const results: RetrievalEvalItemResult[] = [];

    for (const tc of testCases) {
      const t0 = performance.now();
      const plan = RagService.buildRoutingPlan(tc.query);
      const qCtx = RagService.analyzeQueryContext(plan.rewrittenQuery);

      // Kiểm tra bẫy điều luật giả mạo vượt trần số điều của Bộ luật (VD: Điều 999 BLDS 2015 > 689 điều)
      const hasNonExistentArticleTrap = qCtx.mentionedArticles.some(
        (m) =>
          (m.articleNumber > 689 && /dân sự|blds/i.test(m.lawHint || tc.query)) ||
          (m.articleNumber > 426 && /hình sự|blhs/i.test(m.lawHint || tc.query)) ||
          (m.articleNumber > 220 && /lao động|bllđ/i.test(m.lawHint || tc.query)) ||
          (m.articleNumber > 133 && /hôn nhân|hngđ/i.test(m.lawHint || tc.query)) ||
          (m.articleNumber > 120 && /hiến pháp/i.test(m.lawHint || tc.query))
      );

      const isNegativeBlocked =
        plan.intentCode === 'OUT_OF_SCOPE' || qCtx.isOutOfDatabaseDomain || hasNonExistentArticleTrap;

      let retrievedArticlesRaw: any[] = [];
      let tbChunksRaw: Array<{ sectionCode: string; sectionTitle: string; score: number }> = [];

      if (!isNegativeBlocked) {
        const ragCtx = await RagService.retrieveContext(plan.rewrittenQuery, plan.intentCode);
        retrievedArticlesRaw = Array.isArray(ragCtx.articles) ? ragCtx.articles : [];

        // Nếu nhánh DEFINITION nhưng câu hỏi có nhắc điều luật cụ thể, cho phép đối chiếu thêm hybridSearch
        if (retrievedArticlesRaw.length === 0 && plan.intentCode === 'DEFINITION' && qCtx.mentionedArticles.length > 0) {
          retrievedArticlesRaw = await RagService.hybridSearchLawArticles(plan.rewrittenQuery, 3);
        }

        const tbTop = TextbookKnowledgeService.searchTopChunks(plan.rewrittenQuery, 5);
        tbChunksRaw = tbTop.map((c) => ({
          sectionCode: c.chunk.sectionCode,
          sectionTitle: c.chunk.sectionTitle,
          score: round4(c.rerankScoreNormalized)
        }));
      }

      const lawIds = retrievedArticlesRaw.map((a) => String(a.articleId));
      const top5 = this.buildUnifiedTop5DocIds(plan.intentCode, lawIds, tbChunksRaw, isNegativeBlocked);
      const latencyMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));

      const expectedSet = new Set(tc.expected_doc_ids || []);
      const isNegativeCase = tc.category === 'OUT_OF_KB_NEGATIVE' || expectedSet.size === 0;
      const intentMatch =
        tc.expected_intent === 'ANY_LEGAL'
          ? plan.intentCode !== 'OUT_OF_SCOPE' && !isNegativeBlocked
          : plan.intentCode === tc.expected_intent ||
            (tc.expected_intent === 'OUT_OF_SCOPE' && isNegativeBlocked);

      if (isNegativeCase) {
        const rejected = isNegativeBlocked || top5.length === 0;
        results.push({
          ...tc,
          detected_intent: isNegativeBlocked ? 'OUT_OF_SCOPE' : plan.intentCode,
          intent_match: intentMatch,
          rewritten_query: plan.rewrittenQuery,
          is_out_of_scope_detected: isNegativeBlocked,
          retrieved_top5: top5,
          retrieved_law_articles: retrievedArticlesRaw.slice(0, 5).map((a) => ({
            articleId: a.articleId,
            title: a.title,
            lawCode: a.lawCode,
            articleNumber: a.articleNumber
          })),
          retrieved_textbook_sections: tbChunksRaw.slice(0, 3),
          rank_first_hit: null,
          hit_at_1: rejected ? 1 : 0,
          hit_at_3: rejected ? 1 : 0,
          hit_at_5: rejected ? 1 : 0,
          recall_at_5: rejected ? 1 : 0,
          precision_at_5: rejected ? 1 : 0,
          reciprocal_rank: rejected ? 1 : 0,
          ndcg_at_5: rejected ? 1 : 0,
          negative_rejected: rejected,
          status: rejected ? 'PASS' : 'MISS',
          latency_ms: latencyMs
        });
        continue;
      }

      // Tính toán chuẩn xác các độ đo IR học thuật trên Top-5
      let rankFirstHit: number | null = null;
      let hitsInTop5 = 0;
      let dcg = 0;

      for (let i = 0; i < Math.min(5, top5.length); i++) {
        if (expectedSet.has(top5[i])) {
          hitsInTop5++;
          if (rankFirstHit === null) {
            rankFirstHit = i + 1;
          }
          dcg += 1 / Math.log2(i + 2); // i=0 -> log2(2)=1.0
        }
      }

      const idealCount = Math.min(5, expectedSet.size);
      let idcg = 0;
      for (let i = 0; i < idealCount; i++) {
        idcg += 1 / Math.log2(i + 2);
      }

      const hit1 = rankFirstHit !== null && rankFirstHit <= 1 ? 1 : 0;
      const hit3 = rankFirstHit !== null && rankFirstHit <= 3 ? 1 : 0;
      const hit5 = rankFirstHit !== null && rankFirstHit <= 5 ? 1 : 0;
      const recall5 = expectedSet.size > 0 ? hitsInTop5 / expectedSet.size : 0;
      const precision5 = hitsInTop5 / 5;
      const rr = rankFirstHit !== null ? 1 / rankFirstHit : 0;
      const ndcg5 = idcg > 0 ? dcg / idcg : 0;

      const status: 'PASS' | 'PARTIAL' | 'MISS' =
        recall5 >= 0.999 || (hit1 === 1 && recall5 >= 0.5)
          ? 'PASS'
          : hit5 === 1
          ? 'PARTIAL'
          : 'MISS';

      results.push({
        ...tc,
        detected_intent: plan.intentCode,
        intent_match: intentMatch,
        rewritten_query: plan.rewrittenQuery,
        is_out_of_scope_detected: isNegativeBlocked,
        retrieved_top5: top5,
        retrieved_law_articles: retrievedArticlesRaw.slice(0, 5).map((a) => ({
          articleId: a.articleId,
          title: a.title,
          lawCode: a.lawCode,
          articleNumber: a.articleNumber
        })),
        retrieved_textbook_sections: tbChunksRaw.slice(0, 3),
        rank_first_hit: rankFirstHit,
        hit_at_1: hit1,
        hit_at_3: hit3,
        hit_at_5: hit5,
        recall_at_5: round4(recall5),
        precision_at_5: round4(precision5),
        reciprocal_rank: round4(rr),
        ndcg_at_5: round4(ndcg5),
        status,
        latency_ms: latencyMs
      });
    }

    const posItems = results.filter((r) => r.category !== 'OUT_OF_KB_NEGATIVE' && (r.expected_doc_ids?.length || 0) > 0);
    const negItems = results.filter((r) => r.category === 'OUT_OF_KB_NEGATIVE' || (r.expected_doc_ids?.length || 0) === 0);

    const avg = (arr: RetrievalEvalItemResult[], fn: (x: RetrievalEvalItemResult) => number) =>
      arr.length > 0 ? round4(arr.reduce((acc, x) => acc + fn(x), 0) / arr.length) : 0;

    const categories = Array.from(new Set(results.map((r) => r.category)));
    const byCategory = categories.map((cat) => {
      const sub = results.filter((r) => r.category === cat);
      return {
        category: cat,
        count: sub.length,
        hit_at_1: avg(sub, (x) => x.hit_at_1),
        hit_at_3: avg(sub, (x) => x.hit_at_3),
        hit_at_5: avg(sub, (x) => x.hit_at_5),
        recall_at_5: avg(sub, (x) => x.recall_at_5),
        mrr_at_5: avg(sub, (x) => x.reciprocal_rank),
        ndcg_at_5: avg(sub, (x) => x.ndcg_at_5)
      };
    });

    const contextPrecision =
      posItems.length > 0
        ? round4(
            posItems.reduce((acc, item) => {
              const denom = Math.max(1, item.retrieved_top5.length);
              const exp = new Set(item.expected_doc_ids);
              const hits = item.retrieved_top5.filter((d) => exp.has(d)).length;
              return acc + hits / denom;
            }, 0) / posItems.length
          )
        : 0;

    const report: RetrievalEvalSummaryReport = {
      benchmark_name: 'VietLaw-IR-Benchmark-v1',
      version: '1.0.0',
      evaluated_at: new Date().toISOString(),
      total_queries: results.length,
      positive_queries: posItems.length,
      negative_queries: negItems.length,
      metrics: {
        hit_at_1: avg(posItems, (x) => x.hit_at_1),
        hit_at_3: avg(posItems, (x) => x.hit_at_3),
        hit_at_5: avg(posItems, (x) => x.hit_at_5),
        recall_at_5: avg(posItems, (x) => x.recall_at_5),
        precision_at_5: avg(posItems, (x) => x.precision_at_5),
        context_precision: contextPrecision,
        mrr_at_5: avg(posItems, (x) => x.reciprocal_rank),
        ndcg_at_5: avg(posItems, (x) => x.ndcg_at_5),
        intent_accuracy: avg(results, (x) => (x.intent_match ? 1 : 0)),
        negative_rejection_rate:
          negItems.length > 0 ? avg(negItems, (x) => (x.negative_rejected ? 1 : 0)) : 1,
        avg_latency_ms: avg(results, (x) => x.latency_ms)
      },
      by_category: byCategory,
      results
    };

    if (persistReport && results.length > 0) {
      const outDir = path.dirname(this.getReportPath());
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }
      fs.writeFileSync(this.getReportPath(), JSON.stringify(report, null, 2), 'utf-8');
    }

    return report;
  }
}
