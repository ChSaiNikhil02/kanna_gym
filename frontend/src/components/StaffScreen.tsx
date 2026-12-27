import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, readCache } from '../api/client';
import { StaffMemberItem } from '../types/gym';
import { getInitials, GYM_NAME, openWhatsApp } from '../utils/format';
import { WhatsAppIcon } from './Icons';
import { DumbbellLoader } from './DumbbellLoader';

interface StaffScreenProps {
  refreshKey: number;
  onOpenAddStaff: () => void;
  onToast: (msg: string) => void;
}

export const StaffScreen: React.FC<StaffScreenProps> = ({ refreshKey, onOpenAddStaff, onToast }) => {
  const [staff, setStaff] = useState<StaffMemberItem[]>(() => readCache<StaffMemberItem[]>('staff-list') || []);
  const [loading, setLoading] = useState(() => !readCache('staff-list'));

  useEffect(() => {
    const c = readCache<StaffMemberItem[]>('staff-list');
    if (c) setStaff(c);
    else setLoading(true);
    api
      .listStaff()
      .then(setStaff)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const handleToggle = async (id: string) => {
    const updated = await api.toggleStaff(id);
    setStaff((prev) => prev.map((s) => (s.id === id ? updated : s)));
    onToast(updated.active ? `${updated.name} can now log in` : `${updated.name} access turned off`);
  };

  const activeCount = staff.filter((s) => s.active).length;

  return (
    <div className="screen-scroll">
      <div className="page-pad" style={{ paddingTop: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <div>
            <h1 className="section-title-lg">Staff</h1>
            <div style={{ color: '#9ca0a8', fontSize: 13.5, marginTop: 2, fontWeight: 500 }}>
              {activeCount} of {staff.length} working now
            </div>
          </div>

          <button type="button" className="btn-yellow" onClick={onOpenAddStaff}>
            <Plus size={17} strokeWidth={2.8} />
            <span>Add staff</span>
          </button>
        </div>

        {loading ? (
          <DumbbellLoader label="Loading staff..." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {staff.map((s) => (
              <div key={s.id} className="card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 14, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <div className="avatar" style={{ width: 46, height: 46, fontSize: 14.5 }}>
                    {getInitials(s.name)}
                  </div>
                  <div className="member-row-main">
                    <div className="member-name" style={{ fontSize: 17 }}>{s.name}</div>
                    <div className="member-sub" style={{ fontSize: 13.5 }}>
                      {s.role}, {s.phone}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wa-circle-btn"
                    aria-label={`Message ${s.name} on WhatsApp`}
                    onClick={() => openWhatsApp(s.phone, `Hi ${s.name}, message from ${GYM_NAME}.`)}
                  >
                    <WhatsAppIcon size={19} />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 14 }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#f3f4f6' }}>Can use the app</div>
                    <div style={{ fontSize: 12.5, color: '#8f949d', marginTop: 2 }}>
                      {s.active ? 'Working now' : 'Not working now'}
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={s.active}
                    aria-label={`Toggle app access for ${s.name}`}
                    className={`toggle-switch ${s.active ? 'on' : ''}`}
                    onClick={() => handleToggle(s.id)}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
