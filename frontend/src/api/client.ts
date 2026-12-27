import {
  AdminDashboardData,
  AuthUser,
  DayLedgerData,
  ExpenseIconType,
  MemberCounts,
  MemberDetailData,
  MemberItem,
  MemberRequestItem,
  MemberStatus,
  MonthlyAccountsData,
  PaymentMethod,
  PaymentMode,
  PlanType,
  StaffHomeData,
  StaffMemberItem,
} from '../types/gym';

import { getTodayIstIso } from '../utils/format';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const ACCESS_KEY = 'kanna-gym-access-token';
const REFRESH_KEY = 'kanna-gym-refresh-token';
const USER_KEY = 'kanna-gym-cached-user';
const CACHE_PREFIX = 'kanna-gym-cache:';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

export function getCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function setTokens(accessToken: string | null, refreshToken: string | null): void {
  try {
    if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
    else localStorage.removeItem(ACCESS_KEY);

    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    else localStorage.removeItem(REFRESH_KEY);
  } catch {
    // ignore storage errors
  }
}

export function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function clearAllCache(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(CACHE_PREFIX) || k === USER_KEY)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function isNetworkError(err: unknown): boolean {
  const e = err as { status?: number; name?: string; message?: string };
  if (e?.status && e.status >= 400 && e.status < 500) return false;
  if (e?.name === 'AbortError') return true;
  if (!navigator.onLine) return true;
  return e?.name === 'TypeError' || /failed to fetch|network|timeout|load failed/i.test(e?.message || '');
}

let lastRefreshAt = 0;
let refreshInFlight: Promise<'ok' | 'auth_failed' | 'offline'> | null = null;

