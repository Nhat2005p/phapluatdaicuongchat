import { useEffect, useState, useCallback } from 'react';

export type MainTabId = 'home' | 'study' | 'laws' | 'review' | 'council' | 'admin';
export type AdminTabId =
  | 'dashboard'
  | 'users'
  | 'dataset'
  | 'knowledge'
  | 'settings'
  | 'laws'
  | 'pipeline';

const MAIN_TAB_TO_PATH: Record<Exclude<MainTabId, 'admin'>, string> = {
  home: '/',
  study: '/hoi-dap',
  laws: '/tra-cuu',
  review: '/ra-soat',
  council: '/hoi-dong'
};

const ADMIN_TAB_TO_PATH: Record<AdminTabId, string> = {
  dashboard: '/quan-tri',
  users: '/quan-tri/nguoi-dung',
  dataset: '/quan-tri/dataset',
  knowledge: '/quan-tri/tri-thuc',
  settings: '/quan-tri/cau-hinh',
  laws: '/quan-tri/kho-luat',
  pipeline: '/quan-tri/pipeline'
};

const ROUTE_TITLES: Record<MainTabId, string> = {
  home: 'VLAW — Trợ lý Pháp luật Đại cương Chuẩn Barem Bộ GD&ĐT',
  study: 'Hỏi đáp & Giải đề Barem — VLAW',
  laws: 'Tra cứu Điều luật & Văn bản Quy phạm — VLAW',
  review: 'Rà soát Văn bản & Hợp đồng Pháp lý — VLAW',
  council: 'Hội đồng Thẩm định Barem 4 Tầng — VLAW',
  admin: 'Trung tâm Quản trị Hệ thống — VLAW'
};

const ADMIN_TITLES: Record<AdminTabId, string> = {
  dashboard: 'Tổng quan Quản trị — VLAW Admin',
  users: 'Quản lý Người dùng & Hạn mức — VLAW Admin',
  dataset: 'Kho Dataset AI (Fine-tune & Retrieval) — VLAW Admin',
  knowledge: 'Quản lý Tri thức & Vector DB — VLAW Admin',
  settings: 'Cấu hình Hệ thống & Dịch vụ — VLAW Admin',
  laws: 'Kho Dữ liệu Luật & Nguyên lý — VLAW Admin',
  pipeline: 'Giám sát Pipeline & Model — VLAW Admin'
};

const URL_CHANGE_EVENT = 'vlaw:urlchange';

export function notifyUrlChange(): void {
  window.dispatchEvent(new Event(URL_CHANGE_EVENT));
}

export function parsePathname(pathname: string): {
  mainTab: MainTabId;
  adminTab: AdminTabId;
} {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';

  if (clean === '/' || clean === '/trang-chu' || clean === '/home') {
    return { mainTab: 'home', adminTab: 'dashboard' };
  }
  if (clean === '/hoi-dap' || clean === '/study' || clean === '/chat') {
    return { mainTab: 'study', adminTab: 'dashboard' };
  }
  if (clean === '/tra-cuu' || clean === '/laws' || clean === '/van-ban') {
    return { mainTab: 'laws', adminTab: 'dashboard' };
  }
  if (clean === '/ra-soat' || clean === '/review') {
    return { mainTab: 'review', adminTab: 'dashboard' };
  }
  if (clean === '/hoi-dong' || clean === '/council' || clean === '/benchmark') {
    return { mainTab: 'council', adminTab: 'dashboard' };
  }

  if (clean.startsWith('/quan-tri') || clean.startsWith('/admin')) {
    const sub = clean.replace(/^\/(quan-tri|admin)\/?/, '');
    switch (sub) {
      case 'nguoi-dung':
      case 'users':
        return { mainTab: 'admin', adminTab: 'users' };
      case 'dataset':
      case 'datasets':
        return { mainTab: 'admin', adminTab: 'dataset' };
      case 'tri-thuc':
      case 'knowledge':
      case 'vector-db':
        return { mainTab: 'admin', adminTab: 'knowledge' };
      case 'cau-hinh':
      case 'settings':
        return { mainTab: 'admin', adminTab: 'settings' };
      case 'kho-luat':
      case 'laws':
        return { mainTab: 'admin', adminTab: 'laws' };
      case 'pipeline':
        return { mainTab: 'admin', adminTab: 'pipeline' };
      case '':
      case 'tong-quan':
      case 'dashboard':
      default:
        return { mainTab: 'admin', adminTab: 'dashboard' };
    }
  }

  return { mainTab: 'home', adminTab: 'dashboard' };
}

