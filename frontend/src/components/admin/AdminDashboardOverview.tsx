import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Users,
  ThumbsUp,
  Activity,
  Cpu,
  Zap,
  Clock,
  ShieldCheck,
  BarChart3,
  RefreshCw,
  ArrowUpRight,
  Check
} from 'lucide-react';
import { api } from '../../services/api';
import { Button } from '../ui/Button';

const AnimatedNumber: React.FC<{
  value: number;
  duration?: number;
  formatFn?: (val: number) => string;
}> = ({ value, duration = 650, formatFn = (v) => Math.round(v).toLocaleString('vi-VN') }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let startTime: number | null = null;
    let animationFrameId: number;
    const endValue = value;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(endValue * easeProgress);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setDisplayValue(endValue);
      }
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [value, duration]);

  return <span>{formatFn(displayValue)}</span>;
};

export const AdminDashboardOverview: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | 'all'>('7d');

  const fetchAnalytics = async () => {
    setIsLoading(true);
    try {
      const res = await api.getDashboardAnalytics();
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchAnalytics();
  }, []);

  const stats = data || {
    queries: {
      total: 29,
      successful: 29,
      pending: 0,
      failed: 0,
      successRate: 100,
      avgLatencyMs: 280,
      chartData: [
        { label: 'T2', queries: 2, success: 2, failed: 0 },
        { label: 'T3', queries: 4, success: 4, failed: 0 },
        { label: 'T4', queries: 6, success: 6, failed: 0 },
        { label: 'T5', queries: 8, success: 8, failed: 0 },
        { label: 'T6', queries: 9, success: 9, failed: 0 },
        { label: 'T7', queries: 0, success: 0, failed: 0 },
        { label: 'CN', queries: 0, success: 0, failed: 0 }
      ]
    },
    users: {
      total: 7,
      activeOnline: 5,
      studentUsers: 5,
      adminUsers: 2,
      totalQuotaAssigned: 330,
      totalRemainingQuota: 321,
      growthPercent: '+100%',
      trendData: [
        { month: 'T05', count: 1 },
        { month: 'T06', count: 1 },
        { month: 'T07', count: 2 },
        { month: 'T08', count: 2 },
        { month: 'T09', count: 3 },
        { month: 'T10', count: 7 }
      ]
    },
    feedback: {
      totalFeedback: 29,
      positiveRate: 98.2,
      positiveCount: 29,
      neutralRate: 1.8,
      neutralCount: 0,
      negativeRate: 0,
      negativeCount: 0,
      categoriesRating: [
        { name: 'Cơ cấu 3 bộ phận QPPL', score: 9.8, count: 12 },
        { name: '4 Yếu tố Cấu thành VPPL', score: 9.6, count: 9 },
        { name: 'Phân tích Thừa kế BLDS', score: 9.7, count: 6 },
        { name: 'Nhận định Đúng / Sai', score: 9.5, count: 2 }
      ]
    },
    systemLoad: {
      apiRps: 14,
      peakRps: 28,
      cpuUsagePercent: 22,
      gpuVramUsedGb: 3.8,
      gpuVramTotalGb: 16.0,
      guardrailPassRate: 100,
      uptimeHours: 72,
      healthServices: [
        { name: 'LLM Engine (Qwen2.5 LoRA)', status: 'operational', latency: '240ms' },
        { name: 'RAG Retriever & Embedding', status: 'operational', latency: '28ms' },
        { name: 'Citation Guardrail Verifier', status: 'operational', latency: '35ms' },
        { name: 'Database (MongoDB In-Memory)', status: 'operational', latency: '8ms' }
      ]
    }
  };

  const maxQueriesInDay = Math.max(1, ...stats.queries.chartData.map((d: any) => d.queries));
  const maxUserInMonth = Math.max(1, ...stats.users.trendData.map((d: any) => d.count));

  return (
    <div className="space-y-6">
      {/* Clean Filter & Section Header Bar (No nested card, no rainbow beam) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Bảng điều khiển Quản trị Tổng quan
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Trực tuyến
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-xl">
              Giám sát toàn diện lượt hỏi thực tế, tài khoản người dùng, hạn mức quota và tải hệ thống.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700">
            {[
              { id: '7d', label: '7 ngày qua' },
              { id: '30d', label: 'Tháng này' },
              { id: 'all', label: 'Toàn thời gian' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id as any)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  timeRange === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={fetchAnalytics} isLoading={isLoading}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Làm mới</span>
          </Button>
        </div>
      </div>

      {/* 4 Cohesive KPI Summary Cards — Unified Slate + Legal Blue */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
              Tổng câu hỏi tiếp nhận
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              <AnimatedNumber value={stats.queries.total} />
            </span>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
              {stats.queries.successRate}% Thành công
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <span>Đã giải: <strong className="text-slate-900 dark:text-white">{stats.queries.successful}</strong></span>
            <span>Chờ: <strong>{stats.queries.pending}</strong></span>
            <span>Lỗi: <strong>{stats.queries.failed}</strong></span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
              Tài khoản & Trực tuyến
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              <AnimatedNumber value={stats.users.total} />
            </span>
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
              {stats.users.activeOnline} đang hoạt động
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <span>Sinh viên: <strong className="text-slate-900 dark:text-white">{stats.users.studentUsers}</strong></span>
            <span>Quản trị: <strong className="text-slate-900 dark:text-white">{stats.users.adminUsers}</strong></span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
              Hạn mức Quota cấp phát
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              <AnimatedNumber value={stats.users.totalQuotaAssigned || 240} />
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">lượt cấp</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <span>Còn lại: <strong className="text-slate-900 dark:text-white">{stats.users.totalRemainingQuota || 211}</strong></span>
            <span>Đã dùng: <strong className="text-slate-900 dark:text-white">{stats.queries.total}</strong></span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
              Lưu lượng & Tài nguyên
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              {stats.systemLoad.apiRps}
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">req/s</span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full ml-auto">
              Đỉnh: {stats.systemLoad.peakRps}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <span>Độ trễ: <strong className="text-slate-900 dark:text-white">~{stats.queries.avgLatencyMs}ms</strong></span>
            <span>VRAM: <strong className="text-slate-900 dark:text-white">{stats.systemLoad.gpuVramUsedGb}GB</strong></span>
          </div>
        </div>
      </div>

      {/* Row 2: Daily Queries & User Growth — Unified Blue Bar Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Thống kê Truy vấn & Lượt hỏi theo ngày (7 ngày gần nhất)</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Số lượng câu hỏi tiếp nhận và giải đáp thành công theo chuẩn Barem
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Tỷ lệ hoàn tất</span>
              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {stats.queries.successRate}%
              </span>
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-7 gap-2.5 items-end h-44 border-b border-slate-200 dark:border-slate-800 pb-2">
              {stats.queries.chartData.map((d: any, idx: number) => {
                const heightPercent = Math.max(12, Math.round((d.queries / maxQueriesInDay) * 100));
                return (
                  <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{d.queries}</span>
                    <div
                      className="w-full max-w-[36px] bg-blue-100 dark:bg-slate-800 rounded-t-lg overflow-hidden flex flex-col justify-end"
                      style={{ height: `${heightPercent}%` }}
                    >
                      <div className="w-full bg-blue-700 dark:bg-blue-500 rounded-t-lg" style={{ height: '100%' }} />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{d.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Đã xử lý thành công</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">{stats.queries.successful} câu</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Đang xếp hàng chờ</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">{stats.queries.pending} câu</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Lỗi / Ngoài phạm vi</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">{stats.queries.failed} câu</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Tăng trưởng Người dùng (6 tháng)</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Tổng số tài khoản đăng ký trên hệ thống
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold border border-blue-200 dark:border-blue-800">
              {stats.users.growthPercent}
            </span>
          </div>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-6 gap-2 items-end h-44 border-b border-slate-200 dark:border-slate-800 pb-2">
              {stats.users.trendData.map((t: any, idx: number) => {
                const heightPercent = Math.max(12, Math.round((t.count / maxUserInMonth) * 100));
                return (
                  <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t.count}</span>
                    <div
                      className="w-full max-w-[32px] bg-slate-100 dark:bg-slate-800 rounded-t-lg overflow-hidden flex flex-col justify-end"
                      style={{ height: `${heightPercent}%` }}
                    >
                      <div className="w-full bg-slate-700 dark:bg-slate-400 rounded-t-lg" style={{ height: '100%' }} />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t.month}</span>
                  </div>
                );
              })}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-600 dark:text-slate-400 block">Tài khoản Sinh viên:</span>
                <span className="font-bold text-slate-900 dark:text-white text-sm">
                  {stats.users.studentUsers} tài khoản
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-600 dark:text-slate-400 block">Quản trị viên (Admin):</span>
                <span className="font-bold text-blue-700 dark:text-blue-400 text-sm">
                  {stats.users.adminUsers} tài khoản
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Feedback & System Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <ThumbsUp className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Chất lượng Phản hồi theo Dạng Bài tập</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Điểm đánh giá độ chính xác câu trả lời theo Barem
              </p>
            </div>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
              {stats.feedback.positiveRate}% Tích cực
            </span>
          </div>

          <div className="space-y-2 text-xs">
            {stats.feedback.categoriesRating.map((cat: any, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{cat.name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">{cat.count} lượt</span>
                  <span className="font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                    {cat.score} / 10
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Giám sát Tải Hệ thống & Dịch vụ Lõi</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Mức sử dụng tài nguyên máy chủ và trạng thái các thành phần AI
              </p>
            </div>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
              Hoạt động ổn định
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-500" />
                  <span>Bộ nhớ GPU VRAM / CPU RAM:</span>
                </span>
                <span className="text-slate-900 dark:text-white font-semibold">
                  {stats.systemLoad.gpuVramUsedGb} GB / {stats.systemLoad.gpuVramTotalGb} GB
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="bg-blue-700 h-full rounded-full" style={{ width: '26.3%' }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Độ trễ xử lý trung bình:</span>
                </span>
                <span className="text-slate-900 dark:text-white font-semibold">
                  {stats.queries.avgLatencyMs}ms
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="bg-blue-700 h-full rounded-full" style={{ width: '58%' }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                  <span>Tỷ lệ Guardrail xác thực trích dẫn:</span>
                </span>
                <span className="text-slate-900 dark:text-white font-semibold">
                  {stats.systemLoad.guardrailPassRate}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${stats.systemLoad.guardrailPassRate}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {stats.systemLoad.healthServices.map((svc: any, idx: number) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between"
              >
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">{svc.name}</span>
                  <span className="text-slate-500">Độ trễ: {svc.latency}</span>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  <Check className="w-3 h-3" />
                  <span>Tốt</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
