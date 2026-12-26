import React from 'react';
import { Check, Clock, Pause, Sparkles, Droplets, Zap, Home, Wallet, Wrench, Receipt } from 'lucide-react';
import { ExpenseIconType, MemberStatus } from '../types/gym';

export const WhatsAppIcon: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <path d="M9.5 9.2c.2-.4.5-.4.7-.4h.5c.2 0 .4 0 .5.4l.6 1.4c.1.2 0 .4-.1.5l-.4.4c-.1.1-.2.3-.1.5.2.4.6 1 1.2 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.4-.5c.1-.2.3-.2.5-.1l1.3.6c.2.1.3.2.3.4 0 .3-.2 1-.6 1.3-.4.3-1 .5-1.6.4-.8-.1-1.9-.5-3-1.5-1.1-1-1.9-2.2-2.2-3-.2-.6-.1-1.3.1-1.7z" fill="currentColor" stroke="none" />
  </svg>
);

export const StatusBadgeCircle: React.FC<{ status: MemberStatus }> = ({ status }) => {
  if (status === 'paid') {
    return (
      <span className="status-circle paid" title="Paid">
        <Check size={14} strokeWidth={3} />
      </span>
    );
  }
  if (status === 'unpaid') {
    return (
      <span className="status-circle unpaid" title="Not paid">
        <Clock size={14} strokeWidth={2.8} />
      </span>
    );
  }
  return (
    <span className="status-circle stopped" title="Stopped">
      <Pause size={13} strokeWidth={2.8} fill="currentColor" />
    </span>
  );
};

export const ExpenseIconBadge: React.FC<{ iconType?: ExpenseIconType }> = ({ iconType = 'other' }) => {
  const renderIcon = () => {
    switch (iconType) {
      case 'cleaning':
        return <Sparkles size={17} strokeWidth={2.2} />;
      case 'water':
        return <Droplets size={17} strokeWidth={2.2} />;
      case 'electricity':
        return <Zap size={17} strokeWidth={2.2} />;
      case 'rent':
        return <Home size={17} strokeWidth={2.2} />;
      case 'salary':
        return <Wallet size={17} strokeWidth={2.2} />;
      case 'equipment':
        return <Wrench size={17} strokeWidth={2.2} />;
      default:
        return <Receipt size={17} strokeWidth={2.2} />;
    }
  };

  return (
    <span
      style={{
        width: 38,
        height: 38,
        borderRadius: '50%',
        background: '#2a1c11',
        border: '1px solid rgba(233, 138, 63, 0.2)',
        color: '#f2994a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {renderIcon()}
    </span>
  );
};