async function tryRefreshTokens(): Promise<'ok' | 'auth_failed' | 'offline'> {
  // If another request JUST refreshed tokens in the last 3 seconds, reuse them!
  if (Date.now() - lastRefreshAt < 3000 && getAccessToken()) {
    return 'ok';
  }
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return 'auth_failed';

    try {
      const res = await fetchWithTimeout(
        `${API_BASE}/auth/refresh`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        },
        20000
      );

      // ONLY clear tokens if server explicitly rejects refresh token (401/403)!
      if (res.status === 401 || res.status === 403) {
        setTokens(null, null);
        setCachedUser(null);
        return 'auth_failed';
      }
      if (!res.ok) return 'offline';

      const json = await res.json().catch(() => null);
      if (!json?.success) return 'offline';

      setTokens(json.data.accessToken, json.data.refreshToken);
      if (json.data.user) setCachedUser(json.data.user);
      lastRefreshAt = Date.now();
      return 'ok';
    } catch {
      // Network/offline error -> DO NOT log user out!
      return 'offline';
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true,
  attempt = 0
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    // Allow generous timeout for Render Free cold starts, retry once on transient failure
    res = await fetchWithTimeout(`${API_BASE}${path}`, { ...options, headers }, isGet ? 25000 : 30000);
  } catch (err) {
    if (isGet && attempt < 1 && navigator.onLine) {
      await sleep(1500);
      return request<T>(path, options, allowRetry, attempt + 1);
    }
    const netErr = new Error(
      !navigator.onLine ? "You're offline. Check internet connection." : 'Server is waking up. Please try again.'
    ) as Error & { status?: number; isNetwork?: boolean };
    netErr.isNetwork = true;
    netErr.name = (err as Error)?.name || 'NetworkError';
    throw netErr;
  }

  // Handle Render waking up / gateway hiccup (502/503/504) with 1 automatic retry
  if (isGet && (res.status === 502 || res.status === 503 || res.status === 504) && attempt < 1) {
    await sleep(2000);
    return request<T>(path, options, allowRetry, attempt + 1);
  }

  // Automatic JWT access + refresh rotation on 401
  if (res.status === 401 && allowRetry && !path.startsWith('/auth/')) {
    const status = await tryRefreshTokens();
    if (status === 'ok') {
      return request<T>(path, options, false, 0);
    }
    if (status === 'offline') {
      const offErr = new Error("You're offline — showing saved data") as Error & { isNetwork?: boolean };
      offErr.isNetwork = true;
      throw offErr;
    }
  }

  const json = await res.json().catch(() => ({ success: false, message: 'Server returned invalid response' }));
  if (!res.ok || !json.success) {
    const err = new Error(json.message || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return json.data as T;
}

export const api = {
  // Lightweight pre-warm ping so Render Free wakes up immediately on app open
  pingHealth: () => {
    fetch(`${API_BASE}/health`, { method: 'GET' }).catch(() => {});
  },

  // Separate Auth endpoints (JWT Access + Refresh)
  adminLogin: (identifier: string, password: string) =>
    request<TokenPair>(
      '/auth/admin/login',
      { method: 'POST', body: JSON.stringify({ identifier, password }) },
      false
    ),

  staffLogin: (phone: string, pin: string) =>
    request<TokenPair>(
      '/auth/staff/login',
      { method: 'POST', body: JSON.stringify({ phone, pin }) },
      false
    ),

  logout: async () => {
    const refreshToken = getRefreshToken();
    try {
      await fetchWithTimeout(
        `${API_BASE}/auth/logout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        },
        5000
      );
    } catch {
      // ok if offline during logout
    } finally {
      setTokens(null, null);
      clearAllCache();
    }
  },

  getMe: () => request<AuthUser>('/auth/me'),

  // Dashboards (cached locally for instant offline / cold-start render!)
  getAdminDashboard: async () => {
    const data = await request<AdminDashboardData>('/dashboard/admin');
    writeCache('admin-dashboard', data);
    return data;
  },
  getStaffHome: async () => {
    const data = await request<StaffHomeData>('/dashboard/staff');
    writeCache('staff-home', data);
    return data;
  },

  // Members (cached per filter)
  listMembers: async (params: { status?: 'all' | MemberStatus; search?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    const data = await request<{
      items: MemberItem[];
      counts: MemberCounts;
      pagination: { limit: number; offset: number; hasMore: boolean };
    }>(`/members?${qs.toString()}`);
    if (!params.search && !params.offset) {
      writeCache(`members-${params.status || 'all'}`, data);
    }
    return data;
  },

  getMemberDetail: async (id: string) => {
    const data = await request<MemberDetailData>(`/members/${id}`);
    writeCache(`member-${id}`, data);
    return data;
  },

  createMember: (data: { name: string; phone: string; planName: PlanType; paidNow: boolean }) =>
    request<{ id: string; fee: number; status: MemberStatus; paidTill: string }>('/members', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  takePayment: (
    memberId: string,
    payload: { mode: PaymentMode; amount?: number; months?: number; paymentMethod?: PaymentMethod }
  ) =>
    request<{
      memberId: string;
      amount: number;
      pendingBalance: number;
      paidTill: string;
      status: MemberStatus;
      note: string;
    }>(`/members/${memberId}/payments`, {
      method: 'POST',
      body: JSON.stringify({
        mode: payload.mode,
        amount: payload.amount,
        months: payload.months ?? 1,
        paymentMethod: payload.paymentMethod ?? 'cash',
      }),
    }),

  staffCollectPayment: (
    memberId: string,
    payload: { mode: 'full' | 'one_month' | 'custom'; amount?: number; paymentMethod: PaymentMethod; pin: string }
  ) =>
    request<{
      memberId: string;
      name: string;
      amount: number;
      pendingBalance: number;
      paidTill: string;
      status: MemberStatus;
      note: string;
    }>(`/members/${memberId}/staff-collect`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleStopped: (memberId: string) =>
    request<{ memberId: string; status: MemberStatus }>(`/members/${memberId}/toggle-stopped`, {
      method: 'PATCH',
    }),

  // Accounts (Admin only)
  getMonthlyAccounts: async (month?: string) => {
    const data = await request<MonthlyAccountsData>(`/accounts/monthly${month ? `?month=${month}` : ''}`);
    writeCache(`accounts-monthly-${month || 'cur'}`, data);
    return data;
  },

  getDayLedger: async (date?: string) => {
    const data = await request<DayLedgerData>(`/accounts/daily${date ? `?date=${date}` : ''}`);
    writeCache(`accounts-daily-${date || 'cur'}`, data);
    return data;
  },

  addExpense: (data: { title: string; amount: number; categorySlug: ExpenseIconType }) =>
    request<{ id: string; title: string; amount: number; iconType: ExpenseIconType; isoDate: string }>(
      '/accounts/expenses',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  downloadAccountsCsv: async (month?: string) => {
    const token = getAccessToken();
    const res = await fetchWithTimeout(
      `${API_BASE}/accounts/export${month ? `?month=${month}` : ''}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      25000
    );
    if (!res.ok) throw new Error('Failed to export CSV');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanna-gym-accounts-${month || getTodayIstIso().slice(0, 7)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Requests
  listRequests: async () => {
    const data = await request<MemberRequestItem[]>('/requests');
    writeCache('requests', data);
    return data;
  },

  createRequest: (data: { name: string; phone: string; planName: PlanType }) =>
    request<MemberRequestItem>('/requests', { method: 'POST', body: JSON.stringify(data) }),

  approveRequest: (requestId: string) =>
    request<{ requestId: string; memberId: string; name: string; fee: number; status: string }>(
      `/requests/${requestId}/approve`,
      { method: 'POST' }
    ),

  rejectRequest: (requestId: string) =>
    request<{ requestId: string; name: string; status: string }>(`/requests/${requestId}/reject`, {
      method: 'POST',
    }),

  // Staff (Admin only)
  listStaff: async () => {
    const data = await request<StaffMemberItem[]>('/staff');
    writeCache('staff-list', data);
    return data;
  },

  createStaff: (data: { name: string; role: string; phone: string; pin: string }) =>
    request<StaffMemberItem>('/staff', { method: 'POST', body: JSON.stringify(data) }),

  toggleStaff: (staffId: string) =>
    request<StaffMemberItem>(`/staff/${staffId}/toggle`, { method: 'PATCH' }),

  confirmStaffHandover: (staffId: string) =>
    request<{ staffId: string; staffName: string; settledAmount: number; settledCount: number }>(
      `/staff/${staffId}/handover`,
      { method: 'POST' }
    ),
};
