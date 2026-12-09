import React, { useState, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/common/Header';
import { HomePage } from './components/home/HomePage';
import { StudyMode } from './components/student/StudyMode';
import { AuthModal } from './components/auth/AuthModal';
import {
  AdminTabId,
  MainTabId,
  navigateToRoute,
  updateDocumentTitle,
  useUrlLocation
} from './utils/urlRouter';

// Code Splitting / Lazy Loading cho các module nặng
const LawSearchMode = lazy(() => import('./components/student/LawSearchMode').then(m => ({ default: m.LawSearchMode })));
const AiReviewMode = lazy(() => import('./components/student/AiReviewMode').then(m => ({ default: m.AiReviewMode })));
const CouncilBenchmark = lazy(() => import('./components/council/CouncilBenchmark').then(m => ({ default: m.CouncilBenchmark })));
const AdminHub = lazy(() => import('./components/admin/AdminHub').then(m => ({ default: m.AdminHub })));

const MainContent: React.FC = () => {
  const { role, isAuthenticated, isLoading } = useAuth();
  const { mainTab: currentTab, adminTab } = useUrlLocation();
  const [pendingRoute, setPendingRoute] = useState<{ mainTab: MainTabId; adminTab?: AdminTabId } | null>(null);
  const [initialChatQuery, setInitialChatQuery] = useState<string>('');
  const [initialReviewContent, setInitialReviewContent] = useState<string>('');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');

  // Quản lý trạng thái giao diện Sáng / Tối toàn hệ thống (Mặc định Sáng rõ ràng)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('vlaw_theme_v2');
    if (saved) return saved === 'dark';
    return false;
  });

  const handleToggleDarkMode = (dark: boolean) => {
    setIsDarkMode(dark);
    if (dark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('vlaw_theme_v2', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('vlaw_theme_v2', 'light');
    }
  };

  React.useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const handleOpenAuth = (mode?: 'login' | 'register') => {
    setAuthInitialTab(mode || 'login');
    setIsAuthOpen(true);
  };

  const handleTabChange = (targetTab: string) => {
    const nextTab = targetTab as MainTabId;
    // Chức năng cần đăng nhập: Hỏi đáp, Rà soát, Hội đồng, Quản trị
    if (!isAuthenticated && (nextTab === 'study' || nextTab === 'review' || nextTab === 'council' || nextTab === 'admin')) {
      setPendingRoute({ mainTab: nextTab, adminTab: nextTab === 'admin' ? 'dashboard' : undefined });
      handleOpenAuth('login');
      return;
    }
    // Chức năng chỉ dành cho Admin
    if ((nextTab === 'council' || nextTab === 'admin') && role !== 'admin') {
      handleOpenAuth('login');
      return;
    }
    navigateToRoute(nextTab, {
      adminTab: nextTab === 'admin' ? adminTab || 'dashboard' : undefined,
      query: nextTab === 'laws' ? { page: 1 } : undefined
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartChatFromHome = (query?: string) => {
    if (!isAuthenticated) {
      if (query) setInitialChatQuery(query);
      setPendingRoute({ mainTab: 'study' });
      handleOpenAuth('login');
      return;
    }
    if (query) {
      setInitialChatQuery(query);
    }
    navigateToRoute('study');
  };

  const handleStartReviewWithContent = (text: string) => {
    if (!isAuthenticated) {
      setInitialReviewContent(text);
      setPendingRoute({ mainTab: 'review' });
      handleOpenAuth('login');
      return;
    }
    setInitialReviewContent(text);
    navigateToRoute('review');
  };

  // Khi đăng nhập thành công mà trước đó bấm vào route cần đăng nhập -> chuyển tới route đó
  React.useEffect(() => {
    if (!isLoading && isAuthenticated && pendingRoute) {
      const canAccess =
        (pendingRoute.mainTab !== 'admin' && pendingRoute.mainTab !== 'council') || role === 'admin';
      if (canAccess) {
        navigateToRoute(pendingRoute.mainTab, { adminTab: pendingRoute.adminTab });
      }
      setPendingRoute(null);
    }
  }, [isLoading, isAuthenticated, role, pendingRoute]);

  // Bảo vệ URL khi chưa đăng nhập hoặc đăng xuất (chỉ chạy sau khi Auth khởi tạo xong để F5 giữ nguyên URL)
  React.useEffect(() => {
    if (isLoading) return;
    updateDocumentTitle(currentTab, adminTab);

    if (!isAuthenticated) {
      if (currentTab !== 'home' && currentTab !== 'laws') {
        setPendingRoute({ mainTab: currentTab, adminTab });
        navigateToRoute('home', { replace: true });
        setIsAuthOpen(true);
      }
      setInitialChatQuery('');
      setInitialReviewContent('');
    } else if (role !== 'admin' && (currentTab === 'council' || currentTab === 'admin')) {
      navigateToRoute('home', { replace: true });
    }
  }, [isLoading, isAuthenticated, role, currentTab, adminTab]);

  // Đang tải phiên làm việc
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-rose-600 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-semibold text-slate-600">Đang khởi tạo hệ thống...</span>
        </div>
      </div>
    );
  }

  // Phân quyền bảo vệ các tab:
  // 1. Chưa đăng nhập: chỉ được ở 'home' hoặc 'laws'. Mọi tab khác đều bị out về 'home'
  // 2. Không phải admin: 'council' và 'admin' đều bị out về 'home'
  let safeTab: 'home' | 'study' | 'laws' | 'review' | 'council' | 'admin' = currentTab;
  if (!isAuthenticated && (currentTab === 'study' || currentTab === 'review' || currentTab === 'council' || currentTab === 'admin')) {
    safeTab = 'home';
  } else if (isAuthenticated && role !== 'admin' && (currentTab === 'council' || currentTab === 'admin')) {
    safeTab = 'home';
  }

  // Đồng bộ giao diện Sáng / Tối xuyên suốt mọi trang (bao gồm cả Quản trị & Hội đồng)
  const isDarkTab = isDarkMode;

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isDarkTab ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      } selection:bg-blue-600/20 selection:text-blue-900 transition-colors duration-200`}
    >
      {safeTab !== 'home' && (
        <Header
          currentTab={safeTab}
          onTabChange={handleTabChange}
          onOpenAuth={handleOpenAuth}
          onSelectQuery={handleStartChatFromHome}
          isDarkMode={isDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
        />
      )}

      <main className={`flex-1 ${safeTab === 'study' || safeTab === 'home' ? 'pb-0' : 'pb-16'}`}>
        {safeTab === 'home' && (
          <HomePage
            onStartChat={handleStartChatFromHome}
            onOpenAuth={handleOpenAuth}
            onTabChange={handleTabChange}
            isDarkMode={isDarkMode}
            onToggleTheme={() => handleToggleDarkMode(!isDarkMode)}
          />
        )}
        {safeTab === 'study' && (
          <StudyMode
            initialQuery={initialChatQuery}
            onClearInitialQuery={() => setInitialChatQuery('')}
            onOpenAuth={handleOpenAuth}
            isDarkMode={isDarkMode}
          />
        )}
        {safeTab === 'laws' && (
          <Suspense fallback={
            <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-3">
              <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm">Đang tải kho văn bản pháp luật...</span>
            </div>
          }>
            <LawSearchMode
              onAskAi={handleStartChatFromHome}
              onReviewAi={handleStartReviewWithContent}
              isDarkMode={isDarkMode}
            />
          </Suspense>
        )}
        {safeTab === 'review' && (
          <Suspense fallback={
            <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-3">
              <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm">Đang tải công cụ AI Rà soát...</span>
            </div>
          }>
            <AiReviewMode
              initialContent={initialReviewContent}
              onAskAi={handleStartChatFromHome}
              onOpenAuth={handleOpenAuth}
              isDarkMode={isDarkMode}
            />
          </Suspense>
        )}
        {safeTab === 'council' && (
          <Suspense fallback={
            <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-3">
              <div className="w-8 h-8 border-3 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm">Đang tải Hội đồng thẩm định...</span>
            </div>
          }>
            <CouncilBenchmark />
          </Suspense>
        )}
        {safeTab === 'admin' && (
          <Suspense fallback={
            <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-3">
              <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm">Đang tải trung tâm Quản trị...</span>
            </div>
          }>
            <AdminHub />
          </Suspense>
        )}
      </main>

      {safeTab !== 'study' && safeTab !== 'home' && (
        <footer className={`border-t py-8 text-center text-xs no-print transition-colors ${
          isDarkTab
            ? 'border-slate-800 bg-[#0f172a] text-slate-400'
            : 'border-slate-200 bg-white text-slate-500'
        }`}>
          <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className={`font-bold ${isDarkTab ? 'text-white' : 'text-slate-800'}`}>Chatbot Hỗ TrỢ Pháp Luật Đại Cương</span>
              <span className="text-indigo-500">•</span>
              <span className={isDarkTab ? 'text-slate-300' : 'text-slate-600'}>Trợ lý Pháp Luật</span>
            </div>
            <div className={`text-[11px] ${isDarkTab ? 'text-slate-400' : 'text-slate-500'}`}>
              Hệ thống hỗ trợ sinh viên tra cứu và giải đề thi môn Pháp luật đại cương chuẩn Giáo trình Bộ GD&ĐT
            </div>
          </div>
        </footer>
      )}

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        initialTab={authInitialTab}
        isDarkMode={isDarkMode}
      />
    </div>
  );
};

import { ToastProvider } from './components/ui/Toast';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <MainContent />
      </ToastProvider>
    </AuthProvider>
  );
}
