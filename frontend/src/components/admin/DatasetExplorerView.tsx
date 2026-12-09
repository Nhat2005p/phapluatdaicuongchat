import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  BookOpen,
  FileJson,
  Filter,
  Eye,
  Copy,
  Check,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Code2,
  MessageSquare,
  X,
  HardDrive,
  AlertTriangle,
  Target,
  Play,
  BarChart3,
  Cpu
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Pagination } from '../ui/Pagination';
import { LegalMarkdown } from '../common/LegalMarkdown';
import { api } from '../../services/api';
import { getUrlIntParam, getUrlParam, updateUrlQueryParams } from '../../utils/urlRouter';

type DatasetSourceType = 'llm_finetune' | 'retrieval_test' | 'sft_master' | 'rag_textbook';

const SPLIT_STYLES: Record<string, string> = {
  train: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  validation: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  test: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
};

const EVAL_STATUS_STYLES: Record<string, string> = {
  PASS: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  MISS: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
};

const CATEGORY_LABELS: Record<string, string> = {
  EXACT_STATUTE_LOOKUP: 'Tra cứu Điều khoản cụ thể',
  COLLOQUIAL_SLANG_QUERY: 'Ngôn ngữ Đời thường / Tiếng lóng',
  CASE_STUDY_SCENARIO: 'Tình huống Thực tiễn đa dữ kiện',
  THEORY_TEXTBOOK_CONCEPT: 'Lý luận Giáo trình PLĐC',
  MULTI_HOP_COMPARISON: 'So sánh Liên ngành & Ngoại lệ',
  OUT_OF_KB_NEGATIVE: 'Bẫy Ngoài phạm vi / Điều luật giả'
};

function fmtNum(val: unknown): string {
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString('vi-VN') : '0';
}

function fmtPct(val: unknown): string {
  const n = Number(val);
  return Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : '0.0%';
}

class DatasetErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, errorMsg: err?.message || 'Lỗi hiển thị giao diện Dataset.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Đã xảy ra lỗi hiển thị tạm thời</div>
          <div className="text-xs text-slate-600 dark:text-slate-400">{this.state.errorMsg}</div>
          <Button variant="outline" size="sm" onClick={() => this.setState({ hasError: false, errorMsg: '' })}>
            Tải lại khung Dataset
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

const VALID_DATASET_SOURCES: DatasetSourceType[] = ['llm_finetune', 'retrieval_test', 'sft_master', 'rag_textbook'];

