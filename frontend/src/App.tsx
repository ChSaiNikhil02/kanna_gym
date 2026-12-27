import React, { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import {
  api,
  getAccessToken,
  getCachedUser,
  getRefreshToken,
  isNetworkError,
  readCache,
  setCachedUser,
  setTokens,
} from './api/client';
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
import { DumbbellLoader } from './components/DumbbellLoader';
import {
  applyMajorOtaUpdate,
  checkForOtaUpdate,
  markAppReady,
  PendingPromptUpdate,
} from './utils/updater';
import { Download, Sparkles, X } from 'lucide-react';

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

  const [adminDash, setAdminDash] = useState<AdminDashboardData | null>(() => readCache<AdminDashboardData>('admin-dashboard'));
  const [staffHome, setStaffHome] = useState<StaffHomeData | null>(() => readCache<StaffHomeData>('staff-home'));
  const [apiError, setApiError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() => !navigator.onLine);

  const [activeModal, setActiveModal] = useState<'none' | 'add-member' | 'request-member' | 'add-expense' | 'add-staff'>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [promptUpdate, setPromptUpdate] = useState<PendingPromptUpdate | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  };

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  // Pre-warm Render Free & run smart OTA update check on launch
  useEffect(() => {
    api.pingHealth();
    void markAppReady();
    void checkForOtaUpdate().then((upd) => {
      if (upd) setPromptUpdate(upd);
    });
  }, []);

  // Track online/offline & auto-refresh when phone reconnects or returns from background
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setApiError(null);
      api.pingHealth();
      bumpRefresh();
    };
    const onOffline = () => {
      setIsOffline(true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        api.pingHealth();
        bumpRefresh();
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Restore session on mount: if user logged in once, open directly into Dashboard/Home!
  useEffect(() => {
    const hasToken = Boolean(getAccessToken() || getRefreshToken());
    const cached = getCachedUser();
    if (!hasToken) {
      setAuthLoading(false);
      return;
    }
    if (cached) {
      setUser(cached);
      setUrlPath(cached.role === 'admin' ? '/admin' : '/staff');
      setAuthLoading(false);
    }
    api
      .getMe()
      .then((u) => {
        setUser(u);
        setCachedUser(u);
        setUrlPath(u.role === 'admin' ? '/admin' : '/staff');
      })
      .catch((err: Error & { status?: number }) => {
        // ONLY log out if server explicitly rejects BOTH access & refresh tokens!
        if (!isNetworkError(err) && (err.status === 401 || err.status === 403)) {
          setTokens(null, null);
          setCachedUser(null);
          setUser(null);
        }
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
        .then((d) => {
          setAdminDash(d);
          setApiError(null);
        })
        .catch((err: Error & { status?: number }) => {
          if (!isNetworkError(err) && (err.status === 401 || err.status === 403)) {
            handleLogout();
          } else {
            setApiError(err.message);
          }
        });
    } else {
      api
        .getStaffHome()
        .then((d) => {
          setStaffHome(d);
          setApiError(null);
        })
        .catch((err: Error & { status?: number }) => {
          if (!isNetworkError(err) && (err.status === 401 || err.status === 403)) {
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
    setCachedUser(res.user);
    setUser(res.user);
    setOwnerTab('dashboard');
    setSelectedMemberId(null);
    setUrlPath('/admin');
  };

  const handleStaffLogin = async (phone: string, pin: string) => {
    const res = await api.staffLogin(phone, pin);
    setTokens(res.accessToken, res.refreshToken);
    setCachedUser(res.user);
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
        <div className="phone-shell">
          <DumbbellLoader fullScreen />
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

        {(isOffline || apiError) && (
          <div
            style={{
              margin: '10px 14px 4px',
              padding: '10px 13px',
              borderRadius: 14,
              background: '#2a1c11',
              border: '1px solid rgba(242,153,74,0.35)',
              color: '#f2994a',
              fontSize: 12.5,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <WifiOff size={15} />
              <span>
                {isOffline ? "You're offline — showing saved data" : apiError}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setApiError(null);
                api.pingHealth();
                bumpRefresh();
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: '#fae042',
                color: '#111214',
                padding: '6px 10px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              <RefreshCw size={12} strokeWidth={2.8} />
              <span>Retry</span>
            </button>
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
                <DumbbellLoader label="Loading dashboard..." />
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
                <DumbbellLoader />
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

        {/* Shown ONLY for MAJOR / Whole-UI updates or rare Native APK upgrades (small updates install silently!) */}
        {promptUpdate && (
          <div className="modal-backdrop" onClick={() => !updatingApp && setPromptUpdate(null)}>
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="modal-handle" />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={20} color="#fae042" />
                  <span>{promptUpdate.kind === 'native' ? 'New app version' : 'Major update ready'}</span>
                </h2>
                {!updatingApp && (
                  <button type="button" onClick={() => setPromptUpdate(null)} style={{ color: '#9ca0a8', padding: 4 }}>
                    <X size={20} />
                  </button>
                )}
              </div>

              <div style={{ color: '#d1d5db', fontSize: 14, lineHeight: 1.5, marginBottom: 16 }}>
                <div style={{ fontWeight: 700, color: '#fff', marginBottom: 4 }}>Version {promptUpdate.version}</div>
                <div>{promptUpdate.notes}</div>
              </div>

              {promptUpdate.kind === 'major' ? (
                <button
                  type="button"
                  disabled={updatingApp}
                  className="btn-yellow-full"
                  onClick={async () => {
                    setUpdatingApp(true);
                    try {
                      await applyMajorOtaUpdate(promptUpdate);
                    } catch {
                      setUpdatingApp(false);
                      showToast('Update failed — check internet and retry');
                    }
                  }}
                >
                  <Download size={18} strokeWidth={2.5} />
                  <span>{updatingApp ? 'Updating app...' : 'Update now'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-yellow-full"
                  onClick={() => window.open(promptUpdate.apkUrl, '_blank', 'noopener,noreferrer')}
                >
                  <Download size={18} strokeWidth={2.5} />
                  <span>Download new APK</span>
                </button>
              )}

              {!updatingApp && (
                <button
                  type="button"
                  onClick={() => setPromptUpdate(null)}
                  style={{ width: '100%', marginTop: 10, padding: 10, color: '#9ca0a8', fontSize: 13.5, fontWeight: 600 }}
                >
                  Later
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
