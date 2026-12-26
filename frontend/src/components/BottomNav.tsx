import React from 'react';
import { Home, Users, IdCard, Send } from 'lucide-react';
import { OwnerTab, StaffTab, ViewMode } from '../types/gym';

interface BottomNavProps {
  viewMode: ViewMode;
  ownerTab: OwnerTab;
  staffTab: StaffTab;
  onSelectOwnerTab: (tab: OwnerTab) => void;
  onSelectStaffTab: (tab: StaffTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  viewMode,
  ownerTab,
  staffTab,
  onSelectOwnerTab,
  onSelectStaffTab,
}) => {
  if (viewMode === 'staff') {
    const items: Array<{ id: StaffTab; label: string; icon: React.ReactNode }> = [
      { id: 'home', label: 'Home', icon: <Home size={20} strokeWidth={2.1} /> },
      { id: 'members', label: 'Members', icon: <Users size={20} strokeWidth={2.1} /> },
      { id: 'requests', label: 'Requests', icon: <Send size={19} strokeWidth={2.1} /> },
    ];

    return (
      <div className="bottom-nav-wrap">
        <nav className="bottom-nav staff-nav" aria-label="Staff navigation">
          {items.map((item) => {
            const active = staffTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => onSelectStaffTab(item.id)}
              >
                <span className="nav-icon-wrap">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  const ownerItems: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Home size={20} strokeWidth={2.1} /> },
    { id: 'members', label: 'Members', icon: <Users size={20} strokeWidth={2.1} /> },
    { id: 'accounts', label: 'Accounts', icon: <span className="rupee-nav-glyph">₹</span> },
    { id: 'staff', label: 'Staff', icon: <IdCard size={20} strokeWidth={2.1} /> },
  ];

  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav" aria-label="Owner navigation">
        {ownerItems.map((item) => {
          const active = ownerTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${active ? 'active' : ''}`}
              onClick={() => onSelectOwnerTab(item.id)}
            >
              <span className="nav-icon-wrap">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
