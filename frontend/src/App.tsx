import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api, getAccessToken, setTokens } from './api/client';
import {
  AdminDashboardData,
  AuthUser,
  ExpenseIconType,
  MemberStatus,
  OwnerTab,
  PlanType,
  StaffHomeData,
  StaffTab,
} from './types/gym';
import { formatINR } from './utils/format';
import { BottomNav } from './components/BottomNav';
import { LoginScreen, LoginScreenMode } from './components/LoginScreen';
import { OwnerDashboard } from './components/OwnerDashboard';
import { MembersScreen } from './components/MembersScreen';
import { AccountsScreen } from './components/AccountsScreen';
import { StaffScreen } from './components/StaffScreen';
import { StaffHome } from './components/StaffHome';
import { StaffRequests } from './components/StaffRequests';
import { MemberDetail } from './components/MemberDetail';
import { AddExpenseModal, AddMemberModal, AddStaffModal } from './components/Modals';

function getInitialLoginMode(): LoginScreenMode {
  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/admin/login')) return 'admin';
  if (path.startsWith('/staff/login')) return 'staff';
  return 'select';
}

function setUrlPath(path: string) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
}

export function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loginMode, setLoginMode] = useState<LoginScreenMode>(getInitialLoginMode);

  const [ownerTab, setOwnerTab] = useState<OwnerTab>('dashboard');
  const [staffTab, setStaffTab] = useState<StaffTab>('home');
  const [memberFilter, setMemberFilter] = useState<'all' | MemberStatus>('all');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [adminDash, setAdminDash] = useState<AdminDashboardData | null>(null);
  const [staffHome, setStaffHome] = useState<StaffHomeData | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<'none' | 'add-member' | 'request-member' | 'add-expense' | 'add-staff'>('none');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  // Restore session on mount (auto-refreshes via refreshToken if accessToken expired)
  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    api
      .getMe()
      .then((u) => {
        setUser(u);
        setUrlPath(u.role === 'admin' ? '/admin' : '/staff');
      })
      .catch(() => {
        setTokens(null, null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  // Load role-specific dashboard whenever user logs in or data changes
  useEffect(() => {
    if (!user) return;
    setApiError(null);
    if (user.role === 'admin') {
      api
        .getAdminDashboard()
        .then(setAdminDash)
        .catch((err: Error & { status?: number }) => {
          if (err.status === 401 || err.status === 403) {
            handleLogout();
          } else {
            setApiError(err.message);
          }
        });
    } else {
      api
        .getStaffHome()
        .then(setStaffHome)
        .catch((err: Error & { status?: number }) => {
          if (err.status === 401 || err.status === 403) {
            handleLogout();
          } else {
            setApiError(err.message);
          }
        });
    }
  }, [user, refreshKey]);

  const handleChangeLoginMode = (mode: LoginScreenMode) => {
    setLoginMode(mode);
    if (mode === 'admin') setUrlPath('/admin/login');
    else if (mode === 'staff') setUrlPath('/staff/login');
    else setUrlPath('/');
  };

  const handleAdminLogin = async (identifier: string, password: string) => {
    const res = await api.adminLogin(identifier, password);
    setTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setOwnerTab('dashboard');
    setSelectedMemberId(null);
    setUrlPath('/admin');
  };

  const handleStaffLogin = async (phone: string, pin: string) => {
    const res = await api.staffLogin(phone, pin);
    setTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    setStaffTab('home');
    setSelectedMemberId(null);
    setUrlPath('/staff');
  };

  const handleLogout = () => {
    const prevRole = user?.role;
    void api.logout(); // Revokes refresh token in PostgreSQL & clears storage
    setUser(null);
    setAdminDash(null);
    setStaffHome(null);
    setSelectedMemberId(null);
    setActiveModal('none');
    const nextMode: LoginScreenMode = prevRole === 'admin' ? 'admin' : prevRole === 'staff' ? 'staff' : 'select';
    handleChangeLoginMode(nextMode);
  };

  const handleOpenMembersFiltered = (filter: 'all' | MemberStatus) => {
    setMemberFilter(filter);
    setSelectedMemberId(null);
    if (user?.role === 'admin') setOwnerTab('members');
    else setStaffTab('members');
    scrollToTop();
  };

  const handleAddMember = async (data: { name: string; phone: string; planName: PlanType; paidNow: boolean }) => {
    await api.createMember(data);
    bumpRefresh();
    showToast(`${data.name} added`);
  };

  const handleRequestMember = async (data: { name: string; phone: string; planName: PlanType; paidNow: boolean }) => {
    await api.createRequest({ name: data.name, phone: data.phone, planName: data.planName });
    bumpRefresh();
    showToast('Request sent to owner');
  };

  const handleApproveRequest = async (id: string) => {
    const res = await api.approveRequest(id);
    bumpRefresh();
    showToast(`${res.name} added (${formatINR(res.fee)})`);
  };

  const handleRejectRequest = async (id: string) => {
    const res = await api.rejectRequest(id);
    bumpRefresh();
    showToast(`${res.name} declined`);
  };

  const handleConfirmHandover = async (staffId: string) => {
    const res = await api.confirmStaffHandover(staffId);
    bumpRefresh();
    showToast(`Received ${formatINR(res.settledAmount)} from ${res.staffName.split(' ')[0]}`);
  };

  const handleAddExpense = async (data: { title: string; amount: number; categorySlug: ExpenseIconType }) => {
    await api.addExpense(data);
    bumpRefresh();
    showToast(`Saved ${data.title} (-${formatINR(data.amount)})`);
  };

  const handleAddStaff = async (data: { name: string; role: string; phone: string; pin: string }) => {
    const created = await api.createStaff(data);
    bumpRefresh();
    showToast(`${created.name} added (PIN: ${data.pin})`);
  };

  if (authLoading) {
    return (
      <div className="app-outer">
        <div className="phone-shell" style={{ alignItems: 'center', justifyContent: 'center', color: '#9ca0a8' }}>
          Loading...
        </div>
      </div>
    );
  }

  // Separate Admin Login & Staff Login — NO switch button inside dashboards!
  if (!user) {
    return (
      <div className="app-outer">
        <div className="phone-shell">
          <LoginScreen
            mode={loginMode}
            onChangeMode={handleChangeLoginMode}
            onAdminLogin={handleAdminLogin}
            onStaffLogin={handleStaffLogin}
          />
        </div>
      </div>
    );
  }

  const isAdmin = user.role === 'admin';
  const viewMode = isAdmin ? 'owner' : 'staff';

  return (
    <div className="app-outer">
      <div className="phone-shell">
        {toast && (
          <div className="toast-banner" role="status">
            <CheckCircle2 size={16} color="#42e078" />
            <span>{toast}</span>
          </div>
        )}

        {apiError && (
          <div style={{ margin: 16, padding: 14, borderRadius: 14, background: '#2a1c11', color: '#f2994a', fontSize: 13.5 }}>
            {apiError}
          </div>
        )}

        {selectedMemberId ? (
          <MemberDetail
            memberId={selectedMemberId}
            viewMode={viewMode}
            gymName={user.gymName}
            onBack={() => setSelectedMemberId(null)}
            onChanged={(msg) => {
              bumpRefresh();
              showToast(msg);
            }}
          />
        ) : isAdmin ? (
          <>
            {ownerTab === 'dashboard' &&
              (adminDash ? (
                <OwnerDashboard
                  gymName={user.gymName}
                  data={adminDash}
                  onLogout={handleLogout}
                  onOpenAddMember={() => setActiveModal('add-member')}
                  onOpenAccounts={() => {
                    setOwnerTab('accounts');
                    scrollToTop();
                  }}
                  onOpenMembersFiltered={handleOpenMembersFiltered}
                  onSelectMember={(id) => {
                    setSelectedMemberId(id);
                    scrollToTop();
                  }}
                  onApproveRequest={handleApproveRequest}
                  onRejectRequest={handleRejectRequest}
                  onConfirmHandover={handleConfirmHandover}
                />
              ) : (
                <div style={{ padding: 28, color: '#9ca0a8' }}>Loading dashboard...</div>
              ))}

            {ownerTab === 'members' && (
              <MembersScreen
                viewMode="owner"
                filter={memberFilter}
                refreshKey={refreshKey}
                onChangeFilter={setMemberFilter}
                onSelectMember={(id) => {
                  setSelectedMemberId(id);
                  scrollToTop();
                }}
                onPrimaryAction={() => setActiveModal('add-member')}
              />
            )}

            {ownerTab === 'accounts' && (
              <AccountsScreen
                refreshKey={refreshKey}
                onOpenAddExpense={() => setActiveModal('add-expense')}
                onSelectMember={(id) => {
                  setSelectedMemberId(id);
                  scrollToTop();
                }}
                onDownloadToast={showToast}
              />
            )}

            {ownerTab === 'staff' && (
              <StaffScreen
                refreshKey={refreshKey}
                onOpenAddStaff={() => setActiveModal('add-staff')}
                onToast={showToast}
              />
            )}
          </>
        ) : (
          <>
            {staffTab === 'home' &&
              (staffHome ? (
                <StaffHome
                  gymName={user.gymName}
                  data={staffHome}
                  onLogout={handleLogout}
                  onOpenMembersFiltered={handleOpenMembersFiltered}
                  onOpenRequestMember={() => setActiveModal('request-member')}
                  onSelectMember={(id) => {
                    setSelectedMemberId(id);
                    scrollToTop();
                  }}
                />
              ) : (
                <div style={{ padding: 28, color: '#9ca0a8' }}>Loading...</div>
              ))}

            {staffTab === 'members' && (
              <MembersScreen
                viewMode="staff"
                filter={memberFilter}
                refreshKey={refreshKey}
                onChangeFilter={setMemberFilter}
                onSelectMember={(id) => {
                  setSelectedMemberId(id);
                  scrollToTop();
                }}
                onPrimaryAction={() => setActiveModal('request-member')}
              />
            )}

            {staffTab === 'requests' && (
              <StaffRequests
                refreshKey={refreshKey}
                onOpenRequestMember={() => setActiveModal('request-member')}
              />
            )}
          </>
        )}

        {!selectedMemberId && (
          <BottomNav
            viewMode={viewMode}
            ownerTab={ownerTab}
            staffTab={staffTab}
            onSelectOwnerTab={(tab) => {
              setOwnerTab(tab);
              scrollToTop();
            }}
            onSelectStaffTab={(tab) => {
              setStaffTab(tab);
              scrollToTop();
            }}
          />
        )}

        {activeModal === 'add-member' && (
          <AddMemberModal mode="owner-add" onClose={() => setActiveModal('none')} onSubmit={handleAddMember} />
        )}
        {activeModal === 'request-member' && (
          <AddMemberModal mode="staff-request" onClose={() => setActiveModal('none')} onSubmit={handleRequestMember} />
        )}
        {activeModal === 'add-expense' && (
          <AddExpenseModal onClose={() => setActiveModal('none')} onSubmit={handleAddExpense} />
        )}
        {activeModal === 'add-staff' && (
          <AddStaffModal onClose={() => setActiveModal('none')} onSubmit={handleAddStaff} />
        )}
      </div>
    </div>
  );
}

export default App;
