import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ExpenseIconType, PlanType } from '../types/gym';
import { formatINR, getPlanFee } from '../utils/format';

const PLANS: PlanType[] = ['1 Month', '3 Months', '6 Months', '1 Year'];

interface AddMemberModalProps {
  mode: 'owner-add' | 'staff-request';
  onClose: () => void;
  onSubmit: (data: { name: string; phone: string; planName: PlanType; paidNow: boolean }) => Promise<void>;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({ mode, onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState<PlanType>('1 Month');
  const [paidNow, setPaidNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fee = getPlanFee(plan);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), phone: phone.trim(), planName: plan, paidNow });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Could not save');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 className="section-title">{mode === 'owner-add' ? 'Add member' : 'Ask owner to add member'}</h2>
          <button type="button" onClick={onClose} style={{ color: '#9ca0a8', padding: 4 }}><X size={20} /></button>
        </div>

        {error && <div style={{ color: '#f2994a', fontSize: 13.5, marginBottom: 12, fontWeight: 600 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full name</label>
            <input className="form-input" placeholder="e.g., Srinivas Reddy" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </div>

          <div className="form-group">
            <label className="form-label">WhatsApp number</label>
            <input className="form-input" placeholder="10-digit phone number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>

          <div className="form-group">
            <label className="form-label">Plan</label>
            <div className="plan-chip-row">
              {PLANS.map((p) => (
                <button key={p} type="button" className={`plan-chip ${plan === p ? 'active' : ''}`} onClick={() => setPlan(p)}>
                  <span>{p}</span>
                  {mode === 'owner-add' && <span className="tabular">{formatINR(getPlanFee(p))}</span>}
                </button>
              ))}
            </div>
          </div>

          {mode === 'owner-add' && (
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: '#fff' }}>Fee paid today</div>
                <div style={{ fontSize: 12.5, color: '#8f949d' }}>Adds {formatINR(fee)} to today&apos;s collection</div>
              </div>
              <button type="button" className={`toggle-switch ${paidNow ? 'on' : ''}`} onClick={() => setPaidNow(!paidNow)}>
                <span className="toggle-knob" />
              </button>
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-yellow-full" style={{ marginTop: 8 }}>
            {submitting ? 'Saving...' : mode === 'owner-add' ? 'Add member' : 'Send request to owner'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface AddExpenseModalProps {
  onClose: () => void;
  onSubmit: (data: { title: string; amount: number; categorySlug: ExpenseIconType }) => Promise<void>;
}

const EXPENSE_CATEGORIES: Array<{ id: ExpenseIconType; label: string }> = [
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'water', label: 'Water cans' },
  { id: 'electricity', label: 'Electricity' },
  { id: 'equipment', label: 'Maintenance' },
  { id: 'salary', label: 'Staff salary' },
  { id: 'rent', label: 'Rent' },
  { id: 'other', label: 'Other' },
];

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({ onClose, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categorySlug, setCategorySlug] = useState<ExpenseIconType>('cleaning');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !numeric || numeric <= 0) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ title: title.trim(), amount: numeric, categorySlug });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Could not save');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 className="section-title">Add expense</h2>
          <button type="button" onClick={onClose} style={{ color: '#9ca0a8', padding: 4 }}><X size={20} /></button>
        </div>

        {error && <div style={{ color: '#f2994a', fontSize: 13.5, marginBottom: 12, fontWeight: 600 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">What did you spend on?</label>
            <input className="form-input" placeholder="e.g., Cleaning, Water cans" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus required />
          </div>

          <div className="form-group">
            <label className="form-label">Amount (₹)</label>
            <input className="form-input" type="number" min="1" placeholder="500" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>

          <div className="form-group">
            <label className="form-label">Type</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {EXPENSE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`filter-pill ${categorySlug === c.id ? 'active' : ''}`}
                  style={{ fontSize: 12.5, padding: '7px 12px' }}
                  onClick={() => {
                    setCategorySlug(c.id);
                    if (!title) setTitle(c.label);
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-yellow-full" style={{ marginTop: 8 }}>
            {submitting ? 'Saving...' : 'Save expense'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface AddStaffModalProps {
  onClose: () => void;
  onSubmit: (data: { name: string; role: string; phone: string; pin: string }) => Promise<void>;
}

export const AddStaffModal: React.FC<AddStaffModalProps> = ({ onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Trainer');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('1234');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), role: role.trim() || 'Trainer', phone: phone.trim(), pin });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Could not add staff');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 className="section-title">Add staff</h2>
          <button type="button" onClick={onClose} style={{ color: '#9ca0a8', padding: 4 }}><X size={20} /></button>
        </div>

        {error && <div style={{ color: '#f2994a', fontSize: 13.5, marginBottom: 12, fontWeight: 600 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Staff name</label>
            <input className="form-input" placeholder="e.g., Krishna Rao" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </div>

          <div className="form-group">
            <label className="form-label">Role</label>
            <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="Trainer">Trainer</option>
              <option value="Front desk">Front desk</option>
              <option value="Cleaner">Cleaner</option>
              <option value="Manager">Manager</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">WhatsApp number (used for login)</label>
            <input className="form-input" placeholder="10-digit phone number" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>

          <div className="form-group">
            <label className="form-label">4-digit Login PIN</label>
            <input className="form-input tabular" maxLength={4} pattern="\d{4}" placeholder="1234" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} required />
          </div>

          <button type="submit" disabled={submitting} className="btn-yellow-full" style={{ marginTop: 8 }}>
            {submitting ? 'Adding...' : 'Add staff member'}
          </button>
        </form>
      </div>
    </div>
  );
};
