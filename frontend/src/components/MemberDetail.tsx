import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarPlus, Check, Clock, Delete, HandCoins, Pause, RotateCcw, Wallet, X } from 'lucide-react';
import { api, readCache } from '../api/client';
import { MemberDetailData, PaymentMethod, PaymentMode, ViewMode } from '../types/gym';
import { formatINR, getInitials, GYM_NAME, openWhatsApp } from '../utils/format';
import { WhatsAppIcon } from './Icons';
import { DumbbellLoader } from './DumbbellLoader';

interface MemberDetailProps {
  memberId: string;
  viewMode: ViewMode;
  gymName?: string;
  onBack: () => void;
  onChanged: (toastMsg: string) => void;
}

type SheetKind = 'none' | 'advance' | 'custom' | 'staff-collect';

export const MemberDetail: React.FC<MemberDetailProps> = ({
  memberId,
  viewMode,
  gymName = GYM_NAME,
  onBack,
  onChanged,
}) => {
  const isOwner = viewMode === 'owner';
  const [member, setMember] = useState<MemberDetailData | null>(() => readCache<MemberDetailData>(`member-${memberId}`));
  const [loading, setLoading] = useState(() => !readCache(`member-${memberId}`));
  const [busy, setBusy] = useState(false);

  const [sheet, setSheet] = useState<SheetKind>('none');
  const [advanceMonths, setAdvanceMonths] = useState<number>(1);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Staff "Paid to me" state (2-step: amount -> 4-digit login PIN confirmation)
  const [staffStep, setStaffStep] = useState<'amount' | 'pin'>('amount');
  const [staffMode, setStaffMode] = useState<'full' | 'one_month' | 'custom'>('full');
  const [staffPin, setStaffPin] = useState('');

  const load = async () => {
    const cached = readCache<MemberDetailData>(`member-${memberId}`);
    if (cached) setMember(cached);
    else setLoading(true);
    try {
      const d = await api.getMemberDetail(memberId);
      setMember(d);
    } catch {
      // keep showing cached member data if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [memberId]);

  if (loading || !member) {
    return (
      <div style={{ minHeight: '100vh', background: '#0c0d0f', padding: 20, color: '#9ca0a8' }}>
        <button type="button" onClick={onBack} style={{ color: '#fff', marginBottom: 12 }}>
          <ArrowLeft size={23} />
        </button>
        {loading ? <DumbbellLoader label="Loading member..." /> : <div>Member not found</div>}
      </div>
    );
  }

  const monthlyRate = member.monthlyRate ?? member.fee ?? 1200;
  const monthsDue = member.monthsDue ?? (member.status === 'unpaid' ? 1 : 0);
  const pendingBalance = member.pendingBalance ?? 0;
  const totalDue = member.totalDue ?? (member.status === 'unpaid' ? monthlyRate * monthsDue : 0);
  const isMultiMonthLate = member.status === 'unpaid' && monthsDue > 1 && pendingBalance === 0;

  const submitPayment = async (mode: PaymentMode, amount?: number, months = 1) => {
    setBusy(true);
    setSheetError(null);
    try {
      const res = await api.takePayment(member.id, {
        mode,
        amount,
        months,
        paymentMethod: payMethod,
      });
      setSheet('none');
      setCustomAmount('');
      const msg =
        res.pendingBalance > 0
          ? `Received ${formatINR(res.amount)} · Balance left ${formatINR(res.pendingBalance)}`
          : `Received ${formatINR(res.amount)} · Paid till ${res.paidTill}`;
      onChanged(msg);
      await load();
    } catch (err) {
      setSheetError((err as Error).message || 'Payment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStopped = async () => {
    setBusy(true);
    try {
      const res = await api.toggleStopped(member.id);
      onChanged(res.status === 'stopped' ? `${member.name} marked stopped` : `${member.name} restarted`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleWhatsApp = () => {
    const dueText =
      pendingBalance > 0
        ? `remaining balance of ${formatINR(pendingBalance)}`
        : `${monthsDue} ${monthsDue === 1 ? 'month' : 'months'} pending (${formatINR(totalDue)})`;
    const msg =
      member.status === 'unpaid'
        ? isOwner
          ? `Hi ${member.name}, gentle reminder from ${gymName}: your gym fee has ${dueText}. Please pay soon!`
          : `Hi ${member.name}, gentle reminder from ${gymName}: your gym fee is pending (${member.daysLate} days late). Please renew at the front desk!`
        : `Hi ${member.name}, greetings from ${gymName}! Your membership is paid till ${member.paidTill}.`;
    openWhatsApp(member.phone, msg);
  };

  const handleStaffCollectSubmit = async () => {
    if (staffPin.length !== 4) {
      setSheetError('Enter your 4-digit login PIN');
      return;
    }
    const amt = staffMode === 'custom' ? Number(customAmount || 0) : undefined;
    if (staffMode === 'custom' && (!amt || amt <= 0)) {
      setSheetError('Enter a valid amount');
      setStaffStep('amount');
      return;
    }
    setBusy(true);
    setSheetError(null);
    try {
      const res = await api.staffCollectPayment(member.id, {
        mode: staffMode,
        amount: amt,
        paymentMethod: payMethod,
        pin: staffPin,
      });
      setSheet('none');
      setStaffPin('');
      setCustomAmount('');
      onChanged(`Collected ${formatINR(res.amount)} from ${member.name}`);
      await load();
    } catch (err) {
      setSheetError((err as Error).message || 'Wrong PIN');
      setStaffPin('');
    } finally {
      setBusy(false);
    }
  };

  const staffChosenAmount =
    staffMode === 'one_month'
      ? monthlyRate
      : staffMode === 'custom'
      ? Number(customAmount || 0)
      : totalDue;

  const customNumeric = Number(customAmount || 0);
  const customRemainingPreview =
    member.status === 'unpaid' && customNumeric > 0 ? Math.max(0, totalDue - customNumeric) : 0;

  return (
    <div style={{ minHeight: '100vh', background: '#0c0d0f', paddingBottom: 44 }}>
      {/* Top Bar */}
      <div style={{ padding: '16px 16px 8px', display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          style={{ width: 38, height: 38, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f3f4f6' }}
        >
          <ArrowLeft size={23} strokeWidth={2.2} />
        </button>
      </div>

      {/* Centered Avatar & Clear Status */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 18px 18px' }}>
        <div className="avatar avatar-lg">{getInitials(member.name)}</div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: '#fff', marginTop: 14, textAlign: 'center' }}>
          {member.name}
        </h1>

        <div style={{ marginTop: 10 }}>
          {member.status === 'paid' && (
            <span className="req-pill added" style={{ fontSize: 14, padding: '7px 16px' }}>
              <Check size={16} strokeWidth={3} /> Paid till {member.paidTill}
            </span>
          )}
          {member.status === 'unpaid' && (
            <span className="req-pill waiting" style={{ fontSize: 14, padding: '7px 16px' }}>
              <Clock size={15} strokeWidth={2.5} /> Not paid
            </span>
          )}
          {member.status === 'stopped' && (
            <span className="req-pill rejected" style={{ fontSize: 14, padding: '7px 16px' }}>
              <Pause size={14} strokeWidth={2.5} fill="currentColor" /> Stopped coming
            </span>
          )}
        </div>

        {member.status === 'unpaid' && member.daysLate && (
          <div style={{ color: '#f2994a', fontSize: 14.5, fontWeight: 700, marginTop: 10, textAlign: 'center' }}>
            {member.daysLate} days late
            {monthsDue > 1 ? ` (${monthsDue} months)` : ''}
          </div>
        )}
      </div>

      {/* OWNER SMART PAYMENT SECTION */}
      <div className="page-pad" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {/* 1) PAID MEMBER: Show clear "Paid till" card + optional Advance Payment (NO confusing Take Payment!) */}
        {isOwner && member.status === 'paid' && pendingBalance === 0 && (
          <div
            style={{
              background: '#112a1c',
              border: '1px solid rgba(66, 224, 120, 0.22)',
              borderRadius: 18,
              padding: '15px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontSize: 12.5, color: '#9ee8b7', fontWeight: 600 }}>Membership active</div>
                <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: '#42e078', marginTop: 2 }}>
                  Paid till {member.paidTill}
                </div>
              </div>
              <span className="status-circle paid" style={{ width: 32, height: 32 }}>
                <Check size={18} strokeWidth={3} />
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setAdvanceMonths(1);
                setSheetError(null);
                setSheet('advance');
              }}
              style={{
                width: '100%',
                marginTop: 14,
                padding: '12px 14px',
                borderRadius: 13,
                background: 'rgba(66, 224, 120, 0.14)',
                border: '1px solid rgba(66, 224, 120, 0.28)',
                color: '#d8fce4',
                fontSize: 14.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <CalendarPlus size={18} />
              <span>Pay next month in advance</span>
            </button>
          </div>
        )}

        {/* 2) UNPAID MEMBER (or has partial balance): Smart Due Card + Multi-month + 1-month + Custom */}
        {isOwner && (member.status === 'unpaid' || pendingBalance > 0) && (
          <div
            style={{
              background: '#251a11',
              border: '1px solid rgba(242, 153, 74, 0.26)',
              borderRadius: 18,
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 12.5, color: '#f3be8f', fontWeight: 600 }}>
                  {pendingBalance > 0 ? 'Balance left to pay' : isMultiMonthLate ? `Due for ${monthsDue} months` : 'Amount due'}
                </div>
                <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, color: '#f2994a', lineHeight: 1.1, marginTop: 2 }}>
                  {formatINR(totalDue)}
                </div>
              </div>
              {pendingBalance > 0 ? (
                <span className="req-pill waiting" style={{ fontSize: 12 }}>Partial paid</span>
              ) : isMultiMonthLate ? (
                <span className="req-pill waiting" style={{ fontSize: 12 }}>
                  {monthsDue} × {formatINR(monthlyRate)}
                </span>
              ) : null}
            </div>

            {/* Payment method quick selector */}
            <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
              {(['cash', 'upi', 'card'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  style={{
                    flex: 1,
                    padding: '6px 0',
                    borderRadius: 10,
                    fontSize: 12,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: payMethod === m ? '#fae042' : 'rgba(255,255,255,0.06)',
                    color: payMethod === m ? '#111214' : '#cbd0d8',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Primary Full Pay button */}
            <button
              type="button"
              disabled={busy}
              onClick={() => submitPayment('full')}
              style={{
                width: '100%',
                padding: '14px 16px',
                borderRadius: 13,
                background: '#24c665',
                color: '#061a0d',
                fontSize: 15.5,
                fontWeight: 800,
              }}
            >
              {pendingBalance > 0
                ? `Pay remaining ${formatINR(pendingBalance)}`
                : isMultiMonthLate
                ? `Pay ${monthsDue} months · ${formatINR(totalDue)}`
                : `Take payment ${formatINR(totalDue)}`}
            </button>

            {/* Secondary: 1 Month (when >30 days late) & Custom partial amount */}
            <div style={{ display: 'grid', gridTemplateColumns: isMultiMonthLate ? '1fr 1fr' : '1fr', gap: 8 }}>
              {isMultiMonthLate && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitPayment('one_month')}
                  style={{
                    padding: '12px 10px',
                    borderRadius: 12,
                    background: '#163824',
                    border: '1px solid rgba(66, 224, 120, 0.25)',
                    color: '#42e078',
                    fontSize: 13.5,
                    fontWeight: 700,
                  }}
                >
                  Pay 1 mo · {formatINR(monthlyRate)}
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setCustomAmount('');
                  setSheetError(null);
                  setSheet('custom');
                }}
                style={{
                  padding: '12px 10px',
                  borderRadius: 12,
                  background: '#2b2e33',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#f3f4f6',
                  fontSize: 13.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Wallet size={15} />
                <span>Custom amount</span>
              </button>
            </div>
          </div>
        )}

        {/* 3) STOPPED MEMBER: Clear restart option */}
        {isOwner && member.status === 'stopped' && pendingBalance === 0 && (
          <div
            style={{
              background: '#1b1d21',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 18,
              padding: 16,
              textAlign: 'center',
            }}
          >
            <div style={{ color: '#b0b5be', fontSize: 13.5, marginBottom: 12 }}>
              This member stopped coming. Last paid till <strong style={{ color: '#fff' }}>{member.paidTill}</strong>.
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleStopped}
              className="btn-yellow-full"
            >
              <RotateCcw size={17} strokeWidth={2.5} />
              <span>Restart membership</span>
            </button>
          </div>
        )}

        {/* WhatsApp Action */}
        <button
          type="button"
          onClick={handleWhatsApp}
          style={{
            width: '100%',
            padding: '14px 18px',
            borderRadius: 14,
            background: '#19a957',
            color: '#ffffff',
            fontSize: 15.5,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 9,
          }}
        >
          <WhatsAppIcon size={20} />
          {member.status === 'unpaid' ? 'Send WhatsApp reminder' : 'Send WhatsApp'}
        </button>

        {/* STAFF: "Paid to me" button right below Send WhatsApp reminder for unpaid members */}
        {!isOwner && (member.status === 'unpaid' || pendingBalance > 0) && (
          <button
            type="button"
            onClick={() => {
              setStaffStep('amount');
              setStaffMode('full');
              setCustomAmount('');
              setStaffPin('');
              setPayMethod('cash');
              setSheetError(null);
              setSheet('staff-collect');
            }}
            style={{
              width: '100%',
              padding: '15px 18px',
              borderRadius: 14,
              background: 'var(--yellow-bright)',
              color: '#111214',
              fontSize: 16,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 9,
            }}
          >
            <HandCoins size={21} strokeWidth={2.4} />
            <span>Paid to me</span>
          </button>
        )}
      </div>

      {/* Info Rows */}
      <div className="page-pad" style={{ marginTop: 24 }}>
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          {[
            { label: 'WhatsApp', value: member.phone },
            { label: 'Plan', value: member.plan },
            ...(isOwner && member.fee !== undefined ? [{ label: 'Plan Fee', value: formatINR(member.fee) }] : []),
            ...(isOwner && member.monthlyRate && (member.planMonths || 1) > 1
              ? [{ label: 'Monthly Rate', value: `${formatINR(member.monthlyRate)} / mo` }]
              : []),
            { label: 'Joined', value: member.joinedDate },
            { label: 'Paid till', value: member.paidTill },
            ...(isOwner && pendingBalance > 0 ? [{ label: 'Balance left', value: formatINR(pendingBalance) }] : []),
          ].map((row) => (
            <div
              key={row.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '15px 2px',
                borderBottom: '1px solid rgba(255,255,255,0.055)',
              }}
            >
              <span style={{ color: '#9ca0a8', fontSize: 15, fontWeight: 500 }}>{row.label}</span>
              <span
                className="tabular"
                style={{
                  color: row.label === 'Balance left' ? '#f2994a' : '#f6f7f8',
                  fontSize: 15.5,
                  fontWeight: 800,
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>

        {/* Toggle Stopped coming (only for active Paid/Unpaid members) */}
        {isOwner && member.status !== 'stopped' && (
          <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0 16px' }}>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleStopped}
              className="link-underline"
              style={{ fontSize: 14.5, fontWeight: 700, color: '#d1d5db' }}
            >
              Stopped coming
            </button>
          </div>
        )}

        {/* Payment History (Owner only) */}
        {isOwner && (
          <div style={{ marginTop: 22 }}>
            <h2 className="section-title" style={{ marginBottom: 10 }}>Payments</h2>
            {member.payments.length === 0 ? (
              <div style={{ color: '#7c828d', fontSize: 14, padding: '12px 0' }}>No payments recorded yet.</div>
            ) : (
              member.payments.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 2px',
                    borderBottom: '1px solid rgba(255,255,255,0.055)',
                  }}
                >
                  <div>
                    <div style={{ color: '#f3f4f6', fontSize: 15.5, fontWeight: 700 }}>
                      {p.date}{' '}
                      <span style={{ fontSize: 11, color: '#8f949d', textTransform: 'uppercase', marginLeft: 4 }}>
                        {p.method}
                      </span>
                    </div>
                    {p.note && <div style={{ color: '#8f949d', fontSize: 12.5, marginTop: 2 }}>{p.note}</div>}
                  </div>
                  <span className="tabular" style={{ color: '#42e078', fontSize: 16, fontWeight: 800 }}>
                    {formatINR(p.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Advance Payment Modal Sheet */}
      {sheet === 'advance' && (
        <div className="modal-backdrop" onClick={() => setSheet('none')}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h2 className="section-title">Pay in advance</h2>
              <button type="button" onClick={() => setSheet('none')} style={{ color: '#9ca0a8', padding: 4 }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ fontSize: 13.5, color: '#a9aeb8', marginBottom: 14 }}>
              Currently paid till <strong style={{ color: '#42e078' }}>{member.paidTill}</strong>. Advance months are added after that date.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
              {[1, 2, 3].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAdvanceMonths(m)}
                  style={{
                    padding: '12px 8px',
                    borderRadius: 13,
                    background: advanceMonths === m ? 'rgba(250, 224, 66, 0.16)' : '#23262b',
                    border: advanceMonths === m ? '1px solid #fae042' : '1px solid rgba(255,255,255,0.08)',
                    color: advanceMonths === m ? '#fae042' : '#f3f4f6',
                    fontWeight: 700,
                    fontSize: 13.5,
                  }}
                >
                  <div>{m} {m === 1 ? 'Month' : 'Months'}</div>
                  <div className="tabular" style={{ fontSize: 12, marginTop: 2, opacity: 0.9 }}>
                    {formatINR(m * monthlyRate)}
                  </div>
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {(['cash', 'upi', 'card'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: payMethod === m ? '#fae042' : '#23262b',
                    color: payMethod === m ? '#111214' : '#cbd0d8',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>

            {sheetError && <div style={{ color: '#f2994a', fontSize: 13, marginBottom: 10, fontWeight: 600 }}>{sheetError}</div>}

            <button
              type="button"
              disabled={busy}
              className="btn-yellow-full"
              onClick={() => submitPayment('advance', undefined, advanceMonths)}
            >
              {busy ? 'Saving...' : `Collect ${formatINR(advanceMonths * monthlyRate)}`}
            </button>

            <button
              type="button"
              onClick={() => {
                setCustomAmount('');
                setSheetError(null);
                setSheet('custom');
              }}
              style={{ width: '100%', marginTop: 10, padding: '10px', color: '#aeb3bc', fontSize: 13.5, fontWeight: 600 }}
            >
              Or enter a custom advance amount
            </button>
          </div>
        </div>
      )}

      {/* Custom / Partial Payment Modal Sheet */}
      {sheet === 'custom' && (
        <div className="modal-backdrop" onClick={() => setSheet('none')}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 className="section-title">Custom payment</h2>
              <button type="button" onClick={() => setSheet('none')} style={{ color: '#9ca0a8', padding: 4 }}>
                <X size={20} />
              </button>
            </div>

            {member.status === 'unpaid' && (
              <div style={{ fontSize: 13.5, color: '#f3be8f', marginBottom: 14 }}>
                Total due: <strong className="tabular">{formatINR(totalDue)}</strong>. Enter how much {member.name} paid today.
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Amount paid today (₹)</label>
              <input
                className="form-input tabular"
                style={{ fontSize: 22, fontWeight: 800 }}
                type="number"
                min="1"
                placeholder={member.status === 'unpaid' ? String(Math.round(totalDue / 2)) : String(monthlyRate)}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                autoFocus
              />
            </div>

            {member.status === 'unpaid' && customNumeric > 0 && (
              <div
                style={{
                  background: customRemainingPreview === 0 ? '#112a1c' : '#2a1c11',
                  borderRadius: 12,
                  padding: '10px 12px',
                  marginBottom: 14,
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: customRemainingPreview === 0 ? '#42e078' : '#f2994a',
                }}
              >
                {customRemainingPreview === 0
                  ? 'Full due will be cleared — member becomes Paid!'
                  : `Balance left after this: ${formatINR(customRemainingPreview)}`}
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {(['cash', 'upi', 'card'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    borderRadius: 10,
                    fontSize: 12.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: payMethod === m ? '#fae042' : '#23262b',
                    color: payMethod === m ? '#111214' : '#cbd0d8',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>

            {sheetError && <div style={{ color: '#f2994a', fontSize: 13, marginBottom: 10, fontWeight: 600 }}>{sheetError}</div>}

            <button
              type="button"
              disabled={busy || customNumeric <= 0}
              className="btn-yellow-full"
              onClick={() => submitPayment('custom', customNumeric)}
            >
              {busy ? 'Saving...' : `Save payment ${customNumeric > 0 ? formatINR(customNumeric) : ''}`}
            </button>
          </div>
        </div>
      )}

      {/* STAFF: "Paid to me" 2-Step Sheet (Amount -> 4-digit Login PIN Confirmation) */}
      {sheet === 'staff-collect' && (
        <div className="modal-backdrop" onClick={() => setSheet('none')}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 className="section-title">
                {staffStep === 'amount' ? 'Paid to me' : 'Enter your PIN'}
              </h2>
              <button type="button" onClick={() => setSheet('none')} style={{ color: '#9ca0a8', padding: 4 }}>
                <X size={20} />
              </button>
            </div>

            {staffStep === 'amount' ? (
              <>
                <div style={{ fontSize: 13.5, color: '#aeb3bc', marginBottom: 14 }}>
                  How much did <strong style={{ color: '#fff' }}>{member.name}</strong> pay you?
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                  <button
                    type="button"
                    onClick={() => { setStaffMode('full'); setSheetError(null); }}
                    style={{
                      padding: '13px 14px',
                      borderRadius: 13,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: staffMode === 'full' ? 'rgba(250,224,66,0.16)' : '#23262b',
                      border: staffMode === 'full' ? '1.5px solid #fae042' : '1px solid rgba(255,255,255,0.08)',
                      color: staffMode === 'full' ? '#fae042' : '#f3f4f6',
                      fontWeight: 700,
                      fontSize: 15,
                    }}
                  >
                    <span>
                      {pendingBalance > 0
                        ? 'Remaining balance'
                        : isMultiMonthLate
                        ? `Full (${monthsDue} months)`
                        : 'Full amount'}
                    </span>
                    <span className="tabular">{formatINR(totalDue)}</span>
                  </button>

                  {isMultiMonthLate && (
                    <button
                      type="button"
                      onClick={() => { setStaffMode('one_month'); setSheetError(null); }}
                      style={{
                        padding: '13px 14px',
                        borderRadius: 13,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: staffMode === 'one_month' ? 'rgba(250,224,66,0.16)' : '#23262b',
                        border: staffMode === 'one_month' ? '1.5px solid #fae042' : '1px solid rgba(255,255,255,0.08)',
                        color: staffMode === 'one_month' ? '#fae042' : '#f3f4f6',
                        fontWeight: 700,
                        fontSize: 15,
                      }}
                    >
                      <span>1 month only</span>
                      <span className="tabular">{formatINR(monthlyRate)}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => { setStaffMode('custom'); setSheetError(null); }}
                    style={{
                      padding: '13px 14px',
                      borderRadius: 13,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: staffMode === 'custom' ? 'rgba(250,224,66,0.16)' : '#23262b',
                      border: staffMode === 'custom' ? '1.5px solid #fae042' : '1px solid rgba(255,255,255,0.08)',
                      color: staffMode === 'custom' ? '#fae042' : '#f3f4f6',
                      fontWeight: 700,
                      fontSize: 15,
                    }}
                  >
                    <span>Other amount (custom)</span>
                    <span>₹...</span>
                  </button>
                </div>

                {staffMode === 'custom' && (
                  <div className="form-group">
                    <input
                      className="form-input tabular"
                      style={{ fontSize: 22, fontWeight: 800 }}
                      type="number"
                      min="1"
                      placeholder="Enter amount ₹"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      autoFocus
                    />
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                  {(['cash', 'upi'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      style={{
                        flex: 1,
                        padding: '9px 0',
                        borderRadius: 10,
                        fontSize: 13,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        background: payMethod === m ? '#42e078' : '#23262b',
                        color: payMethod === m ? '#061a0d' : '#cbd0d8',
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {sheetError && <div style={{ color: '#f2994a', fontSize: 13, marginBottom: 10, fontWeight: 600 }}>{sheetError}</div>}

                <button
                  type="button"
                  disabled={staffChosenAmount <= 0}
                  className="btn-yellow-full"
                  onClick={() => {
                    setStaffPin('');
                    setSheetError(null);
                    setStaffStep('pin');
                  }}
                >
                  Next · Confirm {staffChosenAmount > 0 ? formatINR(staffChosenAmount) : ''}
                </button>
              </>
            ) : (
              <>
                <div
                  style={{
                    background: '#23262b',
                    borderRadius: 14,
                    padding: '12px 14px',
                    marginBottom: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, color: '#9ca0a8' }}>Collecting from {member.name}</div>
                    <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: '#fae042' }}>
                      {formatINR(staffChosenAmount)}{' '}
                      <span style={{ fontSize: 12, color: '#9ca0a8', textTransform: 'uppercase' }}>{payMethod}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStaffStep('amount')}
                    style={{ fontSize: 12.5, color: '#cbd0d8', textDecoration: 'underline' }}
                  >
                    Change
                  </button>
                </div>

                <div style={{ textAlign: 'center', fontSize: 13.5, color: '#d1d5db', fontWeight: 600, marginBottom: 10 }}>
                  Enter your 4-digit login PIN to confirm
                </div>

                {sheetError && (
                  <div style={{ color: '#f2994a', textAlign: 'center', fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>
                    {sheetError}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 16 }}>
                  {[0, 1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        background: idx < staffPin.length ? '#fae042' : '#2b2e33',
                        border: idx < staffPin.length ? '2px solid #fae042' : '2px solid rgba(255,255,255,0.16)',
                      }}
                    />
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 9, maxWidth: 300, margin: '0 auto 14px' }}>
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSheetError(null);
                        if (staffPin.length < 4) setStaffPin((p) => p + d);
                      }}
                      style={{
                        height: 52,
                        borderRadius: 15,
                        background: '#23262b',
                        border: '1px solid rgba(255,255,255,0.08)',
                        fontFamily: 'var(--font-display)',
                        fontSize: 22,
                        fontWeight: 800,
                        color: '#fff',
                      }}
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStaffPin('')}
                    style={{ height: 52, borderRadius: 15, background: '#1a1c20', color: '#9ca0a8', fontSize: 13.5, fontWeight: 700 }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSheetError(null);
                      if (staffPin.length < 4) setStaffPin((p) => p + '0');
                    }}
                    style={{
                      height: 52,
                      borderRadius: 15,
                      background: '#23262b',
                      border: '1px solid rgba(255,255,255,0.08)',
                      fontFamily: 'var(--font-display)',
                      fontSize: 22,
                      fontWeight: 800,
                      color: '#fff',
                    }}
                  >
                    0
                  </button>
                  <button
                    type="button"
                    aria-label="Delete digit"
                    onClick={() => setStaffPin((p) => p.slice(0, -1))}
                    style={{ height: 52, borderRadius: 15, background: '#1a1c20', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Delete size={20} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busy || staffPin.length !== 4}
                  onClick={handleStaffCollectSubmit}
                  style={{
                    width: '100%',
                    padding: '15px 18px',
                    borderRadius: 16,
                    background: staffPin.length === 4 ? '#24c665' : '#1f3628',
                    color: staffPin.length === 4 ? '#061a0d' : '#6c9178',
                    fontSize: 16,
                    fontWeight: 800,
                  }}
                >
                  {busy ? 'Checking PIN...' : `Confirm · ${formatINR(staffChosenAmount)} paid to me`}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
