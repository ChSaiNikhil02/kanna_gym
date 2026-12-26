import React from 'react';
import { CheckCircle2, Clock, HandCoins, LogOut, PauseCircle, UserPlus, Users } from 'lucide-react';
import { MemberStatus, StaffHomeData } from '../types/gym';
import { formatDisplayDate, formatINR, getInitials, GYM_NAME, openWhatsApp } from '../utils/format';
import { WhatsAppIcon } from './Icons';

interface StaffHomeProps {
  gymName?: string;
  data: StaffHomeData;
  onLogout: () => void;
  onOpenMembersFiltered: (filter: 'all' | MemberStatus) => void;
  onOpenRequestMember: () => void;
  onSelectMember: (memberId: string) => void;
}

export const StaffHome: React.FC<StaffHomeProps> = ({
  gymName = GYM_NAME,
  data,
  onLogout,
  onOpenMembersFiltered,
  onOpenRequestMember,
  onSelectMember,
}) => {
  return (
    <div className="screen-scroll">
      <header className="hero-card" style={{ backgroundImage: 'url(/hero-bg.jpg)', paddingBottom: 16 }}>
        <div className="hero-content">
          <div className="hero-top-row" style={{ marginBottom: 18 }}>
            <div>
              <div className="gym-title">{gymName}</div>
              <div className="gym-date">{formatDisplayDate(data.todayIso)}</div>
            </div>
            <button type="button" className="switch-view-pill" onClick={onLogout} aria-label="Logout">
              <LogOut size={14} strokeWidth={2.2} />
              <span>Logout</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
              className="tabular"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 64,
                fontWeight: 800,
                lineHeight: 0.95,
                color: 'var(--yellow-bright)',
                letterSpacing: '-0.025em',
              }}
            >
              {data.counts.total}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
              <Users size={22} color="#ffffff" strokeWidth={2.2} />
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, color: '#f3f4f6' }}>
                Members
              </span>
            </div>
          </div>

          <div className="stacked-bar" style={{ margin: '18px 0 4px', height: 10 }}>
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.paid, 0.01), background: '#42e078' }} />
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.unpaid, 0.01), background: '#e98a3f' }} />
            <div className="stacked-seg" style={{ flexGrow: Math.max(data.counts.stopped, 0.01), background: '#787e89' }} />
          </div>
        </div>
      </header>

      <div className="page-pad">
        <div className="status-grid-3" style={{ marginTop: 8 }}>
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

        {/* MONEY COLLECTED BY ME — ONLY shown while holding cash > ₹0 (hides automatically when Owner ticks!) */}
        {data.myCollected && data.myCollected.total > 0 && (
          <div
            style={{
              marginTop: 14,
              background: 'linear-gradient(135deg, #2a1e10 0%, #1b1812 100%)',
              border: '1px solid rgba(250, 224, 66, 0.32)',
              borderRadius: 20,
              padding: '16px 16px 14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 14,
                    background: 'rgba(250, 224, 66, 0.16)',
                    color: '#fae042',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <HandCoins size={22} strokeWidth={2.3} />
                </span>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fae042' }}>Money collected by me</div>
                  <div style={{ fontSize: 12.5, color: '#d6c79c', marginTop: 1 }}>
                    Give to owner · {data.myCollected.count}{' '}
                    {data.myCollected.count === 1 ? 'member' : 'members'}
                  </div>
                </div>
              </div>

              <div
                className="tabular"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 28,
                  fontWeight: 800,
                  color: '#fae042',
                  lineHeight: 1,
                }}
              >
                {formatINR(data.myCollected.total)}
              </div>
            </div>

            {data.myCollected.items.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {data.myCollected.items.map((item) => (
                  <div
                    key={item.id}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}
                  >
                    <span style={{ color: '#e5e7eb', fontWeight: 600 }}>
                      {item.memberName}{' '}
                      <span style={{ color: '#9ca0a8', fontWeight: 500 }}>· {item.dateLabel}</span>
                    </span>
                    <span className="tabular" style={{ color: '#fae042', fontWeight: 700 }}>
                      {formatINR(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn-yellow-full" onClick={onOpenRequestMember}>
            <UserPlus size={20} strokeWidth={2.4} />
            <span>Ask owner to add member</span>
          </button>
        </div>

        <section className="section-block">
          <div className="section-header-row" style={{ marginBottom: 4 }}>
            <h2 className="section-title" style={{ fontSize: 20 }}>Not paid, send WhatsApp</h2>
            <button type="button" className="link-underline" onClick={() => onOpenMembersFiltered('unpaid')}>
              See all
            </button>
          </div>

          <div>
            {data.overdueMembers.map((m) => (
              <div
                key={m.id}
                className="member-row"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectMember(m.id)}
              >
                <div className="avatar">{getInitials(m.name)}</div>
                <div className="member-row-main">
                  <div className="member-name">{m.name}</div>
                  <div className="member-sub late">{m.daysLate} days late</div>
                </div>
                <button
                  type="button"
                  className="wa-circle-btn"
                  aria-label={`Send WhatsApp reminder to ${m.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openWhatsApp(
                      m.phone,
                      `Hi ${m.name}, reminder from ${gymName}: your gym membership fee is overdue (${m.daysLate} days late). Please renew at the front desk!`
                    );
                  }}
                >
                  <WhatsAppIcon size={19} />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
