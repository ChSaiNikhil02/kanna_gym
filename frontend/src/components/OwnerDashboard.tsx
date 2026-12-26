import React, { useState } from 'react';
import {
  ArrowUp,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  HandCoins,
  LogOut,
  PauseCircle,
  Plus,
  X,
} from 'lucide-react';
import { AdminDashboardData, MemberStatus } from '../types/gym';
import {
  formatDisplayDate,
  formatINR,
  formatShortK,
  getInitials,
  GYM_NAME,
  openWhatsApp,
} from '../utils/format';
import { ExpenseIconBadge, WhatsAppIcon } from './Icons';

interface OwnerDashboardProps {
  gymName?: string;
  data: AdminDashboardData;
  onLogout: () => void;
  onOpenAddMember: () => void;
  onOpenAccounts: () => void;
  onOpenMembersFiltered: (filter: 'all' | MemberStatus) => void;
  onSelectMember: (memberId: string) => void;
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string) => void;
  onConfirmHandover: (staffId: string) => void;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  gymName = GYM_NAME,
  data,
  onLogout,
  onOpenAddMember,
  onOpenAccounts,
  onOpenMembersFiltered,
  onSelectMember,
  onApproveRequest,
  onRejectRequest,
  onConfirmHandover,
}) => {
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [confirmHandoverId, setConfirmHandoverId] = useState<string | null>(null);
  const maxMonthVal = Math.max(data.monthIn, data.monthOut, 1);
  const maxBarVal = Math.max(...data.weekChart.map((d) => Math.max(d.moneyIn, d.moneyOut)), 1000);

  return (
    <div className="screen-scroll">
      {/* Hero Banner */}
      <header className="hero-card" style={{ backgroundImage: 'url(/hero-bg.jpg)' }}>
        <div className="hero-content">
          <div className="hero-top-row">
            <div>
              <div className="gym-title">{gymName}</div>
              <div className="gym-date">{formatDisplayDate(data.todayIso)}</div>
            </div>
            <button type="button" className="switch-view-pill" onClick={onLogout} aria-label="Logout">
              <LogOut size={14} strokeWidth={2.2} />
              <span>Logout</span>
            </button>
          </div>

          <div className="hero-label">Collected today</div>
          <div className="hero-amount tabular">{formatINR(data.collectedToday)}</div>
          <div className="hero-sub">
            from {data.todayPaymentCount} {data.todayPaymentCount === 1 ? 'member' : 'members'}
          </div>

          <div className="hero-mini-grid">
            <button type="button" className="hero-mini-card" onClick={onOpenAccounts}>
              <span className="hero-mini-icon orange">
                <ArrowUp size={16} strokeWidth={2.8} />
              </span>
              <div>
                <div className="hero-mini-label">Spent today</div>
                <div className="hero-mini-value tabular">{formatINR(data.spentToday)}</div>
              </div>
            </button>

            <button type="button" className="hero-mini-card" onClick={onOpenAccounts}>
              <span className="hero-mini-icon cash">
                <Banknote size={17} strokeWidth={2.2} />
              </span>
              <div>
                <div className="hero-mini-label">Left with you</div>
                <div className="hero-mini-value tabular">{formatINR(data.leftToday)}</div>
              </div>
            </button>
          </div>
        </div>
      </header>

      <div className="page-pad">
        {/* Day by day Bar Chart */}
        <section className="section-block">
          <div className="section-header-row" style={{ marginBottom: 4 }}>
            <h2 className="section-title">Day by day</h2>
            <div className="chart-legend">
              <span>
                <span className="legend-dot" style={{ background: '#42e078' }} />
                In
              </span>
              <span>
                <span className="legend-dot" style={{ background: '#e98a3f' }} />
                Out
              </span>
            </div>
          </div>

          <div className="bar-chart">
            {data.weekChart.map((d) => {
              const inHeight = d.moneyIn === 0 ? 4 : Math.max(8, Math.round((d.moneyIn / maxBarVal) * 86));
              const outHeight = d.moneyOut === 0 ? 4 : Math.max(6, Math.round((d.moneyOut / maxBarVal) * 86));
              return (
                <div key={d.isoDate} className="bar-day-col">
                  <span className={`bar-amount tabular ${d.isToday ? 'today' : ''}`}>
                    {formatShortK(d.moneyIn)}
                  </span>
                  <div className="bar-pair">
                    <div
                      className={`bar-stick in ${d.isToday ? 'today' : ''}`}
                      style={{ height: inHeight, opacity: d.moneyIn === 0 ? 0.25 : 1 }}
                      title={`${d.label} In: ${formatINR(d.moneyIn)}`}
                    />
                    <div
                      className={`bar-stick out ${d.isToday ? 'today' : ''}`}
                      style={{ height: outHeight }}
                      title={`${d.label} Out: ${formatINR(d.moneyOut)}`}
                    />
                  </div>
                  <span className={`bar-day-label ${d.isToday ? 'today' : ''}`}>{d.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* December so far */}
        <section className="section-block">
          <button
            type="button"
            className="card card-press"
            style={{ width: '100%', textAlign: 'left', padding: '18px 18px 20px' }}
            onClick={onOpenAccounts}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <h2 className="section-title" style={{ fontSize: 19 }}>December so far</h2>
              <ChevronRight size={20} color="#9ca0a8" />
            </div>

            <div className="progress-row">
              <div className="progress-row-head">
                <span className="progress-label">Money in</span>
                <span className="progress-value tabular" style={{ color: '#42e078' }}>
                  {formatINR(data.monthIn)}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round((data.monthIn / maxMonthVal) * 100)}%`, background: '#42e078' }}
                />
              </div>
            </div>

            <div className="progress-row" style={{ marginTop: 14 }}>
              <div className="progress-row-head">
                <span className="progress-label">Money out</span>
                <span className="progress-value tabular" style={{ color: '#f2994a' }}>
                  {formatINR(data.monthOut)}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round((data.monthOut / maxMonthVal) * 100)}%`, background: '#e98a3f' }}
                />
              </div>
            </div>
          </button>
        </section>

        {/* Members Summary */}
        <section className="section-block">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
              <span
                className="tabular"
                style={{ fontFamily: 'var(--font-display)', fontSize: 38, fontWeight: 800, color: '#fff', lineHeight: 1 }}
              >
                {data.counts.total}
              </span>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, color: '#f3f4f6' }}>
                Members
              </span>
            </div>

            <button type="button" className="btn-yellow" onClick={onOpenAddMember}>
              <Plus size={17} strokeWidth={2.8} />
              <span>Add member</span>
            </button>
          </div>

          <div className="stacked-bar">
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.paid, 0.01), background: '#42e078' }} />
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.unpaid, 0.01), background: '#e98a3f' }} />
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.stopped, 0.01), background: '#787e89' }} />
          </div>

          <div className="status-grid-3">
            <button type="button" className="status-tile paid" onClick={() => onOpenMembersFiltered('paid')}>
              <CheckCircle2 size={22} color="#42e078" strokeWidth={2.3} />
              <span className="status-tile-num tabular">{data.counts.paid}</span>
              <span className="status-tile-label">Paid</span>
            </button>

            <button type="button" className="status-tile unpaid" onClick={() => onOpenMembersFiltered('unpaid')}>
              <Clock size={22} color="#f2994a" strokeWidth={2.3} />
              <span className="status-tile-num tabular">{data.counts.unpaid}</span>
              <span className="status-tile-label">Not paid</span>
            </button>

            <button type="button" className="status-tile stopped" onClick={() => onOpenMembersFiltered('stopped')}>
              <PauseCircle size={22} color="#9aa0a6" strokeWidth={2.2} />
              <span className="status-tile-num tabular">{data.counts.stopped}</span>
              <span className="status-tile-label">Stopped</span>
            </button>
          </div>
        </section>

        {/* Money with staff (ONLY shown when staff hold unhanded cash — Owner ticks ✓ once cash received!) */}
        {data.staffCollections && data.staffCollections.length > 0 && (
          <section className="section-block">
            <div className="section-header-row" style={{ marginBottom: 10 }}>
              <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HandCoins size={20} color="#fae042" />
                <span>Money with staff</span>
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.staffCollections.map((sc) => {
                const isExpanded = expandedStaffId === sc.staffId;
                const isConfirming = confirmHandoverId === sc.staffId;
                return (
                  <div
                    key={sc.staffId}
                    className="card"
                    style={{
                      padding: 15,
                      background: 'linear-gradient(135deg, #241b11 0%, #181a1d 100%)',
                      borderColor: 'rgba(250, 224, 66, 0.25)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <div className="avatar" style={{ background: '#332919', color: '#fae042' }}>
                        {getInitials(sc.staffName)}
                      </div>
                      <button
                        type="button"
                        style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                        onClick={() => setExpandedStaffId(isExpanded ? null : sc.staffId)}
                      >
                        <div className="member-name" style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span>{sc.staffName}</span>
                          <ChevronDown
                            size={15}
                            color="#9ca0a8"
                            style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
                          />
                        </div>
                        <div className="member-sub" style={{ fontSize: 12.5, color: '#d6c79c' }}>
                          {sc.role} · {sc.count} {sc.count === 1 ? 'member' : 'members'}
                        </div>
                      </button>

                      <div
                        className="tabular"
                        style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 800, color: '#fae042', marginRight: 4 }}
                      >
                        {formatINR(sc.total)}
                      </div>

                      <button
                        type="button"
                        aria-label={`Confirm cash received from ${sc.staffName}`}
                        onClick={() => setConfirmHandoverId(isConfirming ? null : sc.staffId)}
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          background: '#24c665',
                          color: '#061a0d',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          boxShadow: '0 4px 14px rgba(36, 198, 101, 0.3)',
                        }}
                      >
                        <Check size={22} strokeWidth={3} />
                      </button>
                    </div>

                    {/* Quick 1-tap handover confirm so owner never clears by mistake */}
                    {isConfirming && (
                      <div
                        style={{
                          marginTop: 12,
                          paddingTop: 12,
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <span style={{ fontSize: 13, color: '#f3f4f6', fontWeight: 600 }}>
                          Got {formatINR(sc.total)} from {sc.staffName.split(' ')[0]}?
                        </span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => setConfirmHandoverId(null)}
                            style={{ padding: '7px 12px', borderRadius: 10, background: '#2b2e33', color: '#e5e7eb', fontSize: 12.5, fontWeight: 700 }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmHandoverId(null);
                              onConfirmHandover(sc.staffId);
                            }}
                            style={{ padding: '7px 13px', borderRadius: 10, background: '#24c665', color: '#061a0d', fontSize: 12.5, fontWeight: 800 }}
                          >
                            Yes, received
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expandable member-by-member breakdown */}
                    {isExpanded && (
                      <div
                        style={{
                          marginTop: 11,
                          paddingTop: 10,
                          borderTop: '1px solid rgba(255,255,255,0.07)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        {sc.items.map((item) => (
                          <div
                            key={item.id}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}
                          >
                            <span style={{ color: '#e5e7eb' }}>
                              {item.memberName}{' '}
                              <span style={{ color: '#9ca0a8', fontSize: 11.5 }}>
                                · {item.dateLabel} · {item.paymentMethod.toUpperCase()}
                              </span>
                            </span>
                            <span className="tabular" style={{ color: '#fae042', fontWeight: 700 }}>
                              {formatINR(item.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Staff asked to add */}
        {data.pendingRequests.length > 0 && (
          <section className="section-block">
            <h2 className="section-title" style={{ marginBottom: 12 }}>Staff asked to add</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.pendingRequests.map((req) => (
                <div key={req.id} className="card" style={{ padding: 15 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                    <div className="avatar">{getInitials(req.name)}</div>
                    <div className="member-row-main">
                      <div className="member-name" style={{ fontSize: 16 }}>{req.name}</div>
                      <div className="member-sub" style={{ fontSize: 13 }}>
                        {req.plan}, asked by {req.requestedBy}
                      </div>
                    </div>
                    <div
                      className="tabular"
                      style={{ fontFamily: 'var(--font-display)', fontSize: 16.5, fontWeight: 800, color: '#fff' }}
                    >
                      {formatINR(req.fee || 0)}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <button type="button" className="btn-yellow-rect" onClick={() => onApproveRequest(req.id)}>
                      <Check size={17} strokeWidth={2.8} />
                      <span>Add</span>
                    </button>
                    <button type="button" className="btn-dark-rect" onClick={() => onRejectRequest(req.id)}>
                      <X size={17} strokeWidth={2.6} />
                      <span>No</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Not paid for long */}
        <section className="section-block">
          <div className="section-header-row" style={{ marginBottom: 4 }}>
            <h2 className="section-title">Not paid for long</h2>
            <button type="button" className="link-underline" onClick={() => onOpenMembersFiltered('unpaid')}>
              See all
            </button>
          </div>

          <div>
            {data.overdueMembers.length === 0 ? (
              <div style={{ color: '#8f949d', fontSize: 14, padding: '8px 0' }}>Everyone is paid up!</div>
            ) : (
              data.overdueMembers.map((m) => (
                <div
                  key={m.id}
                  className="member-row"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectMember(m.id)}
                >
                  <div className="avatar">{getInitials(m.name)}</div>
                  <div className="member-row-main">
                    <div className="member-name">{m.name}</div>
                    <div className="member-sub late">
                      {m.daysLate} days late
                      {(m.pendingBalance || 0) > 0
                        ? ' · Partial paid'
                        : (m.monthsDue || 1) > 1
                        ? ` · ${m.monthsDue} months`
                        : ''}
                    </div>
                  </div>
                  <div className="member-amount tabular">{formatINR(m.totalDue ?? m.fee)}</div>
                  <button
                    type="button"
                    className="wa-circle-btn"
                    aria-label={`Send WhatsApp reminder to ${m.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openWhatsApp(
                        m.phone,
                        `Hi ${m.name}, reminder from ${gymName}: your gym fee of ${formatINR(m.fee)} is pending (${m.daysLate} days late). Please pay soon.`
                      );
                    }}
                  >
                    <WhatsAppIcon size={19} />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Spent today */}
        <section className="section-block">
          <div className="section-header-row" style={{ marginBottom: 6 }}>
            <h2 className="section-title">Spent today</h2>
            <button type="button" className="link-underline" onClick={onOpenAccounts}>
              All accounts
            </button>
          </div>

          <div>
            {data.spentTodayItems.length === 0 ? (
              <div style={{ color: '#8f949d', fontSize: 14, padding: '8px 0' }}>No expenses today.</div>
            ) : (
              data.spentTodayItems.map((tx) => (
                <div
                  key={tx.id}
                  className="member-row"
                  style={{ cursor: 'pointer' }}
                  onClick={onOpenAccounts}
                >
                  <ExpenseIconBadge iconType={tx.iconType} />
                  <div className="member-row-main">
                    <div className="member-name" style={{ fontSize: 15.5 }}>{tx.title}</div>
                  </div>
                  <div
                    className="tabular"
                    style={{ fontFamily: 'var(--font-display)', fontSize: 16.5, fontWeight: 800, color: '#f2994a' }}
                  >
                    -{formatINR(tx.amount)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* New this week */}
        <section className="section-block">
          <h2 className="section-title" style={{ marginBottom: 12 }}>New this week</h2>
          <div className="new-week-scroll">
            {data.newThisWeek.map((m) => (
              <button
                key={m.id}
                type="button"
                className="new-week-card"
                onClick={() => onSelectMember(m.id)}
              >
                <div className="avatar" style={{ width: 40, height: 40, fontSize: 13 }}>
                  {getInitials(m.name)}
                </div>
                <div className="new-week-name">{m.name}</div>
                <div className="new-week-date">{m.joinedLabel}</div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
