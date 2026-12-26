import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, UserPlus, XCircle } from 'lucide-react';
import { api, readCache } from '../api/client';
import { MemberRequestItem } from '../types/gym';
import { getInitials } from '../utils/format';

interface StaffRequestsProps {
  refreshKey: number;
  onOpenRequestMember: () => void;
}

export const StaffRequests: React.FC<StaffRequestsProps> = ({ refreshKey, onOpenRequestMember }) => {
  const [requests, setRequests] = useState<MemberRequestItem[]>(() => readCache<MemberRequestItem[]>('requests') || []);
  const [loading, setLoading] = useState(() => !readCache('requests'));

  useEffect(() => {
    const c = readCache<MemberRequestItem[]>('requests');
    if (c) setRequests(c);
    else setLoading(true);
    api
      .listRequests()
      .then(setRequests)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return (
    <div className="screen-scroll">
      <div className="page-pad" style={{ paddingTop: 22 }}>
        <div style={{ marginBottom: 18 }}>
          <h1 className="section-title-lg">Requests</h1>
          <div style={{ color: '#9ca0a8', fontSize: 13.5, marginTop: 2, fontWeight: 500 }}>
            People you asked the owner to add
          </div>
        </div>

        <button type="button" className="btn-yellow-full" onClick={onOpenRequestMember}>
          <UserPlus size={20} strokeWidth={2.4} />
          <span>Ask owner to add member</span>
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 18 }}>
          {loading ? (
            <div style={{ color: '#8f949d', textAlign: 'center', padding: '32px 16px' }}>Loading requests...</div>
          ) : requests.length === 0 ? (
            <div style={{ color: '#8f949d', textAlign: 'center', padding: '38px 16px', fontSize: 14.5 }}>
              No requests sent yet.
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="card"
                style={{ padding: 15, display: 'flex', alignItems: 'center', gap: 12 }}
              >
                <div className="avatar">{getInitials(req.name)}</div>
                <div className="member-row-main">
                  <div className="member-name" style={{ fontSize: 16 }}>{req.name}</div>
                  <div className="member-sub" style={{ fontSize: 13 }}>
                    {req.plan}, {req.dateLabel}
                  </div>
                </div>

                {req.status === 'waiting' && (
                  <span className="req-pill waiting">
                    <Clock size={14} strokeWidth={2.5} />
                    <span>Waiting</span>
                  </span>
                )}
                {req.status === 'added' && (
                  <span className="req-pill added">
                    <CheckCircle2 size={14} strokeWidth={2.5} />
                    <span>Added</span>
                  </span>
                )}
                {req.status === 'rejected' && (
                  <span className="req-pill rejected">
                    <XCircle size={14} strokeWidth={2.3} />
                    <span>Not added</span>
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
