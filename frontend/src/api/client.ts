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

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const ACCESS_KEY = 'kanna-gym-access-token';
const REFRESH_KEY = 'kanna-gym-refresh-token';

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

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshTokens(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;

    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setTokens(null, null);
        return false;
      }
      setTokens(json.data.accessToken, json.data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function request<T>(path: string, options: RequestInit = {}, allowRetry = true): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Automatic JWT access + refresh rotation on 401
  if (res.status === 401 && allowRetry && !path.startsWith('/auth/')) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return request<T>(path, options, false);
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
  // Separate Auth endpoints (JWT Access + Refresh)
  adminLogin: (identifier: string, password: string) =>
    request<TokenPair>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }, false),

  staffLogin: (phone: string, pin: string) =>
    request<TokenPair>('/auth/staff/login', {
      method: 'POST',
      body: JSON.stringify({ phone, pin }),
    }, false),

  logout: async () => {
    const refreshToken = getRefreshToken();
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } finally {
      setTokens(null, null);
    }
  },

  getMe: () => request<AuthUser>('/auth/me'),

  // Dashboards
  getAdminDashboard: () => request<AdminDashboardData>('/dashboard/admin'),
  getStaffHome: () => request<StaffHomeData>('/dashboard/staff'),

  // Members
  listMembers: (params: { status?: 'all' | MemberStatus; search?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset) qs.set('offset', String(params.offset));
    return request<{
      items: MemberItem[];
      counts: MemberCounts;
      pagination: { limit: number; offset: number; hasMore: boolean };
    }>(`/members?${qs.toString()}`);
  },

  getMemberDetail: (id: string) => request<MemberDetailData>(`/members/${id}`),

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

  toggleStopped: (memberId: string) =>
    request<{ memberId: string; status: MemberStatus }>(`/members/${memberId}/toggle-stopped`, {
      method: 'PATCH',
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

  // Accounts (Admin only)
  getMonthlyAccounts: (month?: string) =>
    request<MonthlyAccountsData>(`/accounts/monthly${month ? `?month=${month}` : ''}`),

  getDayLedger: (date?: string) =>
    request<DayLedgerData>(`/accounts/daily${date ? `?date=${date}` : ''}`),

  addExpense: (data: { title: string; amount: number; categorySlug: ExpenseIconType }) =>
    request<{ id: string; title: string; amount: number; iconType: ExpenseIconType; isoDate: string }>(
      '/accounts/expenses',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  downloadAccountsCsv: async (month?: string) => {
    const token = getAccessToken();
    const res = await fetch(`${API_BASE}/accounts/export${month ? `?month=${month}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to export CSV');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanna-gym-accounts-${month || '2026-12'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Requests
  listRequests: () => request<MemberRequestItem[]>('/requests'),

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
  listStaff: () => request<StaffMemberItem[]>('/staff'),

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
