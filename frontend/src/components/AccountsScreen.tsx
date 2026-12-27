import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { api, readCache } from '../api/client';
import { DayLedgerData, MonthlyAccountsData } from '../types/gym';
import { formatDayHeading, formatINR, getTodayIstIso } from '../utils/format';
import { ExpenseIconBadge } from './Icons';
import { DumbbellLoader } from './DumbbellLoader';

interface AccountsScreenProps {
  refreshKey: number;
  onOpenAddExpense: () => void;
  onSelectMember: (memberId: string) => void;
  onDownloadToast: (msg: string) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export const AccountsScreen: React.FC<AccountsScreenProps> = ({
  refreshKey,
  onOpenAddExpense,
  onSelectMember,
  onDownloadToast,
}) => {
  const initialToday = getTodayIstIso();
  const initialMonth = initialToday.slice(0, 7);
  const initialDay = Number(initialToday.split('-')[2]);

  const [month, setMonth] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [syncedToServerToday, setSyncedToServerToday] = useState(false);
  const [monthly, setMonthly] = useState<MonthlyAccountsData | null>(() =>
    readCache<MonthlyAccountsData>(`accounts-monthly-${initialMonth}`)
  );
  const [ledger, setLedger] = useState<DayLedgerData | null>(() =>
    readCache<DayLedgerData>(`accounts-daily-${initialToday}`)
  );

  useEffect(() => {
    const cached = readCache<MonthlyAccountsData>(`accounts-monthly-${month}`);
    if (cached) setMonthly(cached);
    api
      .getMonthlyAccounts(month)
      .then((res) => {
        setMonthly(res);
        // On first load, lock directly onto the backend's exact current today date!
        if (!syncedToServerToday && res.todayIso) {
          const serverMonth = res.todayIso.slice(0, 7);
          const serverDay = Number(res.todayIso.split('-')[2]);
          setSyncedToServerToday(true);
          if (serverMonth !== month) setMonth(serverMonth);
          setSelectedDay(serverDay);
        }
      })
      .catch(() => {});
  }, [month, refreshKey]);

  const selectedIso = `${month}-${String(selectedDay).padStart(2, '0')}`;
  useEffect(() => {
    const cached = readCache<DayLedgerData>(`accounts-daily-${selectedIso}`);
    if (cached) setLedger(cached);
    api.getDayLedger(selectedIso).then(setLedger).catch(() => {});
  }, [selectedIso, refreshKey]);

  if (!monthly) {
    return (
      <div className="screen-scroll">
        <DumbbellLoader label="Loading accounts..." />
      </div>
    );
  }

  const [y, m] = month.split('-').map(Number);
  const monthLabel = `${MONTH_NAMES[m - 1]} ${y}`;
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const startOffset = (firstDow + 6) % 7; // Convert to Mon=0..Sun=6

  const dayInMap: Record<number, number> = {};
  monthly.daily.forEach((d) => {
    dayInMap[d.day] = d.moneyIn;
  });
  const maxDayIn = Math.max(...Object.values(dayInMap), 1);

  const getCircleStyle = (day: number): React.CSSProperties => {
    const iso = `${month}-${String(day).padStart(2, '0')}`;
    if (iso > monthly.todayIso) return {};
    const val = dayInMap[day] || 0;
    if (day === selectedDay) return { background: '#42e078', color: '#0b180f' };
    if (val === 0) return { background: 'rgba(255,255,255,0.03)', color: '#7c828d' };
    const ratio = val / maxDayIn;
    if (ratio >= 0.78) return { background: '#38cc6c', color: '#08180e' };
    if (ratio >= 0.45) return { background: '#217b43', color: '#f3f4f6' };
    return { background: '#174f2d', color: '#e5e7eb' };
  };

  const cells: Array<number | null> = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: monthly.daysInMonth }, (_, i) => i + 1),
  ];

  const handleDownload = async () => {
    await api.downloadAccountsCsv(month);
    onDownloadToast(`${monthLabel} report downloaded (CSV)`);
  };

  return (
    <div className="screen-scroll">
      <div className="page-pad" style={{ paddingTop: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h1 className="section-title-lg">Accounts</h1>
          <button type="button" className="btn-yellow" onClick={onOpenAddExpense}>
            <Plus size={17} strokeWidth={2.8} />
            <span>Add expense</span>
          </button>
        </div>

        {/* Monthly Card */}
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: 13.5, color: '#d1d5db', fontWeight: 500, lineHeight: 1.35 }}>
                {monthLabel}, left
                <br />
                with you
              </div>
              <div
                className="tabular"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 38,
                  fontWeight: 800,
                  lineHeight: 1.08,
                  marginTop: 4,
                  color: monthly.leftWithYou < 0 ? '#f2994a' : '#42e078',
                }}
              >
                {formatINR(monthly.leftWithYou)}
              </div>
            </div>

            <button
              type="button"
              className="btn-yellow"
              style={{ padding: '10px 15px', fontSize: 13.5, marginTop: 14 }}
              onClick={handleDownload}
            >
              <Download size={16} strokeWidth={2.6} />
              <span>Download</span>
            </button>
          </div>

          <div className="hero-mini-grid" style={{ marginTop: 16 }}>
            <div className="hero-mini-card" style={{ background: '#212428', borderColor: 'rgba(255,255,255,0.06)' }}>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: '#42e078',
                  color: '#0a1d11',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ArrowUp size={16} strokeWidth={2.8} />
              </span>
              <div>
                <div className="hero-mini-label">Money in</div>
                <div className="hero-mini-value tabular" style={{ color: '#42e078', fontSize: 17 }}>
                  {formatINR(monthly.moneyIn)}
                </div>
              </div>
            </div>

            <div className="hero-mini-card" style={{ background: '#212428', borderColor: 'rgba(255,255,255,0.06)' }}>
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: '#e98a3f',
                  color: '#1b1108',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ArrowDown size={16} strokeWidth={2.8} />
              </span>
              <div>
                <div className="hero-mini-label">Money out</div>
                <div className="hero-mini-value tabular" style={{ color: '#f2994a', fontSize: 17 }}>
                  {formatINR(monthly.moneyOut)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Calendar Heatmap */}
        <section className="section-block">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 className="section-title" style={{ fontSize: 20 }}>{monthLabel}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  setMonth(shiftMonth(month, -1));
                  setSelectedDay(1);
                }}
                style={{ color: '#9ca0a8', padding: 4 }}
              >
                <ChevronLeft size={19} />
              </button>
              <button
                type="button"
                aria-label="Next month"
                disabled={month >= monthly.todayIso.slice(0, 7)}
                onClick={() => {
                  setMonth(shiftMonth(month, 1));
                  setSelectedDay(1);
                }}
                style={{
                  color: month >= monthly.todayIso.slice(0, 7) ? '#4b5059' : '#f4d03f',
                  padding: 4,
                  cursor: month >= monthly.todayIso.slice(0, 7) ? 'not-allowed' : 'pointer',
                }}
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>

          <div className="calendar-grid">
            {cells.map((day, i) => {
              if (day === null) return <span key={`e-${i}`} className="cal-cell empty" />;
              const iso = `${month}-${String(day).padStart(2, '0')}`;
              const isFuture = iso > monthly.todayIso;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={isFuture}
                  className={`cal-cell tabular ${day === selectedDay ? 'selected' : ''} ${isFuture ? 'future' : ''}`}
                  style={getCircleStyle(day)}
                  onClick={() => setSelectedDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </section>

        {/* Daily Breakdown */}
        {ledger && (
          <section className="section-block">
            <h2 className="section-title" style={{ marginBottom: 12 }}>
              {ledger.isToday ? 'Today' : formatDayHeading(ledger.isoDate, monthly.todayIso)}
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div style={{ background: '#112a1c', border: '1px solid rgba(66,224,120,0.16)', borderRadius: 18, padding: '15px 16px' }}>
                <div style={{ fontSize: 12.5, color: '#d1d5db', fontWeight: 500 }}>Money in</div>
                <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 800, color: '#42e078', marginTop: 4 }}>
                  {formatINR(ledger.moneyIn)}
                </div>
              </div>

              <div style={{ background: '#2a1c11', border: '1px solid rgba(233,138,63,0.16)', borderRadius: 18, padding: '15px 16px' }}>
                <div style={{ fontSize: 12.5, color: '#d1d5db', fontWeight: 500 }}>Money out</div>
                <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 800, color: '#f2994a', marginTop: 4 }}>
                  {formatINR(ledger.moneyOut)}
                </div>
              </div>
            </div>

            <div>
              {ledger.transactions.length === 0 ? (
                <div style={{ color: '#8f949d', fontSize: 14, padding: '14px 0' }}>
                  No transactions on this date.
                </div>
              ) : (
                ledger.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="member-row"
                    style={{ cursor: tx.memberId ? 'pointer' : 'default' }}
                    onClick={() => tx.memberId && onSelectMember(tx.memberId)}
                  >
                    {tx.type === 'in' ? (
                      <span
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          background: '#112a1c',
                          border: '1px solid rgba(66,224,120,0.18)',
                          color: '#42e078',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <ArrowDown size={17} strokeWidth={2.5} />
                      </span>
                    ) : (
                      <ExpenseIconBadge iconType={tx.iconType} />
                    )}

                    <div className="member-row-main">
                      <div className="member-name" style={{ fontSize: 15.5 }}>{tx.title}</div>
                      <div className="member-sub">{tx.subtitle}</div>
                    </div>

                    <div
                      className="tabular"
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 16.5,
                        fontWeight: 800,
                        color: tx.type === 'in' ? '#42e078' : '#f2994a',
                      }}
                    >
                      {tx.type === 'in' ? `+${formatINR(tx.amount)}` : `-${formatINR(tx.amount)}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
