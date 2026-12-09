import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  Globe,
  Settings,
  Database,
  Cpu,
  Shield,
  RefreshCw,
  ShieldAlert,
  FileSpreadsheet
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { api } from '../../services/api';
import { User, LawArticle, TextbookPrinciple } from '../../types';
import { AdminDashboardOverview } from './AdminDashboardOverview';
import { UserManagementView } from './UserManagementView';
import { KnowledgeCrawlManagementView } from './KnowledgeCrawlManagementView';
import { SystemSettingsServicesView } from './SystemSettingsServicesView';
import { LawKnowledgeBaseView } from './LawKnowledgeBaseView';
import { DatasetExplorerView } from './DatasetExplorerView';
import { AdminTabId, navigateToRoute, useUrlLocation } from '../../utils/urlRouter';

export const AdminHub: React.FC = () => {
  const { role, isAuthenticated } = useAuth();
  const { adminTab: activeTab } = useUrlLocation();

  const handleSelectAdminTab = (nextTab: AdminTabId) => {
    const defaultQuery =
      nextTab === 'users' || nextTab === 'dataset' || nextTab === 'knowledge' || nextTab === 'laws'
        ? { page: 1 }
        : undefined;
    navigateToRoute('admin', { adminTab: nextTab, query: defaultQuery });
  };
  const [, setUsers] = useState<User[]>([]);
  const [laws, setLaws] = useState<LawArticle[]>([]);
  const [, setPrinciples] = useState<TextbookPrinciple[]>([]);
  const [pipelineData, setPipelineData] = useState<any>(null);
  const [lawSearch] = useState('');
  const [lawCodeFilter] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMsg] = useState('');

  if (!isAuthenticated || role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto my-16 p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm text-slate-900 dark:text-slate-100">
        <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-center justify-center mx-auto mb-4 text-red-600">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold mb-2">Yêu cầu quyền Quản trị viên (Admin)</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Khu vực này chỉ dành cho quản trị viên hệ thống. Vui lòng đăng nhập bằng tài khoản được cấp quyền để truy cập.
        </p>
      </div>
    );
  }

  const loadData = async () => {
    setIsLoading(true);
    try {
      if (activeTab === 'users') {
        const res = await api.getUsers();
        if (res.success) setUsers(res.users);
      } else if (activeTab === 'laws') {
        const [lawRes, prinRes] = await Promise.all([
          api.getLaws(lawSearch, lawCodeFilter),
          api.getPrinciples()
        ]);
        if (lawRes.success) setLaws(lawRes.articles);
        if (prinRes.success) setPrinciples(prinRes.principles);
      } else if (activeTab === 'pipeline') {
        const res = await api.getPipelineStatus();
        if (res.success) setPipelineData(res.pipeline);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    api.getLaws().then((res) => {
      if (res.success && res.articles) setLaws(res.articles);
    });
  }, []);

  useEffect(() => {
    void loadData();
  }, [activeTab, lawCodeFilter]);

  const navTabs = [
    { id: 'dashboard', label: 'Tổng quan Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'Quản lý Người dùng & Hạn mức', icon: Users },
    { id: 'dataset', label: 'Kho Dataset AI (Fine-tune & Retrieval)', icon: FileSpreadsheet },
    { id: 'knowledge', label: 'Quản lý Tri thức & Thu thập', icon: Globe },
    { id: 'settings', label: 'Cấu hình Hệ thống & Dịch vụ', icon: Settings },
    { id: 'laws', label: `Kho Dữ liệu Luật (${laws.length || 116})`, icon: Database },
    { id: 'pipeline', label: 'Giám sát Pipeline & Model', icon: Cpu }
  ] as const;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Clean Authoritative Light Header Card */}
      <div className="rounded-2xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              <Shield className="w-3.5 h-3.5" />
              <span>Trung tâm Quản trị Hệ thống (Admin Hub)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Quản trị Người dùng, Kho Dataset AI & Giám sát Hệ thống
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Theo dõi số liệu thực tế từ cơ sở dữ liệu, kiểm định bộ dữ liệu huấn luyện & truy xuất và điều phối tài nguyên.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            isLoading={isLoading}
            className="gap-2 shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Làm mới dữ liệu</span>
          </Button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm">
          {feedbackMsg}
        </div>
      )}

      {/* Clean Minimal Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 text-sm overflow-x-auto gap-1 bg-white dark:bg-slate-900 px-3 pt-2 rounded-t-2xl border-x border-t">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectAdminTab(tab.id)}
              className={`flex items-center gap-2 pb-3 pt-2 px-3.5 font-semibold transition-colors shrink-0 cursor-pointer border-b-2 ${
                isActive
                  ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400'
                  : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboard' && <AdminDashboardOverview />}
      {activeTab === 'users' && <UserManagementView />}
      {activeTab === 'dataset' && <DatasetExplorerView />}
      {activeTab === 'knowledge' && <KnowledgeCrawlManagementView />}
      {activeTab === 'settings' && <SystemSettingsServicesView />}
      {activeTab === 'laws' && <LawKnowledgeBaseView />}

      {activeTab === 'pipeline' && pipelineData && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-700" />
                <span>Trạng thái Pipeline Thu thập Dữ liệu (Crawler)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Trạng thái crawler:</span>
                <Badge variant="success">{pipelineData.crawler.status}</Badge>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Số điều luật đã chỉ mục:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {pipelineData.crawler.totalLawsIndexed} điều
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600 dark:text-slate-400">Nguồn pháp lý:</span>
                <span className="text-right">{pipelineData.crawler.sources.join(', ')}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Cpu className="w-4 h-4 text-blue-700" />
                <span>Trạng thái Mô hình & Checkpoint Huấn luyện</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Base LLM:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{pipelineData.training.baseModel}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Checkpoint LoRA Adapter:</span>
                <Badge variant="default">{pipelineData.training.fineTunedCheckpoint}</Badge>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">Số mẫu SFT Barem:</span>
                <span className="font-semibold text-blue-700 dark:text-blue-400">
                  {pipelineData.training.datasetSamples} mẫu
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-600 dark:text-slate-400">Định dạng nén phục vụ:</span>
                <span className="font-medium">{pipelineData.training.quantization}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
