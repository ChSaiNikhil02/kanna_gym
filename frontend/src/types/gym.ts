export type UserRole = 'admin' | 'staff';
export type ViewMode = 'owner' | 'staff';

export type OwnerTab = 'dashboard' | 'members' | 'accounts' | 'staff';
export type StaffTab = 'home' | 'members' | 'requests';

export type MemberStatus = 'paid' | 'unpaid' | 'stopped';
export type PlanType = '1 Month' | '3 Months' | '6 Months' | '1 Year';
export type PaymentMode = 'full' | 'one_month' | 'advance' | 'custom';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank';
export type RequestStatus = 'waiting' | 'added' | 'rejected';
export type ExpenseIconType = 'cleaning' | 'water' | 'electricity' | 'rent' | 'salary' | 'equipment' | 'other';

export interface AuthUser {
  id: string;
  gymId: string;
  gymName: string;
  fullName: string;
  phone: string;
  role: UserRole;
  staffRoleLabel: string;
}

export interface MemberCounts {
  total: number;
  paid: number;
  unpaid: number;
  stopped: number;
}

export interface MemberItem {
  id: string;
  name: string;
  phone: string;
  status: MemberStatus;
  plan: PlanType;
  fee?: number;
  monthlyRate?: number;
  pendingBalance?: number;
  totalDue?: number;
  joinedDate: string;
  paidTill: string;
  paidTillIso?: string;
  daysLate?: number;
  monthsDue?: number;
}

export interface PaymentRecord {
  id: string;
  date: string;
  isoDate: string;
  amount: number;
  method: string;
  note?: string;
}

export interface MemberDetailData extends MemberItem {
  notes?: string;
  planMonths?: number;
  grossDue?: number;
  nextAdvancePaidTill?: string;
  payments: PaymentRecord[];
}

export interface WeekChartBar {
  isoDate: string;
  label: string;
  isToday: boolean;
  moneyIn: number;
  moneyOut: number;
}

export interface MemberRequestItem {
  id: string;
  name: string;
  phone: string;
  plan: PlanType;
  fee?: number;
  requestedBy: string;
  dateLabel: string;
  status: RequestStatus;
}

export interface SpentTodayItem {
  id: string;
  title: string;
  amount: number;
  iconType: ExpenseIconType;
}

export interface NewMemberCard {
  id: string;
  name: string;
  joinedDate: string;
  joinedLabel: string;
}

export interface PlanItem {
  id: string;
  name: PlanType;
  durationDays: number;
  price?: number;
}

export interface StaffCollectionLineItem {
  id: string;
  memberName: string;
  amount: number;
  paymentMethod: string;
  dateLabel: string;
}

export interface StaffCollectionSummary {
  staffId: string;
  staffName: string;
  role: string;
  phone: string;
  total: number;
  count: number;
  items: StaffCollectionLineItem[];
}

export interface AdminDashboardData {
  todayIso: string;
  collectedToday: number;
  todayPaymentCount: number;
  spentToday: number;
  leftToday: number;
  monthIn: number;
  monthOut: number;
  counts: MemberCounts;
  weekChart: WeekChartBar[];
  pendingRequests: MemberRequestItem[];
  overdueMembers: Array<{
    id: string;
    name: string;
    phone: string;
    fee: number;
    daysLate: number;
    monthsDue?: number;
    pendingBalance?: number;
    totalDue?: number;
  }>;
  spentTodayItems: SpentTodayItem[];
  newThisWeek: NewMemberCard[];
  plans: PlanItem[];
  staffCollections: StaffCollectionSummary[];
}

export interface StaffHomeData {
  todayIso: string;
  counts: MemberCounts;
  overdueMembers: Array<{ id: string; name: string; phone: string; daysLate: number }>;
  plans: PlanItem[];
  myCollected: {
    total: number;
    count: number;
    items: StaffCollectionLineItem[];
  };
}

export interface MonthlyAccountsData {
  month: string;
  todayIso: string;
  daysInMonth: number;
  moneyIn: number;
  moneyOut: number;
  leftWithYou: number;
  daily: Array<{ isoDate: string; day: number; moneyIn: number; moneyOut: number }>;
}

export interface DailyTransactionItem {
  id: string;
  type: 'in' | 'out';
  title: string;
  subtitle: string;
  amount: number;
  memberId?: string;
  iconType?: ExpenseIconType;
}

export interface DayLedgerData {
  isoDate: string;
  isToday: boolean;
  moneyIn: number;
  moneyOut: number;
  transactions: DailyTransactionItem[];
}

export interface StaffMemberItem {
  id: string;
  name: string;
  role: string;
  phone: string;
  active: boolean;
  lastLoginAt?: string | null;
}
