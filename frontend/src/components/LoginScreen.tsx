import React, { useState } from 'react';
import { ArrowLeft, Delete, Eye, EyeOff, Lock, ShieldCheck, Users } from 'lucide-react';
import { GYM_NAME } from '../utils/format';

export type LoginScreenMode = 'select' | 'admin' | 'staff';

interface LoginScreenProps {
  mode: LoginScreenMode;
  onChangeMode: (mode: LoginScreenMode) => void;
  onAdminLogin: (identifier: string, password: string) => Promise<void>;
  onStaffLogin: (phone: string, pin: string) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  mode,
  onChangeMode,
  onAdminLogin,
  onStaffLogin,
}) => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [staffPhone, setStaffPhone] = useState('');
  const [pin, setPin] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onAdminLogin(adminId, password);
    } catch (err) {
      setError((err as Error).message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleStaffSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (pin.length !== 4) {
      setError('Enter your 4-digit PIN');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onStaffLogin(staffPhone, pin);
    } catch (err) {
      setError((err as Error).message || 'Login failed');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const pressDigit = (d: string) => {
    setError(null);
    if (pin.length < 4) setPin((p) => p + d);
  };

  return (
    <div style={{ minHeight: '100vh', background: '#0c0d0f', display: 'flex', flexDirection: 'column' }}>
      {/* Hero Top */}
      <div
        className="hero-card"
        style={{
          backgroundImage: 'url(/hero-bg.jpg)',
          minHeight: mode === 'select' ? 270 : 180,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div className="hero-content">
          {mode !== 'select' && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                onChangeMode('select');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#f3f4f6',
                fontSize: 13.5,
                fontWeight: 600,
                background: 'rgba(255,255,255,0.1)',
                padding: '7px 13px',
                borderRadius: 999,
                marginBottom: 16,
              }}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
          )}

          <div className="gym-title" style={{ fontSize: 14, letterSpacing: '0.04em', color: '#fae042' }}>
            {GYM_NAME}
          </div>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: mode === 'select' ? 36 : 30,
              fontWeight: 800,
              lineHeight: 1.08,
              color: '#fff',
              marginTop: 8,
            }}
          >
            {mode === 'select' && 'Welcome'}
            {mode === 'admin' && 'Owner Login'}
            {mode === 'staff' && 'Staff Login'}
          </h1>
          <p style={{ color: '#c4c9d2', fontSize: 14, marginTop: 6, maxWidth: 260, lineHeight: 1.4 }}>
            {mode === 'select' && 'Choose your login to continue'}
            {mode === 'admin' && 'Manage members, accounts, expenses & staff'}
            {mode === 'staff' && 'Enter your phone number and 4-digit PIN'}
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="page-pad" style={{ flex: 1, paddingTop: 18, paddingBottom: 32 }}>
        {mode === 'select' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <button
              type="button"
              className="card card-press"
              onClick={() => onChangeMode('admin')}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                padding: '22px 18px',
                textAlign: 'left',
                borderColor: 'rgba(250, 224, 66, 0.25)',
                background: 'linear-gradient(135deg, #1b1912 0%, #16181b 100%)',
              }}
            >
              <span
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  background: 'var(--yellow-bright)',
                  color: '#111214',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ShieldCheck size={30} strokeWidth={2.3} />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: '#fff' }}>
                  Owner Login
                </div>
                <div style={{ fontSize: 13.5, color: '#aeb3bc', marginTop: 3 }}>
                  Dashboard, Members, Accounts & Staff
                </div>
              </div>
            </button>

            <button
              type="button"
              className="card card-press"
              onClick={() => onChangeMode('staff')}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                padding: '22px 18px',
                textAlign: 'left',
                borderColor: 'rgba(66, 224, 120, 0.25)',
                background: 'linear-gradient(135deg, #112319 0%, #16181b 100%)',
              }}
            >
              <span
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  background: '#24c665',
                  color: '#071b0e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Users size={28} strokeWidth={2.4} />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: '#fff' }}>
                  Staff Login
                </div>
                <div style={{ fontSize: 13.5, color: '#aeb3bc', marginTop: 3 }}>
                  Simple view — Members & Add Requests
                </div>
              </div>
            </button>

            <div
              style={{
                marginTop: 14,
                padding: '13px 15px',
                borderRadius: 14,
                background: '#141619',
                border: '1px solid rgba(255,255,255,0.06)',
                fontSize: 12.5,
                color: '#8f949d',
                lineHeight: 1.5,
              }}
            >
              <div style={{ color: '#e5e7eb', fontWeight: 700, marginBottom: 4 }}>Demo Accounts (after DB seed)</div>
              <div>Owner: <strong style={{ color: '#fae042' }}>9848000001</strong> / <strong style={{ color: '#fae042' }}>admin123</strong></div>
              <div>Staff (Ramesh): <strong style={{ color: '#42e078' }}>9848012345</strong> / PIN <strong style={{ color: '#42e078' }}>1234</strong></div>
            </div>
          </div>
        )}

        {mode === 'admin' && (
          <form onSubmit={handleAdminSubmit}>
            {error && (
              <div
                style={{
                  background: '#2a1c11',
                  border: '1px solid rgba(242,153,74,0.35)',
                  color: '#f2994a',
                  padding: '11px 14px',
                  borderRadius: 13,
                  fontSize: 13.5,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Owner Phone or Email</label>
              <input
                className="form-input"
                placeholder="9848000001 or owner@kannagym.com"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  type={showPw ? 'text' : 'password'}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ paddingRight: 44 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label="Show password"
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#9ca0a8',
                  }}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-yellow-full" disabled={loading} style={{ marginTop: 8 }}>
              <Lock size={17} strokeWidth={2.5} />
              <span>{loading ? 'Signing in...' : 'Sign in as Owner'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminId('9848000001');
                setPassword('admin123');
                setError(null);
              }}
              style={{
                width: '100%',
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px dashed rgba(255,255,255,0.16)',
                color: '#cbd0d8',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Fill demo owner credentials
            </button>
          </form>
        )}

        {mode === 'staff' && (
          <form onSubmit={handleStaffSubmit}>
            {error && (
              <div
                style={{
                  background: '#2a1c11',
                  border: '1px solid rgba(242,153,74,0.35)',
                  color: '#f2994a',
                  padding: '11px 14px',
                  borderRadius: 13,
                  fontSize: 13.5,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Your Phone Number</label>
              <input
                className="form-input tabular"
                style={{ fontSize: 18, fontWeight: 700, padding: '14px 16px' }}
                placeholder="10-digit phone number"
                inputMode="tel"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ textAlign: 'center', marginBottom: 10 }}>
                4-Digit PIN
              </label>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 16 }}>
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: idx < pin.length ? '#42e078' : '#2b2e33',
                      border: idx < pin.length ? '2px solid #42e078' : '2px solid rgba(255,255,255,0.14)',
                      transition: 'all 0.14s ease',
                    }}
                  />
                ))}
              </div>

              {/* Big touch-friendly numeric keypad for uneducated staff */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, maxWidth: 300, margin: '0 auto' }}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => pressDigit(d)}
                    style={{
                      height: 54,
                      borderRadius: 16,
                      background: '#1c1f23',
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
                  onClick={() => setPin('')}
                  style={{
                    height: 54,
                    borderRadius: 16,
                    background: '#17191c',
                    color: '#9ca0a8',
                    fontSize: 13.5,
                    fontWeight: 700,
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => pressDigit('0')}
                  style={{
                    height: 54,
                    borderRadius: 16,
                    background: '#1c1f23',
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
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  aria-label="Delete digit"
                  style={{
                    height: 54,
                    borderRadius: 16,
                    background: '#17191c',
                    color: '#f3f4f6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Delete size={20} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || pin.length !== 4}
              style={{
                width: '100%',
                marginTop: 10,
                padding: '15px 18px',
                borderRadius: 16,
                background: pin.length === 4 ? '#24c665' : '#1f3628',
                color: pin.length === 4 ? '#061a0d' : '#6c9178',
                fontSize: 16,
                fontWeight: 800,
              }}
            >
              {loading ? 'Opening...' : 'Open Staff App'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStaffPhone('9848012345');
                setPin('1234');
                setError(null);
              }}
              style={{
                width: '100%',
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px dashed rgba(255,255,255,0.16)',
                color: '#cbd0d8',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Fill demo staff credentials (Ramesh)
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
