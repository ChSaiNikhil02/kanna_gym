import React, { useEffect, useState } from 'react';
import { Check, Clock, Pause, Plus } from 'lucide-react';
import { api } from '../api/client';
import { MemberCounts, MemberItem, MemberStatus, ViewMode } from '../types/gym';
import { getInitials } from '../utils/format';
import { StatusBadgeCircle } from './Icons';

interface MembersScreenProps {
  viewMode: ViewMode;
  filter: 'all' | MemberStatus;
  refreshKey: number;
  onChangeFilter: (f: 'all' | MemberStatus) => void;
  onSelectMember: (memberId: string) => void;
  onPrimaryAction: () => void;
}

const PAGE_SIZE = 50;

export const MembersScreen: React.FC<MembersScreenProps> = ({
  viewMode,
  filter,
  refreshKey,
  onChangeFilter,
  onSelectMember,
  onPrimaryAction,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [items, setItems] = useState<MemberItem[]>([]);
  const [counts, setCounts] = useState<MemberCounts>({ total: 0, paid: 0, unpaid: 0, stopped: 0 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Debounce search so 100k+ row GIN trigram searches stay buttery smooth
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listMembers({ status: filter, search: debouncedQuery, limit: PAGE_SIZE, offset: 0 })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setCounts(res.counts);
        setHasMore(res.pagination.hasMore);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, debouncedQuery, refreshKey]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await api.listMembers({
        status: filter,
        search: debouncedQuery,
        limit: PAGE_SIZE,
        offset: items.length,
      });
      setItems((prev) => [...prev, ...res.items]);
      setCounts(res.counts);
      setHasMore(res.pagination.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="screen-scroll">
      <div className="page-pad" style={{ paddingTop: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <h1 className="section-title-lg">Members</h1>
            <div style={{ color: '#9ca0a8', fontSize: 13.5, marginTop: 2, fontWeight: 500 }}>
              {counts.total.toLocaleString('en-IN')} people
            </div>
          </div>

          <button type="button" className="btn-yellow" onClick={onPrimaryAction}>
            <Plus size={17} strokeWidth={2.8} />
            <span>{viewMode === 'owner' ? 'Add member' : 'Ask to add'}</span>
          </button>
        </div>

        <input
          type="search"
          className="search-input"
          placeholder="Find by name or number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="filter-pills">
          <button
            type="button"
            className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => onChangeFilter('all')}
          >
            <span>All</span>
            <span className="tabular">{counts.total}</span>
          </button>

          <button
            type="button"
            className={`filter-pill ${filter === 'paid' ? 'active' : ''}`}
            onClick={() => onChangeFilter('paid')}
          >
            <Check size={15} strokeWidth={3} color={filter === 'paid' ? '#111214' : '#42e078'} />
            <span>Paid</span>
            <span className="tabular">{counts.paid}</span>
          </button>

          <button
            type="button"
            className={`filter-pill ${filter === 'unpaid' ? 'active' : ''}`}
            onClick={() => onChangeFilter('unpaid')}
          >
            <Clock size={14} strokeWidth={2.6} color={filter === 'unpaid' ? '#111214' : '#f2994a'} />
            <span>Not paid</span>
            <span className="tabular">{counts.unpaid}</span>
          </button>

          <button
            type="button"
            className={`filter-pill ${filter === 'stopped' ? 'active' : ''}`}
            onClick={() => onChangeFilter('stopped')}
          >
            <Pause size={13} strokeWidth={2.8} fill="currentColor" color={filter === 'stopped' ? '#111214' : '#9aa0a6'} />
            <span>Stopped</span>
            <span className="tabular">{counts.stopped}</span>
          </button>
        </div>

        <div style={{ marginTop: 14 }}>
          {loading ? (
            <div style={{ textAlign: 'center', color: '#8f949d', padding: '42px 16px', fontSize: 14.5 }}>
              Loading members...
            </div>
          ) : items.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#8f949d', padding: '42px 16px', fontSize: 14.5 }}>
              No matching members found.
            </div>
          ) : (
            <>
              {items.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="member-row"
                  onClick={() => onSelectMember(m.id)}
                >
                  <div className="avatar">{getInitials(m.name)}</div>
                  <div className="member-row-main">
                    <div className="member-name">{m.name}</div>
                    {m.status === 'paid' && <div className="member-sub">Paid till {m.paidTill}</div>}
                    {m.status === 'unpaid' && (
                      <div className="member-sub late">
                        {m.daysLate} days late
                        {viewMode === 'owner' && (m.pendingBalance || 0) > 0
                          ? ` · Bal ₹${(m.pendingBalance || 0).toLocaleString('en-IN')}`
                          : (m.monthsDue || 1) > 1
                          ? ` · ${m.monthsDue} mo due`
                          : ''}
                      </div>
                    )}
                    {m.status === 'stopped' && <div className="member-sub">Stopped coming</div>}
                  </div>
                  <StatusBadgeCircle status={m.status} />
                </button>
              ))}

              {hasMore && (
                <div style={{ padding: '16px 0 8px' }}>
                  <button
                    type="button"
                    className="btn-dark-rect"
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                  >
                    {loadingMore ? 'Loading...' : 'Load more members'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
