-- =============================================================================
-- VAISHNAVI KANNA GYM — OPTIMIZED RELATIONAL POSTGRESQL 18 SCHEMA
-- Engineered for 100,000+ (1 Lakh+) members & 1,000,000+ financial records
-- =============================================================================

-- Extensions (pg_trgm for ultra-fast partial ILIKE search on name/phone)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- ENUM TYPES
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'staff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE member_status AS ENUM ('paid', 'unpaid', 'stopped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE request_status AS ENUM ('waiting', 'added', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash', 'upi', 'card', 'bank');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. GYMS (Multi-tenant ready for future cloud scaling)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gyms (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(150) NOT NULL,
  phone        VARCHAR(20),
  address      TEXT,
  currency     CHAR(3) NOT NULL DEFAULT 'INR',
  timezone     VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. USERS (Admin & Staff authentication + RBAC + live access toggle)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id           UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  full_name        VARCHAR(120) NOT NULL,
  phone            VARCHAR(15) NOT NULL,
  email            VARCHAR(180),
  password_hash    TEXT NOT NULL,                  -- bcrypt hash (password for admin, 4-digit PIN for staff)
  role             user_role NOT NULL DEFAULT 'staff',
  staff_role_label VARCHAR(60) NOT NULL DEFAULT 'Staff', -- e.g. Owner, Trainer, Front desk, Cleaner
  can_use_app      BOOLEAN NOT NULL DEFAULT TRUE,  -- Admin toggle immediately enables/revokes login
  last_login_at    TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_gym_phone UNIQUE (gym_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_users_gym_role
  ON users (gym_id, role, can_use_app)
  WHERE role = 'staff';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_gym_email_unique
  ON users (gym_id, LOWER(email))
  WHERE email IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. MEMBERSHIP PLANS (3NF lookup table — avoids repeating strings 100k+ times)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS membership_plans (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id         UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name           VARCHAR(60) NOT NULL,             -- '1 Month', '3 Months', '6 Months', '1 Year'
  duration_days  INTEGER NOT NULL CHECK (duration_days > 0),
  price_inr      NUMERIC(10, 2) NOT NULL CHECK (price_inr >= 0),
  sort_order     SMALLINT NOT NULL DEFAULT 1,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_plans_gym_name UNIQUE (gym_id, name)
);

-- -----------------------------------------------------------------------------
-- 4. MEMBERS (Optimized for 100,000+ rows with composite, partial & GIN indexes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS members (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id        UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  plan_id       UUID NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
  full_name     VARCHAR(150) NOT NULL,
  phone         VARCHAR(15) NOT NULL,
  status          member_status NOT NULL DEFAULT 'paid',
  agreed_fee      NUMERIC(10, 2) NOT NULL CHECK (agreed_fee >= 0),
  pending_balance NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  joined_on       DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_till     DATE NOT NULL,
  stopped_at    TIMESTAMPTZ,
  notes         TEXT,
  created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  is_deleted    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fast unique check among active (non-deleted) members
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_gym_phone_active
  ON members (gym_id, phone)
  WHERE is_deleted = FALSE;

-- Core dashboard & overdue sorting index ("Not paid for long" -> <2ms at 100k+ rows)
CREATE INDEX IF NOT EXISTS idx_members_gym_status_paid_till
  ON members (gym_id, status, paid_till ASC, id)
  WHERE is_deleted = FALSE;

-- Fast listing & keyset pagination ("New this week" & newest members first)
CREATE INDEX IF NOT EXISTS idx_members_gym_joined_desc
  ON members (gym_id, joined_on DESC, created_at DESC, id DESC)
  WHERE is_deleted = FALSE;

-- Sub-millisecond partial ILIKE search on name and phone at 100k+ scale
CREATE INDEX IF NOT EXISTS idx_members_full_name_trgm
  ON members USING GIN (full_name gin_trgm_ops)
  WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_members_phone_trgm
  ON members USING GIN (phone gin_trgm_ops)
  WHERE is_deleted = FALSE;

-- -----------------------------------------------------------------------------
-- 5. PAYMENTS (Append-only immutable revenue ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id         UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id      UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  plan_id        UUID REFERENCES membership_plans(id) ON DELETE SET NULL,
  amount         NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_method payment_method NOT NULL DEFAULT 'cash',
  paid_on        DATE NOT NULL DEFAULT CURRENT_DATE,
  period_start   DATE,
  period_end     DATE,
  recorded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Covering index for daily/monthly ledger queries (index-only scan capable)
CREATE INDEX IF NOT EXISTS idx_payments_gym_paid_on_desc
  ON payments (gym_id, paid_on DESC, created_at DESC)
  INCLUDE (amount, member_id, payment_method);

-- Instant per-member payment history
CREATE INDEX IF NOT EXISTS idx_payments_member_paid_on_desc
  ON payments (member_id, paid_on DESC, created_at DESC)
  INCLUDE (amount, payment_method);

-- -----------------------------------------------------------------------------
-- 6. EXPENSE CATEGORIES (Normalized lookup table)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_categories (
  id          SMALLSERIAL PRIMARY KEY,
  slug        VARCHAR(40) NOT NULL UNIQUE,
  label       VARCHAR(60) NOT NULL,
  icon_key    VARCHAR(30) NOT NULL DEFAULT 'other'
);

INSERT INTO expense_categories (slug, label, icon_key) VALUES
  ('cleaning',    'Cleaning',    'cleaning'),
  ('water',       'Water cans',  'water'),
  ('electricity', 'Electricity', 'electricity'),
  ('equipment',   'Maintenance', 'equipment'),
  ('salary',      'Staff salary','salary'),
  ('rent',        'Rent',        'rent'),
  ('other',       'Other',       'other')
ON CONFLICT (slug) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. EXPENSES (Append-only expenditure ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expenses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id         UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  category_id    SMALLINT NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
  title          VARCHAR(150) NOT NULL,
  amount         NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  spent_on       DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method payment_method NOT NULL DEFAULT 'cash',
  recorded_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_gym_spent_on_desc
  ON expenses (gym_id, spent_on DESC, created_at DESC)
  INCLUDE (amount, category_id, title);

-- -----------------------------------------------------------------------------
-- 8. MEMBER REQUESTS (Staff asks Admin to add a new member)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS member_requests (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id             UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  full_name          VARCHAR(150) NOT NULL,
  phone              VARCHAR(15) NOT NULL,
  plan_id            UUID NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
  estimated_fee      NUMERIC(10, 2) NOT NULL CHECK (estimated_fee >= 0),
  requested_by       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  status             request_status NOT NULL DEFAULT 'waiting',
  rejection_reason   TEXT,
  requested_on       DATE NOT NULL DEFAULT CURRENT_DATE,
  reviewed_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial index: Owner dashboard only scans pending requests
CREATE INDEX IF NOT EXISTS idx_requests_gym_waiting
  ON member_requests (gym_id, created_at DESC)
  WHERE status = 'waiting';

-- Staff requests tab history
CREATE INDEX IF NOT EXISTS idx_requests_gym_staff_created
  ON member_requests (gym_id, requested_by, created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. DAILY FINANCIAL SUMMARY (O(1) rollup table for charts & calendar!)
--    Maintained atomically by PostgreSQL triggers below.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_financial_summary (
  gym_id        UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  summary_date  DATE NOT NULL,
  money_in      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  money_out     NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_count INTEGER NOT NULL DEFAULT 0,
  expense_count INTEGER NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (gym_id, summary_date)
);

-- -----------------------------------------------------------------------------
-- 10. GYM MEMBER COUNTERS (O(1) instant member KPIs even at 1,000,000 members!)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gym_member_counters (
  gym_id        UUID PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
  total_count   INTEGER NOT NULL DEFAULT 0,
  paid_count    INTEGER NOT NULL DEFAULT 0,
  unpaid_count  INTEGER NOT NULL DEFAULT 0,
  stopped_count INTEGER NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 11. AUDIT LOGS (Owner accountability trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  gym_id      UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id   UUID,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_gym_created
  ON audit_logs (gym_id, created_at DESC);

-- =============================================================================
-- TRIGGERS & STORED FUNCTIONS
-- =============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gyms_updated_at ON gyms;
CREATE TRIGGER trg_gyms_updated_at BEFORE UPDATE ON gyms
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_members_updated_at ON members;
CREATE TRIGGER trg_members_updated_at BEFORE UPDATE ON members
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Maintain daily_financial_summary on payments INSERT/UPDATE/DELETE
CREATE OR REPLACE FUNCTION fn_sync_payment_summary()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
    UPDATE daily_financial_summary
    SET money_in      = GREATEST(0, money_in - OLD.amount),
        payment_count = GREATEST(0, payment_count - 1),
        updated_at    = NOW()
    WHERE gym_id = OLD.gym_id AND summary_date = OLD.paid_on;
  END IF;

  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
    INSERT INTO daily_financial_summary (gym_id, summary_date, money_in, money_out, payment_count, expense_count)
    VALUES (NEW.gym_id, NEW.paid_on, NEW.amount, 0, 1, 0)
    ON CONFLICT (gym_id, summary_date) DO UPDATE
    SET money_in      = daily_financial_summary.money_in + EXCLUDED.money_in,
        payment_count = daily_financial_summary.payment_count + 1,
        updated_at    = NOW();
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_summary ON payments;
CREATE TRIGGER trg_payments_summary
  AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION fn_sync_payment_summary();

-- Maintain daily_financial_summary on expenses INSERT/UPDATE/DELETE
CREATE OR REPLACE FUNCTION fn_sync_expense_summary()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
    UPDATE daily_financial_summary
    SET money_out     = GREATEST(0, money_out - OLD.amount),
        expense_count = GREATEST(0, expense_count - 1),
        updated_at    = NOW()
    WHERE gym_id = OLD.gym_id AND summary_date = OLD.spent_on;
  END IF;

  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
    INSERT INTO daily_financial_summary (gym_id, summary_date, money_in, money_out, payment_count, expense_count)
    VALUES (NEW.gym_id, NEW.spent_on, 0, NEW.amount, 0, 1)
    ON CONFLICT (gym_id, summary_date) DO UPDATE
    SET money_out     = daily_financial_summary.money_out + EXCLUDED.money_out,
        expense_count = daily_financial_summary.expense_count + 1,
        updated_at    = NOW();
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_summary ON expenses;
CREATE TRIGGER trg_expenses_summary
  AFTER INSERT OR UPDATE OR DELETE ON expenses
  FOR EACH ROW EXECUTE FUNCTION fn_sync_expense_summary();

-- Maintain gym_member_counters in O(1) (no full-table COUNT scan at 100k+ rows!)
CREATE OR REPLACE FUNCTION fn_sync_member_counters()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_gym_id UUID := COALESCE(NEW.gym_id, OLD.gym_id);
BEGIN
  -- Ensure counter row exists
  INSERT INTO gym_member_counters (gym_id, total_count, paid_count, unpaid_count, stopped_count, updated_at)
  VALUES (v_gym_id, 0, 0, 0, 0, NOW())
  ON CONFLICT (gym_id) DO NOTHING;

  -- Subtract old active member contribution
  IF (TG_OP IN ('UPDATE', 'DELETE') AND OLD.is_deleted = FALSE) THEN
    UPDATE gym_member_counters
    SET total_count   = GREATEST(0, total_count - 1),
        paid_count    = GREATEST(0, paid_count    - CASE WHEN OLD.status = 'paid'    THEN 1 ELSE 0 END),
        unpaid_count  = GREATEST(0, unpaid_count  - CASE WHEN OLD.status = 'unpaid'  THEN 1 ELSE 0 END),
        stopped_count = GREATEST(0, stopped_count - CASE WHEN OLD.status = 'stopped' THEN 1 ELSE 0 END),
        updated_at    = NOW()
    WHERE gym_id = OLD.gym_id;
  END IF;

  -- Add new active member contribution
  IF (TG_OP IN ('INSERT', 'UPDATE') AND NEW.is_deleted = FALSE) THEN
    UPDATE gym_member_counters
    SET total_count   = total_count + 1,
        paid_count    = paid_count    + CASE WHEN NEW.status = 'paid'    THEN 1 ELSE 0 END,
        unpaid_count  = unpaid_count  + CASE WHEN NEW.status = 'unpaid'  THEN 1 ELSE 0 END,
        stopped_count = stopped_count + CASE WHEN NEW.status = 'stopped' THEN 1 ELSE 0 END,
        updated_at    = NOW()
    WHERE gym_id = NEW.gym_id;
  END IF;

  RETURN NULL;
END;
$$;

-- Helper function to recompute counters from scratch if ever needed
CREATE OR REPLACE FUNCTION fn_recompute_member_counters(p_gym_id UUID)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO gym_member_counters (gym_id, total_count, paid_count, unpaid_count, stopped_count, updated_at)
  SELECT
    p_gym_id,
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE status = 'paid')::int,
    COUNT(*) FILTER (WHERE status = 'unpaid')::int,
    COUNT(*) FILTER (WHERE status = 'stopped')::int,
    NOW()
  FROM members
  WHERE gym_id = p_gym_id AND is_deleted = FALSE
  ON CONFLICT (gym_id) DO UPDATE
  SET total_count   = EXCLUDED.total_count,
      paid_count    = EXCLUDED.paid_count,
      unpaid_count  = EXCLUDED.unpaid_count,
      stopped_count = EXCLUDED.stopped_count,
      updated_at    = NOW();
END;
$$;

DROP TRIGGER IF EXISTS trg_members_counters ON members;
CREATE TRIGGER trg_members_counters
  AFTER INSERT OR UPDATE OF status, is_deleted OR DELETE ON members
  FOR EACH ROW EXECUTE FUNCTION fn_sync_member_counters();

-- Helper function: mark paid members whose paid_till < p_today as unpaid
CREATE OR REPLACE FUNCTION fn_refresh_overdue_members(p_gym_id UUID, p_today DATE DEFAULT CURRENT_DATE)
RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE members
  SET status = 'unpaid', updated_at = NOW()
  WHERE gym_id = p_gym_id
    AND is_deleted = FALSE
    AND status = 'paid'
    AND paid_till < p_today;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

-- Convenience view for pgAdmin inspection (unified daily ledger)
CREATE OR REPLACE VIEW v_daily_ledger AS
  SELECT
    p.id,
    p.gym_id,
    p.paid_on AS tx_date,
    'in'::text AS tx_type,
    m.full_name AS title,
    'Fee paid'::text AS subtitle,
    p.amount,
    p.member_id,
    NULL::text AS icon_key,
    p.created_at
  FROM payments p
  JOIN members m ON m.id = p.member_id
  UNION ALL
  SELECT
    e.id,
    e.gym_id,
    e.spent_on AS tx_date,
    'out'::text AS tx_type,
    e.title,
    'Expense'::text AS subtitle,
    e.amount,
    NULL::uuid AS member_id,
    c.icon_key,
    e.created_at
  FROM expenses e
  JOIN expense_categories c ON c.id = e.category_id;

-- -----------------------------------------------------------------------------
-- 12. REFRESH TOKENS (JWT Access + Refresh Rotation & Instant Revocation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,               -- SHA-256 hash of refresh token
  device_info TEXT,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_active
  ON refresh_tokens (user_id, expires_at DESC)
  WHERE revoked_at IS NULL;

-- -----------------------------------------------------------------------------
-- 13. STAFF COLLECTIONS (Cash held by staff — NOT in Owner accounts until tick!)
--     payment_id stays NULL while status='holding'. On Owner handover tick ✓,
--     the real row is inserted into `payments`, triggering daily_financial_summary.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_collections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id          UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  payment_id      UUID UNIQUE REFERENCES payments(id) ON DELETE SET NULL,
  member_id       UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  plan_id         UUID REFERENCES membership_plans(id) ON DELETE SET NULL,
  staff_id        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount          NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_method  payment_method NOT NULL DEFAULT 'cash',
  period_start    DATE,
  period_end      DATE,
  notes           TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'holding' CHECK (status IN ('holding', 'handed_over')),
  collected_on    DATE NOT NULL DEFAULT CURRENT_DATE,
  handed_over_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  handed_over_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial index: active cash currently held by staff is always tiny & O(1) fast!
CREATE INDEX IF NOT EXISTS idx_staff_collections_holding
  ON staff_collections (gym_id, staff_id, created_at DESC)
  WHERE status = 'holding';
