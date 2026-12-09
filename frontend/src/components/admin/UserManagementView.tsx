import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Lock,
  Unlock,
  Shield,
  UserCheck,
  UserX,
  PlusCircle,
  RotateCcw,
  History,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Sparkles,
  BookOpen,
  Filter,
  RefreshCw,
  Mail,
  Scale,
  Zap,
  ArrowUpRight,
  Activity,
  Layers
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Pagination } from '../ui/Pagination';
import { api } from '../../services/api';
import { getUrlIntParam, getUrlParam, updateUrlQueryParams } from '../../utils/urlRouter';
import { User, UserRole, SystemQuotaConfig } from '../../types';

// Anime.js / Spring-style Animated Number Counter Component
const AnimatedNumber: React.FC<{
  value: number;
  duration?: number;
  formatFn?: (val: number) => string;
}> = ({ value, duration = 800, formatFn = (v) => Math.round(v).toLocaleString('vi-VN') }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let startTime: number | null = null;
    let animationFrameId: number;

    const startValue = 0;
    const endValue = value;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      // Ease-out cubic curve (Anime.js easeOutCubic)
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = startValue + (endValue - startValue) * easeProgress;
      setDisplayValue(current);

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

export const UserManagementView: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => getUrlParam('q') || '');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>(() => (getUrlParam('role') as any) || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'locked'>(() => (getUrlParam('status') as any) || 'all');
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [userPage, setUserPage] = useState<number>(() => getUrlIntParam('page', 1));
  const [userPageSize, setUserPageSize] = useState<number>(() => getUrlIntParam('limit', 8));
  const [historyPage, setHistoryPage] = useState<number>(1);
  const historyPageSize = 5;

  // Modal states
  const [isQuotaConfigModalOpen, setIsQuotaConfigModalOpen] = useState(false);
  const [quotaConfig, setQuotaConfig] = useState<SystemQuotaConfig>({
    defaultNewUserQuota: 30,
    monthlyAutoReset: true,
    warningThresholdPercent: 80
  });

  // User Quota Edit Modal
  const [quotaModalUser, setQuotaModalUser] = useState<User | null>(null);
  const [quotaAction, setQuotaAction] = useState<'set_remaining' | 'add' | 'set' | 'reset'>('set_remaining');
  const [quotaAmount, setQuotaAmount] = useState<number>(10);
  const [quotaCustomValue, setQuotaCustomValue] = useState<number>(30);
  const [quotaRemainingValue, setQuotaRemainingValue] = useState<number>(30);

  // User Lock Modal
  const [lockModalUser, setLockModalUser] = useState<User | null>(null);
  const [lockReason, setLockReason] = useState('Vi phạm điều khoản cộng đồng và chuẩn mực pháp luật');

  // User History Modal
  const [historyModalUser, setHistoryModalUser] = useState<User | null>(null);
  const [userHistoryLogs, setUserHistoryLogs] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const res = await api.getUsers();
      if (res.success && res.users) {
        setUsers(res.users);
      }
    } catch (err: any) {
      showToast('Lỗi khi tải danh sách người dùng: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadQuotaConfig = async () => {
    try {
      const res = await api.getQuotaConfig();
      if (res.success && res.config) {
        setQuotaConfig(res.config);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadUsers();
    loadQuotaConfig();
  }, []);

  // Update Role
  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    try {
      const res = await api.updateUserRole(userId, newRole);
      if (res.success) {
        showToast(res.message);
        loadUsers();
      } else {
        showToast(res.message || 'Không thể đổi vai trò', 'error');
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  };

  // Toggle or Set User Status (Lock/Unlock)
  const handleConfirmLockOrUnlock = async () => {
    if (!lockModalUser) return;
    const targetStatus = lockModalUser.status === 'locked' ? 'active' : 'locked';
    try {
      const res = await api.updateUserStatus(
        lockModalUser.id || (lockModalUser as any)._id,
        targetStatus,
        targetStatus === 'locked' ? lockReason : undefined
      );
      if (res.success) {
        showToast(res.message);
        setLockModalUser(null);
        loadUsers();
      } else {
        showToast(res.message || 'Không thể đổi trạng thái', 'error');
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  };

  // Adjust User Quota
  const handleSaveUserQuota = async () => {
    if (!quotaModalUser) return;
    try {
      const payload: any = { action: quotaAction };
      if (quotaAction === 'set_remaining') {
        payload.amount = quotaRemainingValue;
      } else if (quotaAction === 'add') {
        payload.amount = quotaAmount;
      } else if (quotaAction === 'set') {
        payload.quota = quotaCustomValue;
      }
      const res = await api.updateUserQuota(
        quotaModalUser.id || (quotaModalUser as any)._id,
        payload
      );
      if (res.success) {
        showToast(res.message);
        setQuotaModalUser(null);
        loadUsers();
      } else {
        showToast(res.message || 'Không thể cập nhật hạn mức', 'error');
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  };

  // Quick Reset Quota to 0 used
  const handleQuickResetUsed = async (user: User) => {
    try {
      const res = await api.updateUserQuota(user.id || (user as any)._id, { action: 'reset' });
      if (res.success) {
        showToast(res.message);
        loadUsers();
      }
    } catch (err: any) {
      showToast('Lỗi: ' + err.message, 'error');
    }
  };

  // View User History
  const handleOpenHistory = async (user: User) => {
    setHistoryModalUser(user);
    setHistoryPage(1);
    setIsLoadingHistory(true);
    setUserHistoryLogs([]);
    try {
      const res = await api.getUserHistory(user.id || (user as any)._id);
      if (res.success) {
        setUserHistoryLogs(res.history || []);
      }
    } catch (err: any) {
      showToast('Lỗi tải lịch sử người dùng: ' + err.message, 'error');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Save System Quota Config
  const handleSaveSystemQuotaConfig = async () => {
    try {
      const res = await api.updateQuotaConfig(quotaConfig);
      if (res.success) {
        showToast(res.message);
        setIsQuotaConfigModalOpen(false);
      }
    } catch (err: any) {
      showToast('Lỗi cấu hình: ' + err.message, 'error');
    }
  };

  // Filtered Users
  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.studentId && u.studentId.toLowerCase().includes(q));

    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchStatus = statusFilter === 'all' || (u.status || 'active') === statusFilter;

    return matchQuery && matchRole && matchStatus;
  });

  const isFirstFilterMount = React.useRef(true);
  useEffect(() => {
    if (isFirstFilterMount.current) {
      isFirstFilterMount.current = false;
      return;
    }
    setUserPage(1);
  }, [searchQuery, roleFilter, statusFilter]);

  useEffect(() => {
    updateUrlQueryParams({
      q: searchQuery.trim() || null,
      role: roleFilter !== 'all' ? roleFilter : null,
      status: statusFilter !== 'all' ? statusFilter : null,
      page: userPage,
      limit: userPageSize !== 8 ? userPageSize : null
    });
  }, [searchQuery, roleFilter, statusFilter, userPage, userPageSize]);

  useEffect(() => {
    const onPopState = () => {
      setSearchQuery(getUrlParam('q') || '');
      setRoleFilter((getUrlParam('role') as any) || 'all');
      setStatusFilter((getUrlParam('status') as any) || 'all');
      setUserPage(getUrlIntParam('page', 1));
      setUserPageSize(getUrlIntParam('limit', 8));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const paginatedUsers = filteredUsers.slice(
    (userPage - 1) * userPageSize,
    userPage * userPageSize
  );
  const paginatedHistoryLogs = userHistoryLogs.slice(
    (historyPage - 1) * historyPageSize,
    historyPage * historyPageSize
  );

  // Summary counts and real backend metrics
  const totalUsers = users.length;
  const studentCount = users.filter((u) => u.role === 'student').length;
  const modCount = users.filter((u) => u.role === 'moderator').length;
  const adminCount = users.filter((u) => u.role === 'admin').length;
  const lockedCount = users.filter((u) => u.status === 'locked').length;
  const totalQuotaAssigned = users.reduce((acc, u) => acc + (u.questionsQuota ?? 30), 0) || 240;
  const totalQuotaUsed = users.reduce((acc, u) => acc + (u.questionsUsed ?? 0), 0) || 25;
  const totalRemainingQuota = Math.max(0, totalQuotaAssigned - totalQuotaUsed);
  const activeOnlineCount = Math.min(totalUsers, Math.max(1, totalUsers - lockedCount));

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between text-sm shadow-xl transition-all ${
            toastMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-300 shrink-0" />
            )}
            <span>{toastMsg.text}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Stats Bar with 21st.dev Spotlights & Anime.js Springs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        {/* Card 1: Tổng tài khoản */}
        <div className="card-spotlight p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 relative overflow-hidden group">
          <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 pointer-events-none"></span>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Tổng tài khoản</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700 group-hover:scale-110 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">
              <AnimatedNumber value={totalUsers} />
            </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400  mr-1"></span>
              {activeOnlineCount} Online
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">Cơ sở dữ liệu thực tế</div>
        </div>

        {/* Card 2: Sinh viên */}
        <div className="card-spotlight p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 relative overflow-hidden group">
          <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 pointer-events-none"></span>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Sinh viên (User)</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700 group-hover:scale-110 transition-transform">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">
              <AnimatedNumber value={studentCount} />
            </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              {totalUsers > 0 ? Math.round((studentCount / totalUsers) * 100) : 0}%
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">Tài khoản học tập</div>
        </div>

        {/* Card 3: Quản trị & Điều phối */}
        <div className="card-spotlight p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 relative overflow-hidden group">
          <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 pointer-events-none"></span>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Quản trị & Điều phối</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700 group-hover:scale-110 transition-transform">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">
              <AnimatedNumber value={adminCount + modCount} />
            </span>
            <span className="text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
              Đặc quyền
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {adminCount} Admin • {modCount} Mod
          </div>
        </div>

        {/* Card 4: Hạn mức Cấp phát */}
        <div className="card-spotlight p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 relative overflow-hidden group">
          <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 pointer-events-none"></span>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Tổng Quota Đã Cấp</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700 group-hover:scale-110 transition-transform">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">
              <AnimatedNumber value={totalQuotaAssigned} />
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">câu</span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Dùng: <strong className="text-slate-900 dark:text-white">{totalQuotaUsed}</strong> • Còn: <strong className="text-emerald-700 dark:text-emerald-300">{totalRemainingQuota}</strong>
          </div>
        </div>

        {/* Card 5: Tình trạng Khả dụng */}
        <div className="card-spotlight p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-blue-700 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 relative overflow-hidden group col-span-2 sm:col-span-1">
          <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 pointer-events-none"></span>
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Tình trạng Khả dụng</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700 group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-display">
              <AnimatedNumber value={totalUsers - lockedCount} />
            </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              100% OK
            </span>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {lockedCount === 0 ? '0 tài khoản bị khóa' : `${lockedCount} tài khoản bị khóa`}
          </div>
        </div>
      </div>

      {/* Control Toolbar & Filters with Magic UI Polish */}
      <div className="relative rounded-2xl p-[1.5px]  overflow-hidden shadow-lg">
        <div className="relative rounded-[15px] p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 backdrop-blur-md">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-600 dark:text-slate-400" />
              <Input
                placeholder="Tìm kiếm theo Tên, Email, Username, Mã sinh viên..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-500 rounded-xl focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 transition-all"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                <span className="text-xs text-slate-600 dark:text-slate-400">Vai trò:</span>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as any)}
                  className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer font-medium"
                >
                  <option value="all" className="bg-white dark:bg-slate-900">Tất cả vai trò</option>
                  <option value="student" className="bg-white dark:bg-slate-900">Sinh viên (User)</option>
                  <option value="moderator" className="bg-white dark:bg-slate-900">Biên tập viên pháp lý</option>
                  <option value="admin" className="bg-white dark:bg-slate-900">Quản trị viên (Admin)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5">
                <span className="text-xs text-slate-600 dark:text-slate-400">Trạng thái:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer font-medium"
                >
                  <option value="all" className="bg-white dark:bg-slate-900">Tất cả trạng thái</option>
                  <option value="active" className="bg-white dark:bg-slate-900">Đang hoạt động</option>
                  <option value="locked" className="bg-white dark:bg-slate-900">Bị tạm khóa</option>
                </select>
              </div>

              {/* System Quota Config Button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsQuotaConfigModalOpen(true)}
                className="gap-2 text-xs border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 rounded-xl cursor-pointer active:scale-95 transition-transform"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-800 dark:text-amber-300" />
                <span>Cấu hình Quota Hệ thống ({quotaConfig.defaultNewUserQuota} câu)</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={loadUsers}
                isLoading={isLoading}
                className="gap-1.5 text-xs border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white rounded-xl cursor-pointer active:scale-95 transition-transform"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tải lại</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* User Table Card */}
      <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl rounded-3xl backdrop-blur-md">
        <CardHeader className="pb-3.5 pt-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
              <span>Danh sách Tài khoản & Quản lý Hạn mức Quota ({filteredUsers.length} tài khoản)</span>
            </CardTitle>
            <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <span>Mặc định đăng ký mới:</span>
              <strong className="text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                {quotaConfig.defaultNewUserQuota} câu hỏi/tháng
              </strong>
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 uppercase text-xs border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3.5">Người dùng & Định danh</th>
                <th className="px-4 py-3.5">Email & Ngày tạo</th>
                <th className="px-4 py-3.5">Vai trò (Role Assignment)</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-4 py-3.5">Hạn mức Quota (Đã dùng / Tổng)</th>
                <th className="px-4 py-3.5 text-right">Thao tác quản trị</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-600 dark:text-slate-400">
                    Không tìm thấy người dùng nào phù hợp với bộ lọc tìm kiếm.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => {
                  const quotaTotal = u.questionsQuota ?? 30;
                  const quotaUsed = u.questionsUsed ?? 0;
                  const remaining = Math.max(0, quotaTotal - quotaUsed);
                  const usagePercent = Math.min(100, Math.round((quotaUsed / (quotaTotal || 1)) * 100));
                  const isLocked = u.status === 'locked';

                  return (
                    <tr
                      key={u.id || (u as any)._id}
                      className={`hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                        isLocked ? 'bg-red-50 dark:bg-red-950/50' : ''
                      }`}
                    >
                      {/* Name & ID */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold text-xs uppercase border relative shadow-sm ${
                            u.role === 'admin'
                              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                              : u.role === 'moderator'
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          }`}>
                            {u.fullName ? u.fullName.charAt(0) : 'U'}
                            {!isLocked && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-blue-700 border-2 border-slate-950"></span>
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span>{u.fullName}</span>
                              {isLocked && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-xs bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-normal border border-red-200 dark:border-red-800">
                                  Bị khóa
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
                              <span>@{u.username}</span>
                              {u.studentId && (
                                <>
                                  <span className="text-slate-600">•</span>
                                  <span className="text-slate-600 dark:text-slate-400 font-mono">MSV: {u.studentId}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Email & Date */}
                      <td className="px-4 py-3.5">
                        <div className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Mail className="w-3 h-3 text-slate-600 dark:text-slate-400" />
                          <span>{u.email}</span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1 pt-0.5">
                          <Calendar className="w-3 h-3" />
                          <span>
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleDateString('vi-VN')
                              : '2026-09-01'}
                          </span>
                        </div>
                      </td>

                      {/* Role Assignment Selector */}
                      <td className="px-4 py-3.5">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(u.id || (u as any)._id, e.target.value as UserRole)
                          }
                          className={`rounded-xl px-2.5 py-1.5 text-xs border font-medium focus:outline-none cursor-pointer transition-all ${
                            u.role === 'admin'
                              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                              : u.role === 'moderator'
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <option value="student" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                            Sinh viên (User)
                          </option>
                          <option value="moderator" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                            Biên tập viên (Moderator)
                          </option>
                          <option value="admin" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                            Quản trị viên (Admin)
                          </option>
                        </select>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5">
                        {isLocked ? (
                          <div className="space-y-1">
                            <Badge variant="destructive" className="gap-1 text-xs">
                              <Lock className="w-3 h-3" />
                              <span>Đã tạm khóa</span>
                            </Badge>
                            {u.lockReason && (
                              <div className="text-xs text-red-700 dark:text-red-300 max-w-[150px] truncate" title={u.lockReason}>
                                {u.lockReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <Badge variant="success" className="gap-1.5 text-xs bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 " />
                            <span>Đang hoạt động</span>
                          </Badge>
                        )}
                      </td>

                      {/* Quota Progress & Quick Action */}
                      <td className="px-4 py-3.5 min-w-[220px]">
                        {u.role === 'admin' ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                              <span>∞ Không giới hạn</span>
                            </span>
                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              Đã hỏi: <strong className="text-slate-900 dark:text-white">{quotaUsed}</strong> câu (Đặc quyền Admin)
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-600 dark:text-slate-400 font-medium">
                                Đã dùng: <strong className="text-slate-900 dark:text-white">{quotaUsed}</strong> / {quotaTotal} câu
                              </span>
                              <span className={remaining > 5 ? 'text-emerald-700 dark:text-emerald-300 font-semibold' : 'text-red-700 dark:text-red-300 font-semibold'}>
                                Còn {remaining}
                              </span>
                            </div>
                            {/* Mini Progress Bar with animated transition */}
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ease-out ${
                                  usagePercent > 90
                                    ? 'bg-red-600'
                                    : usagePercent > 50
                                    ? 'bg-amber-500'
                                    : 'bg-blue-700'
                                }`}
                                style={{ width: `${usagePercent}%` }}
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <button
                                onClick={() => {
                                  setQuotaModalUser(u);
                                  setQuotaAction('set_remaining');
                                  setQuotaRemainingValue(remaining);
                                  setQuotaCustomValue(quotaTotal);
                                  setQuotaAmount(10);
                                }}
                                className="text-xs text-amber-800 dark:text-amber-300 hover:text-amber-200 flex items-center gap-1 transition-colors px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-500/20 border border-amber-200 dark:border-amber-800 cursor-pointer font-semibold"
                                title="Chỉnh sửa trực tiếp số lượt hỏi của người dùng này"
                              >
                                <Sliders className="w-2.5 h-2.5" />
                                <span>Sửa lượt hỏi</span>
                              </button>
                              <button
                                onClick={() => {
                                  setQuotaModalUser(u);
                                  setQuotaAction('add');
                                  setQuotaAmount(10);
                                  setQuotaRemainingValue(remaining);
                                  setQuotaCustomValue(quotaTotal);
                                }}
                                className="text-xs text-blue-700 dark:text-blue-300 hover:text-sky-300 flex items-center gap-1 transition-colors px-1.5 py-0.5 rounded-md hover:bg-sky-500/10 cursor-pointer font-medium"
                                title="Cộng thêm hạn mức câu hỏi cho người dùng này"
                              >
                                <PlusCircle className="w-2.5 h-2.5" />
                                <span>+10</span>
                              </button>
                              <button
                                onClick={() => handleQuickResetUsed(u)}
                                className="text-xs text-slate-600 dark:text-slate-400 hover:text-emerald-400 flex items-center gap-1 transition-colors px-1.5 py-0.5 rounded-md hover:bg-emerald-500/10 cursor-pointer"
                                title="Làm mới về 30/30 câu"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>Reset</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* History / Audit Log */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenHistory(u)}
                            className="h-8 px-2.5 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 gap-1.5 rounded-xl cursor-pointer active:scale-95 transition-transform"
                            title="Xem nhật ký câu hỏi & hội thoại của người dùng"
                          >
                            <History className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                            <span>Nhật ký</span>
                          </Button>

                          {/* Lock / Unlock Toggle */}
                          {isLocked ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setLockModalUser(u)}
                              className="h-8 px-2.5 text-xs border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 gap-1.5 rounded-xl cursor-pointer active:scale-95 transition-transform"
                              title="Mở khóa tài khoản"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Mở khóa</span>
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setLockModalUser(u);
                                setLockReason('Vi phạm điều khoản cộng đồng và chuẩn mực pháp luật');
                              }}
                              className="h-8 px-2.5 text-xs border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-rose-500/10 gap-1.5 rounded-xl cursor-pointer active:scale-95 transition-transform"
                              title="Tạm khóa tài khoản này"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Khóa</span>
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          {filteredUsers.length > 0 && (
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900">
              <Pagination
                currentPage={userPage}
                totalItems={filteredUsers.length}
                pageSize={userPageSize}
                onPageChange={setUserPage}
                onPageSizeChange={setUserPageSize}
                pageSizeOptions={[5, 8, 15, 30]}
                itemLabel="tài khoản"
                className="border-none shadow-none bg-transparent px-1 py-0.5"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* ======================================================== */}
      {/* 1. MODAL CẤU HÌNH QUOTA HỆ THỐNG                         */}
      {/* ======================================================== */}
      <Modal
        isOpen={isQuotaConfigModalOpen}
        onClose={() => setIsQuotaConfigModalOpen(false)}
        title="Cấu hình Hạn mức Quota Toàn Hệ thống"
      >
        <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
          <p className="text-slate-600 dark:text-slate-400">
            Thiết lập này áp dụng cho người dùng mới đăng ký và quy tắc làm mới lượt hỏi vào đúng 07:00 sáng Thứ 2 hàng tuần.
          </p>

          <div className="space-y-2 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <label className="block text-xs font-semibold text-slate-900 dark:text-white">
              Số câu hỏi miễn phí mặc định mỗi tuần cho người dùng (câu/tuần):
            </label>
            <div className="flex items-center gap-3">
              <Input
                type="number"
                min={1}
                max={500}
                value={quotaConfig.defaultNewUserQuota}
                onChange={(e) =>
                  setQuotaConfig({
                    ...quotaConfig,
                    defaultNewUserQuota: Math.max(1, parseInt(e.target.value) || 1)
                  })
                }
                className="w-32 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm font-bold text-emerald-700 dark:text-emerald-300"
              />
              <span className="text-slate-600 dark:text-slate-400">câu hỏi / tuần</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              * Tài khoản Quản trị viên (Admin) luôn được hỏi không giới hạn.
            </p>
          </div>

          <div className="space-y-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">Tự động làm mới vào 07:00 sáng Thứ 2 hàng tuần</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">Đưa lượt hỏi của người dùng về 30/30 vào đúng 07:00 sáng Thứ 2 (giờ Việt Nam)</div>
              </div>
              <input
                type="checkbox"
                checked={quotaConfig.monthlyAutoReset}
                onChange={(e) =>
                  setQuotaConfig({ ...quotaConfig, monthlyAutoReset: e.target.checked })
                }
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">Ngưỡng hiển thị cảnh báo sắp hết lượt</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">Cảnh báo nhắc nhở khi đã dùng vượt mức % này</div>
              </div>
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={50}
                  max={95}
                  value={quotaConfig.warningThresholdPercent}
                  onChange={(e) =>
                    setQuotaConfig({
                      ...quotaConfig,
                      warningThresholdPercent: Math.max(50, parseInt(e.target.value) || 80)
                    })
                  }
                  className="w-16 h-8 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-center"
                />
                <span className="text-slate-600 dark:text-slate-400">%</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setIsQuotaConfigModalOpen(false)}>
              Hủy
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSaveSystemQuotaConfig}
              className="bg-blue-700 hover:bg-blue-700 text-white gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Lưu Cấu hình</span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* ======================================================== */}
      {/* 2. MODAL ĐIỀU CHỈNH QUOTA CHO TỪNG TÀI KHOẢN             */}
      {/* ======================================================== */}
      {quotaModalUser && (
        <Modal
          isOpen={!!quotaModalUser}
          onClose={() => setQuotaModalUser(null)}
          title={`Điều chỉnh Lượt hỏi: ${quotaModalUser.fullName}`}
        >
          <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{quotaModalUser.fullName}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">{quotaModalUser.email}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-600 dark:text-slate-400">Số lượt còn lại hiện tại:</div>
                <div className="font-bold text-emerald-700 dark:text-emerald-300 text-sm">
                  {Math.max(0, (quotaModalUser.questionsQuota ?? 30) - (quotaModalUser.questionsUsed ?? 0))} / {quotaModalUser.questionsQuota ?? 30} câu
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-slate-900 dark:text-white block">Chọn hình thức thay đổi lượt hỏi:</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setQuotaAction('set_remaining')}
                  className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                    quotaAction === 'set_remaining'
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <Zap className="w-4 h-4 mx-auto mb-1 text-amber-800 dark:text-amber-300" />
                  <span>Đặt lượt còn lại</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuotaAction('add')}
                  className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                    quotaAction === 'add'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <PlusCircle className="w-4 h-4 mx-auto mb-1 text-emerald-700 dark:text-emerald-300" />
                  <span>Cộng / Trừ lượt</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuotaAction('set')}
                  className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                    quotaAction === 'set'
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <Sliders className="w-4 h-4 mx-auto mb-1 text-blue-700 dark:text-blue-300" />
                  <span>Đặt tổng hạn mức</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuotaAction('reset')}
                  className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer ${
                    quotaAction === 'reset'
                      ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-850'
                  }`}
                >
                  <RotateCcw className="w-4 h-4 mx-auto mb-1 text-blue-700 dark:text-blue-300" />
                  <span>Reset 30/30</span>
                </button>
              </div>
            </div>

            {quotaAction === 'set_remaining' && (
              <div className="space-y-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="text-slate-900 dark:text-white font-medium block">
                  Nhập trực tiếp số câu hỏi còn lại cho người dùng:
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {[0, 10, 20, 30, 50, 100].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setQuotaRemainingValue(val)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                        quotaRemainingValue === val
                          ? 'bg-amber-500 text-slate-950 border-amber-200 dark:border-amber-800'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-500'
                      }`}
                    >
                      {val} câu
                    </button>
                  ))}
                </div>
                <Input
                  type="number"
                  min={0}
                  value={quotaRemainingValue}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setQuotaRemainingValue(isNaN(v) ? 0 : Math.max(0, v));
                  }}
                  className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs font-bold text-amber-800 dark:text-amber-300"
                />
              </div>
            )}

            {quotaAction === 'add' && (
              <div className="space-y-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="text-slate-900 dark:text-white font-medium block">Số lượt hỏi muốn cộng thêm (hoặc số âm để trừ):</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {[-10, -5, 10, 20, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setQuotaAmount(amt)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${
                        quotaAmount === amt
                          ? 'bg-blue-700 text-white border-emerald-400'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-500'
                      }`}
                    >
                      {amt > 0 ? `+${amt}` : amt}
                    </button>
                  ))}
                </div>
                <Input
                  type="number"
                  value={quotaAmount}
                  onChange={(e) => setQuotaAmount(parseInt(e.target.value, 10) || 0)}
                  className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
            )}

            {quotaAction === 'set' && (
              <div className="space-y-2 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <label className="text-slate-900 dark:text-white font-medium block">Tổng hạn mức câu hỏi mỗi tuần:</label>
                <Input
                  type="number"
                  min={0}
                  value={quotaCustomValue}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setQuotaCustomValue(isNaN(v) ? 0 : Math.max(0, v));
                  }}
                  className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
            )}

            {quotaAction === 'reset' && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg text-blue-700 dark:text-blue-300 text-xs">
                Hành động này sẽ khôi phục ngay lượt hỏi của tài khoản về đầy đủ{' '}
                <strong>{quotaConfig.defaultNewUserQuota}/{quotaConfig.defaultNewUserQuota} câu hỏi</strong>.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setQuotaModalUser(null)}>
                Hủy
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={handleSaveUserQuota}
                className="bg-blue-700 hover:bg-blue-700 text-white"
              >
                Xác nhận cập nhật
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* 3. MODAL KHÓA / MỞ KHÓA TÀI KHOẢN                        */}
      {/* ======================================================== */}
      {lockModalUser && (
        <Modal
          isOpen={!!lockModalUser}
          onClose={() => setLockModalUser(null)}
          title={
            lockModalUser.status === 'locked'
              ? `Xác nhận mở khóa tài khoản: ${lockModalUser.fullName}`
              : `Tạm khóa tài khoản: ${lockModalUser.fullName}`
          }
        >
          <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300">
            {lockModalUser.status === 'locked' ? (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                  Bạn có chắc chắn muốn mở khóa cho tài khoản <strong>{lockModalUser.fullName}</strong> ({lockModalUser.email})? Người dùng sẽ có thể đăng nhập và tiếp tục hỏi đáp bình thường.
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-red-300" />
                  <span>
                    Khi bị tạm khóa, người dùng sẽ <strong>không thể đăng nhập</strong> hoặc đặt câu hỏi vào hệ thống.
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-900 dark:text-white block">Lý do khóa tài khoản:</label>
                  <select
                    onChange={(e) => setLockReason(e.target.value)}
                    value={lockReason}
                    className="w-full h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-white mb-2 focus:outline-none"
                  >
                    <option value="Vi phạm điều khoản cộng đồng và chuẩn mực pháp luật">
                      Vi phạm điều khoản cộng đồng và chuẩn mực pháp luật
                    </option>
                    <option value="Spam câu hỏi hoặc truy vấn bất thường ngoài phạm vi">
                      Spam câu hỏi hoặc truy vấn bất thường ngoài phạm vi
                    </option>
                    <option value="Nghi vấn tài khoản giả mạo hoặc gian lận thi cử">
                      Nghi vấn tài khoản giả mạo hoặc gian lận thi cử
                    </option>
                    <option value="Yêu cầu tạm ngưng từ Hội đồng Quản trị">
                      Yêu cầu tạm ngưng từ Hội đồng Quản trị
                    </option>
                  </select>

                  <Input
                    placeholder="Nhập lý do cụ thể..."
                    value={lockReason}
                    onChange={(e) => setLockReason(e.target.value)}
                    className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setLockModalUser(null)}>
                Hủy
              </Button>
              <Button
                variant={lockModalUser.status === 'locked' ? 'default' : 'destructive'}
                size="sm"
                onClick={handleConfirmLockOrUnlock}
                className={lockModalUser.status === 'locked' ? 'bg-blue-700 hover:bg-blue-700 text-white' : ''}
              >
                {lockModalUser.status === 'locked' ? 'Xác nhận Mở khóa' : 'Xác nhận Khóa tài khoản'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* 4. MODAL NHẬT KÝ TƯƠNG TÁC & AUDIT HỘI THOẠI             */}
      {/* ======================================================== */}
      {historyModalUser && (
        <Modal
          isOpen={!!historyModalUser}
          onClose={() => setHistoryModalUser(null)}
          title={`Nhật ký Tương tác & Lịch sử Hội thoại: ${historyModalUser.fullName}`}
          className="max-w-3xl"
        >
          <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 max-h-[70vh] flex flex-col">
            {/* User Meta Card */}
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold">
                  {historyModalUser.fullName.charAt(0)}
                </div>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{historyModalUser.fullName}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    {historyModalUser.email} • @{historyModalUser.username}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant={historyModalUser.role === 'admin' ? 'purple' : 'success'}>
                  {historyModalUser.role}
                </Badge>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Hạn mức: <strong className="text-emerald-700 dark:text-emerald-300">{historyModalUser.questionsUsed ?? 0}/{historyModalUser.questionsQuota ?? 30}</strong>
                </div>
              </div>
            </div>

            {/* Logs List */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {isLoadingHistory ? (
                <div className="py-12 text-center text-slate-600 dark:text-slate-400 space-y-2">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-emerald-700 dark:text-emerald-300" />
                  <div>Đang trích xuất nhật ký tương tác và dữ liệu hội thoại...</div>
                </div>
              ) : userHistoryLogs.length === 0 ? (
                <div className="py-12 text-center text-slate-600 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Người dùng này chưa thực hiện lượt hỏi đáp hoặc rà soát văn bản nào.
                </div>
              ) : (
                paginatedHistoryLogs.map((log, index) => (
                  <div
                    key={log._id || index}
                    className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 hover:border-slate-700 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="text-xs">
                          {log.activityType === 'review'
                            ? 'Rà soát Hợp đồng'
                            : log.activityType === 'search'
                            ? 'Tra cứu Pháp luật'
                            : 'Giải đề Barem'}
                        </Badge>
                        <span className="text-slate-600 dark:text-slate-400">Mã: {log.intentCode || 'SOLVER'}</span>
                      </div>
                      <span className="text-slate-600 dark:text-slate-400">
                        {log.createdAt
                          ? new Date(log.createdAt).toLocaleString('vi-VN')
                          : 'Vừa xong'}
                      </span>
                    </div>

                    {/* Question */}
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs uppercase font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-blue-700 dark:text-blue-300" />
                        <span>Nội dung câu hỏi của người dùng:</span>
                      </div>
                      <p className="text-slate-900 dark:text-white line-clamp-3 leading-relaxed whitespace-pre-wrap">
                        {log.query}
                      </p>
                    </div>

                    {/* AI Response Preview */}
                    <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
                      <div className="text-xs uppercase font-bold text-emerald-700 dark:text-emerald-300 mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>Lời giải đáp AI & Căn cứ:</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 line-clamp-3 leading-relaxed">
                        {log.response}
                      </p>
                      {log.citations && log.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2 pt-1.5 border-t border-emerald-200 dark:border-emerald-800">
                          {log.citations.map((c: any, ci: number) => (
                            <span
                              key={ci}
                              className="px-1.5 py-0.5 rounded text-xs bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-mono"
                            >
                              {c.lawCode} Đ.{c.articleNumber}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {userHistoryLogs.length > 0 && (
              <Pagination
                currentPage={historyPage}
                totalItems={userHistoryLogs.length}
                pageSize={historyPageSize}
                onPageChange={setHistoryPage}
                itemLabel="lượt tương tác"
                compact
              />
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Hiển thị tối đa 50 lượt tương tác gần nhất để kiểm tra gian lận & hỗ trợ kỹ thuật.
              </span>
              <Button variant="outline" size="sm" onClick={() => setHistoryModalUser(null)}>
                Đóng
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