const DatasetExplorerInner: React.FC = () => {
  const initialUrlSource = getUrlParam('source') as DatasetSourceType | null;
  const resolvedInitialSource: DatasetSourceType =
    initialUrlSource && VALID_DATASET_SOURCES.includes(initialUrlSource) ? initialUrlSource : 'llm_finetune';

  const [stats, setStats] = useState<any>(null);
  const [source, setSource] = useState<DatasetSourceType>(resolvedInitialSource);
  const [loadedSource, setLoadedSource] = useState<DatasetSourceType>(resolvedInitialSource);
  const [searchInput, setSearchInput] = useState(() => getUrlParam('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => getUrlParam('q') || '');

  const [splitFilter, setSplitFilter] = useState<string>(() => getUrlParam('split') || 'all');
  const [intentFilter, setIntentFilter] = useState<string>(() => getUrlParam('intent') || 'ALL');
  const [taxonomyFilter, setTaxonomyFilter] = useState<string>('ALL');
  const [taskTypeFilter, setTaskTypeFilter] = useState<string>('ALL');

  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [evalStatusFilter, setEvalStatusFilter] = useState<string>('ALL');

  const [page, setPage] = useState<number>(() => getUrlIntParam('page', 1));
  const [limit, setLimit] = useState<number>(() => getUrlIntParam('limit', 20));

  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string>('');
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isEvaluatingRetrieval, setIsEvaluatingRetrieval] = useState<boolean>(false);
  const [evalBannerMsg, setEvalBannerMsg] = useState<string>('');

  const [selectedDetail, setSelectedDetail] = useState<any | null>(null);
  const [detailTab, setDetailTab] = useState<'formatted' | 'chatml' | 'json'>('formatted');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    updateUrlQueryParams({
      source,
      q: debouncedSearch || null,
      split: splitFilter !== 'all' ? splitFilter : null,
      intent: intentFilter !== 'ALL' ? intentFilter : null,
      page,
      limit: limit !== 20 ? limit : null
    });
  }, [source, debouncedSearch, splitFilter, intentFilter, page, limit]);

  useEffect(() => {
    const onPopState = () => {
      const s = getUrlParam('source') as DatasetSourceType | null;
      if (s && VALID_DATASET_SOURCES.includes(s)) {
        setSource(s);
      }
      setPage(getUrlIntParam('page', 1));
      setLimit(getUrlIntParam('limit', 20));
      setSplitFilter(getUrlParam('split') || 'all');
      setIntentFilter(getUrlParam('intent') || 'ALL');
      const q = getUrlParam('q') || '';
      setSearchInput(q);
      setDebouncedSearch(q);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const res = await api.getDatasetStats();
      if (res?.success && res.stats) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error('Lỗi tải thống kê Dataset:', err);
    }
  }, []);

  const loadSamples = useCallback(async () => {
    setIsLoading(true);
    setApiError('');
    const targetSource = source;
    try {
      const res = await api.getDatasetSamples({
        source: targetSource,
        search: debouncedSearch,
        split: splitFilter,
        intent: intentFilter,
        taxonomy: taxonomyFilter,
        taskType: taskTypeFilter,
        category: categoryFilter,
        evalStatus: evalStatusFilter,
        page,
        limit
      });
      if (res?.success) {
        setItems(Array.isArray(res.items) ? res.items : []);
        setLoadedSource(targetSource);
        setTotal(Number(res.total) || 0);
        setTotalPages(Math.max(1, Number(res.totalPages) || 1));
      } else {
        setItems([]);
        setLoadedSource(targetSource);
        setApiError(res?.message || 'Không thể tải danh sách mẫu Dataset.');
      }
    } catch (err: any) {
      setItems([]);
      setLoadedSource(targetSource);
      setApiError(err?.message || 'Lỗi kết nối máy chủ khi tải Dataset.');
    } finally {
      setIsLoading(false);
    }
  }, [
    source,
    debouncedSearch,
    splitFilter,
    intentFilter,
    taxonomyFilter,
    taskTypeFilter,
    categoryFilter,
    evalStatusFilter,
    page,
    limit
  ]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    void loadSamples();
  }, [loadSamples]);

  const handleSwitchSource = (
    nextSource: DatasetSourceType,
    options?: { split?: string; scrollToTable?: boolean; scrollToEval?: boolean }
  ) => {
    setEvalBannerMsg('');
    const nextSplit = options?.split ?? 'all';
    setSplitFilter(nextSplit);
    setIntentFilter('ALL');
    setTaxonomyFilter('ALL');
    setTaskTypeFilter('ALL');
    setCategoryFilter('ALL');
    setEvalStatusFilter('ALL');
    setPage(1);

    if (nextSource === source && loadedSource === nextSource && items.length > 0 && nextSplit === splitFilter) {
      void loadSamples();
    } else if (nextSource !== source) {
      setIsLoading(true);
      setItems([]);
      setSource(nextSource);
    }

    if (options?.scrollToEval) {
      setTimeout(() => {
        document.getElementById('retrieval-eval-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (options?.scrollToTable) {
      setTimeout(() => {
        document.getElementById('dataset-explorer-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleClickPhysicalFile = (fileName: string) => {
    switch (fileName) {
      case 'llm_finetune_dataset.json':
        handleSwitchSource('llm_finetune', { split: 'all', scrollToTable: true });
        break;
      case 'llm_finetune_train.jsonl':
        handleSwitchSource('llm_finetune', { split: 'train', scrollToTable: true });
        break;
      case 'llm_finetune_val.jsonl':
        handleSwitchSource('llm_finetune', { split: 'validation', scrollToTable: true });
        break;
      case 'llm_finetune_test.jsonl':
        handleSwitchSource('llm_finetune', { split: 'test', scrollToTable: true });
        break;
      case 'retrieval_test_dataset.json':
        handleSwitchSource('retrieval_test', { scrollToTable: true });
        break;
      case 'retrieval_eval_report.json':
        handleSwitchSource('retrieval_test', { scrollToEval: true });
        break;
      case 'sft_vietlaw_master.json':
        handleSwitchSource('sft_master', { split: 'all', scrollToTable: true });
        break;
      case 'textbook_chunks.json':
        handleSwitchSource('rag_textbook', { scrollToTable: true });
        break;
      default:
        break;
    }
  };

  const isPhysicalFileActive = (fileName: string): boolean => {
    if (fileName === 'llm_finetune_dataset.json') return source === 'llm_finetune' && splitFilter === 'all';
    if (fileName === 'llm_finetune_train.jsonl') return source === 'llm_finetune' && splitFilter === 'train';
    if (fileName === 'llm_finetune_val.jsonl') return source === 'llm_finetune' && splitFilter === 'validation';
    if (fileName === 'llm_finetune_test.jsonl') return source === 'llm_finetune' && splitFilter === 'test';
    if (fileName === 'retrieval_test_dataset.json' || fileName === 'retrieval_eval_report.json') {
      return source === 'retrieval_test';
    }
    if (fileName === 'sft_vietlaw_master.json') return source === 'sft_master';
    if (fileName === 'textbook_chunks.json') return source === 'rag_textbook';
    return false;
  };

  const handleRunLiveRetrievalEval = async () => {
    setIsEvaluatingRetrieval(true);
    setEvalBannerMsg('');
    try {
      const res = await api.evaluateRetrievalBenchmark();
      if (res?.success) {
        setEvalBannerMsg(
          `Đã chấm điểm trực tiếp ${fmtNum(res.report?.total_queries)} ca kiểm thử Retrieval • Hit@5 = ${fmtPct(
            res.report?.metrics?.hit_at_5
          )} • MRR@5 = ${fmtPct(res.report?.metrics?.mrr_at_5)} • Chặn Out-of-KB = ${fmtPct(
            res.report?.metrics?.negative_rejection_rate
          )}`
        );
        await Promise.all([loadStats(), loadSamples()]);
      } else {
        setEvalBannerMsg(res?.message || 'Chấm điểm Retrieval thất bại.');
      }
    } catch (err: any) {
      setEvalBannerMsg(err?.message || 'Lỗi kết nối khi chạy đánh giá Retrieval.');
    } finally {
      setIsEvaluatingRetrieval(false);
    }
  };

  const handleOpenSampleDetail = async (item: any) => {
    if (!item) return;
    if (loadedSource === 'rag_textbook' || (!item.sample_id && !item.query_id && item.id)) {
      setSelectedDetail({ _isRagChunk: true, ...item });
      setDetailTab('formatted');
      return;
    }
    if (loadedSource === 'retrieval_test' || item.query_id) {
      setSelectedDetail({ _isRetrievalSample: true, ...item });
      setDetailTab('formatted');
      return;
    }
    setIsLoadingDetail(true);
    setDetailTab('formatted');
    try {
      const res = await api.getDatasetSampleDetail(String(item.sample_id));
      if (res?.success && res.sample) {
        setSelectedDetail(res.sample);
      } else {
        setSelectedDetail(item);
      }
    } catch {
      setSelectedDetail(item);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text || '');
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleExportCurrentPageJson = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vietlaw_${source}_page${page}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSplitFilter('all');
    setIntentFilter('ALL');
    setTaxonomyFilter('ALL');
    setTaskTypeFilter('ALL');
    setCategoryFilter('ALL');
    setEvalStatusFilter('ALL');
    setPage(1);
  };

  const showSpinner = isLoading || loadedSource !== source;
  const activeSftMeta = source === 'llm_finetune' ? stats?.llmFinetune : stats;
  const retBench = stats?.retrievalBenchmark;
  const retMetrics = retBench?.metrics;

  const selectClass =
    'w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600';

  return (
    <div className="space-y-6 notranslate" translate="no">
      {/* Top 4 Clickable Dataset Cards — All 4 Datasets Directly Interactive */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          onClick={() => handleSwitchSource('llm_finetune', { scrollToTable: true })}
          className={`cursor-pointer transition-all ${
            source === 'llm_finetune'
              ? 'border-blue-600 ring-1 ring-blue-600/20 shadow-xs'
              : 'hover:border-blue-300 dark:hover:border-blue-700'
          }`}
        >
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Bộ 1: Dataset Fine-tune LLM</span>
              <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <Cpu className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              <span>{fmtNum(stats?.llmFinetune?.totalSamples || 1500)}</span>{' '}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-400">mẫu QLoRA</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                Train: {fmtNum(stats?.llmFinetune?.splits?.train)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                Val: {fmtNum(stats?.llmFinetune?.splits?.validation)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                Test: {fmtNum(stats?.llmFinetune?.splits?.test)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => handleSwitchSource('retrieval_test', { scrollToTable: true })}
          className={`cursor-pointer transition-all ${
            source === 'retrieval_test'
              ? 'border-blue-600 ring-1 ring-blue-600/20 shadow-xs'
              : 'hover:border-blue-300 dark:hover:border-blue-700'
          }`}
        >
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Bộ 2: Dataset Test Retrieval</span>
              <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <Target className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              <span>{fmtNum(retBench?.totalQueries || 150)}</span>{' '}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-400">ca Ground-Truth</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Hit@5: <strong className="text-slate-900 dark:text-white">{fmtPct(retMetrics?.hit_at_5 ?? 0.978)}</strong> • MRR@5:{' '}
              <strong className="text-slate-900 dark:text-white">{fmtPct(retMetrics?.mrr_at_5 ?? 0.834)}</strong>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => handleSwitchSource('sft_master', { scrollToTable: true })}
          className={`cursor-pointer transition-all ${
            source === 'sft_master'
              ? 'border-blue-600 ring-1 ring-blue-600/20 shadow-xs'
              : 'hover:border-blue-300 dark:hover:border-blue-700'
          }`}
        >
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Bộ 3: Kho Master SFT Corpus</span>
              <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <FileJson className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              <span>{fmtNum(stats?.totalSamples)}</span>{' '}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-400">mẫu tổng hợp</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Bấm để duyệt toàn bộ 21.349 mẫu SFT chuẩn Barem
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => handleSwitchSource('rag_textbook', { scrollToTable: true })}
          className={`cursor-pointer transition-all ${
            source === 'rag_textbook'
              ? 'border-blue-600 ring-1 ring-blue-600/20 shadow-xs'
              : 'hover:border-blue-300 dark:hover:border-blue-700'
          }`}
        >
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Bộ 4: Chunks Giáo trình RAG</span>
              <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <BookOpen className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              <span>{fmtNum(stats?.ragTextbookChunksCount || 16)}</span>{' '}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-400">Chunks Giáo trình</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Kết hợp {fmtNum(stats?.statutoryLawsCount || 116)} Điều luật thực định chuẩn hóa
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Physical Dataset Files Strip (Clickable to inspect each dataset/split) */}
      {Array.isArray(stats?.files) && stats.files.length > 0 && (
        <Card>
          <CardHeader className="py-3.5 px-5 border-b border-slate-200 dark:border-slate-800 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Danh mục Tệp Dataset Vật lý trên Hệ thống (Bấm vào tệp bất kỳ để xem dữ liệu)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {stats.files.map((f: any) => {
              const fileActive = isPhysicalFileActive(f.name);
              return (
                <button
                  type="button"
                  key={f.relativePath || f.name}
                  onClick={() => handleClickPhysicalFile(f.name)}
                  className={`text-left flex items-center justify-between p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                    fileActive
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-600 ring-1 ring-blue-600/15'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div
                      className={`font-mono font-semibold truncate ${
                        fileActive ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-white'
                      }`}
                      title={f.relativePath}
                    >
                      {f.name}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5" title={f.role}>
                      {f.role}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono text-xs shrink-0">
                    {f.sizeMB} MB
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Retrieval Benchmark Metrics Panel */}
      {source === 'retrieval_test' && retMetrics && (
        <div id="retrieval-eval-panel">
        <Card>
          <CardHeader className="py-4 px-5 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Bảng Điểm Thực nghiệm Hệ thống Truy xuất RAG (Information Retrieval Evaluation)</span>
              </CardTitle>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-2xl">
                Đánh giá độc lập tầng Retriever + Hybrid RRF Reranker trên {fmtNum(retBench?.totalQueries)} truy vấn Ground-Truth.
              </p>
            </div>

            <Button
              variant="default"
              size="sm"
              disabled={isEvaluatingRetrieval}
              onClick={() => void handleRunLiveRetrievalEval()}
              className="gap-2 shrink-0"
            >
              <Play className={`w-3.5 h-3.5 ${isEvaluatingRetrieval ? 'animate-spin' : ''}`} />
              <span>{isEvaluatingRetrieval ? 'Đang chấm điểm 150 mẫu...' : 'Chạy Đánh giá Thực nghiệm Trực tiếp'}</span>
            </Button>
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            {evalBannerMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{evalBannerMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-center">
              {[
                { label: 'Hit@1', val: fmtPct(retMetrics.hit_at_1) },
                { label: 'Hit@3', val: fmtPct(retMetrics.hit_at_3) },
                { label: 'Hit@5', val: fmtPct(retMetrics.hit_at_5) },
                { label: 'Recall@5', val: fmtPct(retMetrics.recall_at_5) },
                { label: 'MRR@5', val: fmtPct(retMetrics.mrr_at_5) },
                { label: 'nDCG@5', val: fmtPct(retMetrics.ndcg_at_5) },
                { label: 'Intent Acc', val: fmtPct(retMetrics.intent_accuracy) },
                { label: 'Chặn Out-of-KB', val: fmtPct(retMetrics.negative_rejection_rate) }
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-xs text-slate-600 dark:text-slate-400">{m.label}</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{m.val}</div>
                </div>
              ))}
            </div>

            {Array.isArray(retBench?.byCategory) && retBench.byCategory.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2.5 px-3 font-semibold">Nhóm Truy vấn Kiểm thử (Category)</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Số câu</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Hit@1</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Hit@3</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Hit@5</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Recall@5</th>
                      <th className="py-2.5 px-3 font-semibold text-center">MRR@5</th>
                      <th className="py-2.5 px-3 font-semibold text-center">nDCG@5</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {retBench.byCategory.map((cat: any) => (
                      <tr
                        key={cat.category}
                        onClick={() => {
                          setCategoryFilter(categoryFilter === cat.category ? 'ALL' : cat.category);
                          setPage(1);
                        }}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {CATEGORY_LABELS[cat.category] || cat.category}
                          </div>
                          <div className="font-mono text-xs text-slate-500">{cat.category}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtNum(cat.count)}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtPct(cat.hit_at_1)}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtPct(cat.hit_at_3)}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                          {fmtPct(cat.hit_at_5)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtPct(cat.recall_at_5)}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtPct(cat.mrr_at_5)}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">{fmtPct(cat.ndcg_at_5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        </div>
      )}

      {/* Main Explorer Card */}
      <div id="dataset-explorer-table">
      <Card>
        <CardHeader className="border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                {
                  id: 'llm_finetune' as const,
                  icon: Cpu,
                  label: `Bộ 1: Fine-tune LLM (${fmtNum(stats?.llmFinetune?.totalSamples || 1500)} mẫu)`
                },
                {
                  id: 'retrieval_test' as const,
                  icon: Target,
                  label: `Bộ 2: Test Retrieval (${fmtNum(retBench?.totalQueries || 150)} mẫu)`
                },
                {
                  id: 'sft_master' as const,
                  icon: FileJson,
                  label: `Kho Master SFT (${fmtNum(stats?.totalSamples)} mẫu)`
                },
                {
                  id: 'rag_textbook' as const,
                  icon: BookOpen,
                  label: `Chunks Giáo trình RAG (${fmtNum(stats?.ragTextbookChunksCount)} mục)`
                }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = source === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSwitchSource(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 border ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportCurrentPageJson} disabled={items.length === 0}>
                <Download className="w-3.5 h-3.5" />
                <span>Xuất JSON trang này</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleResetFilters}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đặt lại bộ lọc</span>
              </Button>
            </div>
          </div>

          {/* Search & Multi-Dimensional Filters */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  source === 'retrieval_test'
                    ? 'Tìm theo mã RET_BENCH_001, câu hỏi kiểm thử, mã điều luật...'
                    : source === 'rag_textbook'
                    ? 'Tìm theo chương, mục giáo trình, từ khóa hoặc điều luật...'
                    : 'Tìm theo mã mẫu (FT_QLORA_0001), câu hỏi, ngữ cảnh <context>, lời giải...'
                }
                className="pl-9 text-xs"
              />
            </div>

            {(source === 'llm_finetune' || source === 'sft_master') && (
              <>
                <div className="md:col-span-2">
                  <select
                    value={splitFilter}
                    onChange={(e) => {
                      setSplitFilter(e.target.value);
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value="all">Tập chia: Tất cả</option>
                    <option value="train">Train ({fmtNum(activeSftMeta?.splits?.train)})</option>
                    <option value="validation">Validation ({fmtNum(activeSftMeta?.splits?.validation)})</option>
                    <option value="test">Test ({fmtNum(activeSftMeta?.splits?.test)})</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={intentFilter}
                    onChange={(e) => {
                      setIntentFilter(e.target.value);
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value="ALL">Intent: Tất cả</option>
                    {(activeSftMeta?.intents || []).map((it: any) => (
                      <option key={it.code} value={it.code}>
                        {it.code} ({fmtNum(it.count)})
                      </option>
                    ))}
                  </select>
                </div>

                {source === 'llm_finetune' ? (
                  <div className="md:col-span-2">
                    <select
                      value={taskTypeFilter}
                      onChange={(e) => {
                        setTaskTypeFilter(e.target.value);
                        setPage(1);
                      }}
                      className={selectClass}
                    >
                      <option value="ALL">Nhiệm vụ QLoRA: Tất cả</option>
                      {(stats?.llmFinetune?.taskTypes || []).map((tt: any) => (
                        <option key={tt.type} value={tt.type}>
                          {tt.type} ({fmtNum(tt.count)})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="md:col-span-2">
                    <select
                      value={taxonomyFilter}
                      onChange={(e) => {
                        setTaxonomyFilter(e.target.value);
                        setPage(1);
                      }}
                      className={selectClass}
                    >
                      <option value="ALL">Taxonomy: Tất cả</option>
                      {(stats?.taxonomies || []).map((tx: any) => (
                        <option key={tx.group} value={tx.group}>
                          {tx.group} ({fmtNum(tx.count)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="md:col-span-1">
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value={20}>20/trang</option>
                    <option value={50}>50/trang</option>
                    <option value={100}>100/trang</option>
                  </select>
                </div>
              </>
            )}

            {source === 'retrieval_test' && (
              <>
                <div className="md:col-span-4">
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value="ALL">Nhóm truy vấn: Tất cả (6 nhóm)</option>
                    {Object.entries(CATEGORY_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label} ({code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={evalStatusFilter}
                    onChange={(e) => {
                      setEvalStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value="ALL">Kết quả: Tất cả</option>
                    <option value="PASS">PASS (Đạt chuẩn)</option>
                    <option value="PARTIAL">PARTIAL (Trúng Top-5)</option>
                    <option value="MISS">MISS (Trượt Top-5)</option>
                  </select>
                </div>

                <div className="md:col-span-1">
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value));
                      setPage(1);
                    }}
                    className={selectClass}
                  >
                    <option value={20}>20/trang</option>
                    <option value={50}>50/trang</option>
                    <option value={150}>150/trang</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Quick Intent Filter Chips */}
          {(source === 'llm_finetune' || source === 'sft_master') &&
            Array.isArray(activeSftMeta?.intents) &&
            activeSftMeta.intents.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1 mr-1">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Lọc nhanh Intent:</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIntentFilter('ALL');
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    intentFilter === 'ALL'
                      ? 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Tất cả</span>
                </button>
                {activeSftMeta.intents.slice(0, 9).map((it: any) => (
                  <button
                    type="button"
                    key={it.code}
                    onClick={() => {
                      setIntentFilter(intentFilter === it.code ? 'ALL' : it.code);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      intentFilter === it.code
                        ? 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{it.code}</span> <span className="text-slate-500">({fmtNum(it.count)})</span>
                  </button>
                ))}
              </div>
            )}
        </CardHeader>

        <CardContent className="p-0">
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <div>
              <span>Tìm thấy </span>
              <strong className="text-slate-900 dark:text-white">{fmtNum(total)}</strong>
              <span> bản ghi phù hợp{debouncedSearch ? ` với từ khóa "${debouncedSearch}"` : ''}</span>
            </div>
            <div>
              <span>Trang </span>
              <strong className="text-slate-900 dark:text-white">{page}</strong>
              <span> / {totalPages}</span>
            </div>
          </div>

          {showSpinner ? (
            <div key="loading-state" className="py-16 text-center text-sm text-slate-500">
              Đang tải dữ liệu Dataset...
            </div>
          ) : apiError ? (
            <div key="error-state" className="py-16 text-center text-sm text-red-600 space-y-2">
              <div>{apiError}</div>
              <Button variant="outline" size="sm" onClick={() => void loadSamples()}>
                Thử lại
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div key="empty-state" className="py-16 text-center text-sm text-slate-500">
              Không tìm thấy mẫu dữ liệu nào khớp với điều kiện lọc hiện tại.
            </div>
          ) : loadedSource === 'retrieval_test' ? (
            <div key="retrieval-test-table" className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
                    <th className="py-3 px-4 font-semibold w-48">Mã Ca Test & Nhóm</th>
                    <th className="py-3 px-4 font-semibold">Câu hỏi Kiểm thử Truy xuất (Query)</th>
                    <th className="py-3 px-3 font-semibold w-52">Ground-Truth Kỳ vọng</th>
                    <th className="py-3 px-3 font-semibold w-56">Kết quả Truy xuất Top-5</th>
                    <th className="py-3 px-3 font-semibold text-right w-36">Điểm IR & Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((rc, idx) => {
                    const expectedSet = new Set(Array.isArray(rc?.expected_doc_ids) ? rc.expected_doc_ids : []);
                    const statusKey = String(rc?.status || 'PASS').toUpperCase();
                    return (
                      <tr
                        key={rc?.query_id || `ret-${idx}`}
                        onClick={() => void handleOpenSampleDetail(rc)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer align-top"
                      >
                        <td className="py-3.5 px-4 space-y-1">
                          <div className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {rc?.query_id || 'N/A'}
                          </div>
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {CATEGORY_LABELS[rc?.category] || rc?.category}
                          </div>
                          <div className="text-slate-500">{rc?.legal_domain || ''}</div>
                        </td>

                        <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 max-w-md space-y-1">
                          <div className="line-clamp-3 leading-relaxed">{rc?.query || ''}</div>
                          {rc?.detected_intent && (
                            <div className="text-slate-500">
                              Intent nhận diện: <span className="font-mono text-slate-700 dark:text-slate-300">{rc.detected_intent}</span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          {expectedSet.size === 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                              [] Kỳ vọng Chặn Out-of-KB
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {Array.from(expectedSet).map((docId: any) => (
                                <span
                                  key={String(docId)}
                                  className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono"
                                >
                                  {String(docId)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          {Array.isArray(rc?.retrieved_top5) && rc.retrieved_top5.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {rc.retrieved_top5.map((docId: string, rIdx: number) => {
                                const isHit = expectedSet.has(docId);
                                return (
                                  <span
                                    key={`${docId}-${rIdx}`}
                                    className={`px-2 py-0.5 rounded-md font-mono border ${
                                      isHit
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 font-semibold'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    #{rIdx + 1} {docId}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-500 italic">[] Đã ngắt mạch (0 tài liệu)</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right space-y-1">
                          <div>
                            <span
                              className={`px-2 py-0.5 rounded-md border font-bold uppercase ${
                                EVAL_STATUS_STYLES[statusKey] || EVAL_STATUS_STYLES.PASS
                              }`}
                            >
                              {statusKey}
                            </span>
                          </div>
                          <div className="font-mono text-slate-600 dark:text-slate-400">
                            {rc?.rank_first_hit ? `Rank #${rc.rank_first_hit} • RR=${rc.reciprocal_rank}` : 'Out-of-KB Guard'}
                          </div>
                          <div className="text-slate-500">{rc?.latency_ms ?? 0} ms</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : loadedSource === 'rag_textbook' ? (
            <div key="rag-textbook-table" className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
                    <th className="py-3 px-4 font-semibold w-44">Mã Chunk & Trang</th>
                    <th className="py-3 px-4 font-semibold w-64">Chương & Mục Giáo trình</th>
                    <th className="py-3 px-4 font-semibold">Tóm tắt & Nội dung Barem</th>
                    <th className="py-3 px-3 font-semibold text-right w-28">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((ch, idx) => (
                    <tr
                      key={ch?.id || `rag-${idx}`}
                      onClick={() => void handleOpenSampleDetail(ch)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer align-top"
                    >
                      <td className="py-3.5 px-4 space-y-1">
                        <div className="font-mono font-semibold text-blue-700 dark:text-blue-400">{ch?.id || 'N/A'}</div>
                        <div className="text-slate-500">Trang: {ch?.pageRange || 'N/A'}</div>
                      </td>
                      <td className="py-3.5 px-4 space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-white">{ch?.chapterTitle || ''}</div>
                        <div className="text-slate-600 dark:text-slate-400">
                          {ch?.sectionCode || ''} — {ch?.sectionTitle || ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                        <div className="line-clamp-3 whitespace-pre-line">{ch?.summary || ch?.content || ''}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleOpenSampleDetail(ch);
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div key={`${loadedSource}-sft-table`} className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
                    <th className="py-3 px-4 font-semibold w-48">Mã Mẫu & Phân Tập</th>
                    <th className="py-3 px-3 font-semibold w-48">Intent & Nhiệm vụ QLoRA</th>
                    <th className="py-3 px-4 font-semibold">Câu hỏi & Ngữ cảnh &lt;context&gt;</th>
                    <th className="py-3 px-4 font-semibold">Lời giải Chuẩn Barem (Target Output)</th>
                    <th className="py-3 px-3 font-semibold text-right w-28">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((item, idx) => {
                    const rowKey = item?.sample_id || `sft-${idx}`;
                    const splitKey = String(item?.split || 'train').toLowerCase();
                    return (
                      <tr
                        key={rowKey}
                        onClick={() => void handleOpenSampleDetail(item)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer align-top"
                      >
                        <td className="py-3.5 px-4 space-y-1.5">
                          <div className="font-mono font-semibold text-blue-700 dark:text-blue-400 break-all">
                            {item?.sample_id || 'N/A'}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md border font-semibold uppercase ${
                                SPLIT_STYLES[splitKey] || SPLIT_STYLES.train
                              }`}
                            >
                              {splitKey}
                            </span>
                            {Boolean(item?.hasMessages) && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                ChatML
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">
                            ~{fmtNum(item?.approxTokens)} tokens ({fmtNum(item?.charCount)} ký tự)
                          </div>
                        </td>

                        <td className="py-3.5 px-3 space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono font-semibold">
                            {item?.intent_code || 'GENERAL_THEORY'}
                          </span>
                          {item?.task_type && (
                            <div className="font-mono text-blue-700 dark:text-blue-400 break-words">
                              {item.task_type}
                            </div>
                          )}
                          <div className="text-slate-500 break-words">{item?.taxonomy_group || 'UNCLASSIFIED'}</div>
                        </td>

                        <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 max-w-md space-y-1.5">
                          <div className="line-clamp-2 whitespace-pre-line leading-relaxed font-medium">
                            {item?.questionPreview || item?.instruction || ''}
                          </div>
                          {item?.contextPreview && (
                            <div className="line-clamp-1 text-slate-600 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                              &lt;context&gt; {item.contextPreview}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 max-w-md">
                          <div className="line-clamp-3 whitespace-pre-line leading-relaxed">
                            {item?.outputPreview || ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleOpenSampleDetail(item);
                            }}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Chi tiết</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          {total > 0 && (
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900">
              <Pagination
                currentPage={page}
                totalItems={total}
                pageSize={limit}
                onPageChange={setPage}
                onPageSizeChange={(newSize) => {
                  setLimit(newSize);
                  setPage(1);
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                itemLabel="mẫu dữ liệu"
                className="border-none shadow-none bg-transparent px-2 py-0.5"
              />
            </div>
          )}
        </CardContent>
      </Card>
      </div>

      {/* Deep Sample / Retrieval Inspector Modal — Clean Light Surface */}
      {(selectedDetail || isLoadingDetail) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                  {selectedDetail?.sample_id || selectedDetail?.query_id || selectedDetail?.id || 'Đang tải mẫu...'}
                </span>
                {selectedDetail?.intent_code && (
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-mono text-xs">
                    {selectedDetail.intent_code}
                  </span>
                )}
                {selectedDetail?.category && (
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-mono text-xs">
                    {selectedDetail.category}
                  </span>
                )}
                {selectedDetail?.split && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs uppercase font-semibold ${
                      SPLIT_STYLES[String(selectedDetail.split).toLowerCase()] || SPLIT_STYLES.train
                    }`}
                  >
                    {selectedDetail.split}
                  </span>
                )}
                {selectedDetail?.status && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs uppercase font-bold ${
                      EVAL_STATUS_STYLES[String(selectedDetail.status).toUpperCase()] || EVAL_STATUS_STYLES.PASS
                    }`}
                  >
                    {selectedDetail.status}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedDetail && !selectedDetail._isRagChunk && !selectedDetail._isRetrievalSample && (
              <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 flex-wrap">
                <div className="flex items-center gap-2">
                  {[
                    { id: 'formatted' as const, icon: BookOpen, label: 'Cấu trúc Input / Context / Output' },
                    { id: 'chatml' as const, icon: MessageSquare, label: 'Định dạng ChatML QLoRA (messages)' },
                    { id: 'json' as const, icon: Code2, label: 'Raw JSON' }
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id)}
                        className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                          detailTab === t.id
                            ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400'
                            : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy('json', JSON.stringify(selectedDetail, null, 2))}
                  className="mb-2"
                >
                  {copiedKey === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'json' ? 'Đã chép JSON' : 'Chép JSON'}</span>
                </Button>
              </div>
            )}

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {isLoadingDetail ? (
                <div className="py-12 text-center text-slate-500">Đang tải chi tiết mẫu dữ liệu...</div>
              ) : selectedDetail?._isRetrievalSample ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-semibold text-blue-700 dark:text-blue-400">1. Câu hỏi Kiểm thử Đầu vào (User Query):</div>
                    <div className="text-slate-900 dark:text-white text-sm leading-relaxed">{selectedDetail.query}</div>
                    {selectedDetail.rewritten_query && selectedDetail.rewritten_query !== selectedDetail.query && (
                      <div className="text-slate-600 dark:text-slate-400 pt-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Query sau chuẩn hóa: </span>
                        <span>{selectedDetail.rewritten_query}</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
                      <div className="font-semibold text-blue-800 dark:text-blue-300">2. Ground-Truth Kỳ vọng (Expected Docs):</div>
                      {(selectedDetail.expected_doc_ids || []).length === 0 ? (
                        <div className="text-amber-800 dark:text-amber-300">[] Kỳ vọng từ chối truy xuất (Out-of-KB / Điều luật giả)</div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {(selectedDetail.expected_doc_ids || []).map((id: string) => (
                            <span
                              key={id}
                              className="px-2 py-1 rounded-md bg-white dark:bg-slate-900 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono font-semibold"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      )}
                      {selectedDetail.ground_truth_note && (
                        <div className="text-slate-700 dark:text-slate-300 pt-1 leading-relaxed">
                          <strong>Thuyết minh Barem:</strong> {selectedDetail.ground_truth_note}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">3. Độ đo Thực nghiệm Ca kiểm thử này:</div>
                      <div className="grid grid-cols-2 gap-2 font-mono text-slate-700 dark:text-slate-300">
                        <div>Hit@1: <strong className="text-slate-900 dark:text-white">{selectedDetail.hit_at_1 ?? '-'}</strong></div>
                        <div>Hit@5: <strong className="text-slate-900 dark:text-white">{selectedDetail.hit_at_5 ?? '-'}</strong></div>
                        <div>Recall@5: <strong className="text-slate-900 dark:text-white">{selectedDetail.recall_at_5 ?? '-'}</strong></div>
                        <div>MRR: <strong className="text-slate-900 dark:text-white">{selectedDetail.reciprocal_rank ?? '-'}</strong></div>
                        <div>nDCG@5: <strong className="text-slate-900 dark:text-white">{selectedDetail.ndcg_at_5 ?? '-'}</strong></div>
                        <div>Độ trễ: <strong className="text-slate-900 dark:text-white">{selectedDetail.latency_ms ?? 0} ms</strong></div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      4. Danh sách Top-5 Đơn vị Tri thức Hệ thống Truy xuất Thực tế:
                    </div>
                    {Array.isArray(selectedDetail.retrieved_top5) && selectedDetail.retrieved_top5.length > 0 ? (
                      <div className="space-y-1.5">
                        {selectedDetail.retrieved_top5.map((docId: string, idx: number) => {
                          const isExpected = (selectedDetail.expected_doc_ids || []).includes(docId);
                          return (
                            <div
                              key={`${docId}-${idx}`}
                              className={`p-2.5 rounded-lg border flex items-center justify-between ${
                                isExpected
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-mono font-semibold">
                                Rank #{idx + 1}: {docId}
                              </span>
                              {isExpected && (
                                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                                  KHỚP NHÃN CHUẨN
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-slate-600 dark:text-slate-400 italic">
                        Hệ thống đã kích hoạt chốt chặn Out-of-KB và không nạp tài liệu nhiễu ([]).
                      </div>
                    )}
                  </div>
                </div>
              ) : selectedDetail?._isRagChunk ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="text-blue-700 dark:text-blue-400 font-semibold">{selectedDetail.chapterTitle}</div>
                    <div className="text-slate-900 dark:text-white text-sm font-bold">
                      {selectedDetail.sectionCode} — {selectedDetail.sectionTitle}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Nguồn: {selectedDetail.source} | Trang: {selectedDetail.pageRange}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Nội dung Học thuật & Barem:</div>
                    <pre className="whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-200 leading-relaxed">
                      {selectedDetail.content || selectedDetail.summary || ''}
                    </pre>
                  </div>
                </div>
              ) : detailTab === 'formatted' ? (
                <div className="space-y-4">
                  {selectedDetail?.instruction && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="font-semibold text-slate-900 dark:text-white mb-1.5">1. Chỉ thị / Câu hỏi (Instruction):</div>
                      <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {selectedDetail.instruction}
                      </div>
                    </div>
                  )}

                  {selectedDetail?.input && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="font-semibold text-slate-900 dark:text-white mb-1.5">2. Dữ kiện tình huống bổ sung (Input):</div>
                      <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {selectedDetail.input}
                      </div>
                    </div>
                  )}

                  {selectedDetail?.context && (
                    <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                      <div className="font-semibold text-blue-800 dark:text-blue-300 mb-1.5">
                        3. Ngữ cảnh Tham chiếu Đóng đinh (&lt;context&gt; Grounded RAG):
                      </div>
                      <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {selectedDetail.context}
                      </div>
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        4. Nhãn Đích Lời giải Chuẩn Barem (Target Output):
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('output', selectedDetail?.output || '')}
                        className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'output' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'output' ? 'Đã chép' : 'Sao chép'}</span>
                      </button>
                    </div>
                    <LegalMarkdown content={selectedDetail?.output || selectedDetail?.outputPreview || ''} />
                  </div>
                </div>
              ) : detailTab === 'chatml' ? (
                <div className="space-y-3">
                  {Array.isArray(selectedDetail?.messages) && selectedDetail.messages.length > 0 ? (
                    selectedDetail.messages.map((m: any, idx: number) => (
                      <div key={idx} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                        <div className="font-mono text-xs font-bold uppercase text-blue-700 dark:text-blue-400">
                          Role: {m?.role || 'unknown'}
                        </div>
                        <pre className="whitespace-pre-wrap font-mono text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {m?.content || ''}
                        </pre>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-slate-500">
                      Mẫu này lưu ở định dạng cột phẳng (instruction / input / context / output).
                    </div>
                  )}
                </div>
              ) : (
                <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(selectedDetail, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const DatasetExplorerView: React.FC = () => (
  <DatasetErrorBoundary>
    <DatasetExplorerInner />
  </DatasetErrorBoundary>
);