export function buildRoutePath(mainTab: MainTabId, adminTab: AdminTabId = 'dashboard'): string {
  if (mainTab === 'admin') {
    return ADMIN_TAB_TO_PATH[adminTab] || '/quan-tri';
  }
  return MAIN_TAB_TO_PATH[mainTab] || '/';
}

export function navigateToRoute(
  mainTab: MainTabId,
  options?: {
    adminTab?: AdminTabId;
    query?: Record<string, string | number | undefined | null>;
    replace?: boolean;
  }
): void {
  const adminTab = options?.adminTab ?? parsePathname(window.location.pathname).adminTab;
  const targetPath = buildRoutePath(mainTab, adminTab);
  const searchParams = new URLSearchParams();

  if (options?.query) {
    Object.entries(options.query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== '') {
        searchParams.set(k, String(v));
      }
    });
  }

  const qs = searchParams.toString();
  const nextUrl = qs ? `${targetPath}?${qs}` : targetPath;
  const currentUrl = `${window.location.pathname}${window.location.search}`;

  if (nextUrl !== currentUrl) {
    if (options?.replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
    notifyUrlChange();
  }

  updateDocumentTitle(mainTab, adminTab);
}

export function updateUrlQueryParams(
  updates: Record<string, string | number | undefined | null>,
  options?: { replace?: boolean }
): void {
  const params = new URLSearchParams(window.location.search);

  Object.entries(updates).forEach(([key, val]) => {
    const shouldOmitDefaultPage = key === 'page' && (val === 1 || val === '1');
    if (
      val === undefined ||
      val === null ||
      String(val).trim() === '' ||
      val === 'ALL' ||
      val === 'all' ||
      shouldOmitDefaultPage
    ) {
      params.delete(key);
    } else {
      params.set(key, String(val));
    }
  });

  // Always show ?page=1 explicitly if user specifically navigated or keep clean?
  // Wait: the user specifically wants to SEE pagination in the URL (e.g. ?page=1 or ?page=2)!
  // Let's keep `page` visible whenever `updates.page` is explicitly passed!
  if (updates.page !== undefined && updates.page !== null) {
    params.set('page', String(updates.page));
  }

  const qs = params.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  const currentUrl = `${window.location.pathname}${window.location.search}`;

  if (nextUrl !== currentUrl) {
    if (options?.replace) {
      window.history.replaceState({}, '', nextUrl);
    } else {
      window.history.pushState({}, '', nextUrl);
    }
    notifyUrlChange();
  }

  const { mainTab, adminTab } = parsePathname(window.location.pathname);
  updateDocumentTitle(mainTab, adminTab);
}

export function getUrlParam(key: string): string | null {
  return new URLSearchParams(window.location.search).get(key);
}

export function getUrlIntParam(key: string, fallback: number): number {
  const raw = getUrlParam(key);
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function updateDocumentTitle(mainTab: MainTabId, adminTab: AdminTabId = 'dashboard'): void {
  const baseTitle = mainTab === 'admin' ? ADMIN_TITLES[adminTab] : ROUTE_TITLES[mainTab];
  const pageParam = getUrlIntParam('page', 1);
  document.title = pageParam > 1 ? `${baseTitle} (Trang ${pageParam})` : baseTitle;
}

export function useUrlLocation(): {
  pathname: string;
  search: string;
  mainTab: MainTabId;
  adminTab: AdminTabId;
} {
  const readSnapshot = useCallback(() => {
    const pathname = window.location.pathname;
    const search = window.location.search;
    const { mainTab, adminTab } = parsePathname(pathname);
    return { pathname, search, mainTab, adminTab };
  }, []);

  const [snapshot, setSnapshot] = useState(readSnapshot);

  useEffect(() => {
    const handleSync = () => {
      setSnapshot(readSnapshot());
    };
    window.addEventListener('popstate', handleSync);
    window.addEventListener(URL_CHANGE_EVENT, handleSync);
    return () => {
      window.removeEventListener('popstate', handleSync);
      window.removeEventListener(URL_CHANGE_EVENT, handleSync);
    };
  }, [readSnapshot]);

  return snapshot;
}
