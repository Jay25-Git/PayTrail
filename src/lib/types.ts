export type Site = {
  id: string;
  name: string;
  location: string | null;
  is_active: boolean;
  created_at: string;
};

export type SiteSpend = {
  site_id: string;
  total: number;
  payment_count: number;
};

export type Category = {
  id: string;
  /** null = global starter category shared by every business */
  business_id: string | null;
  name: string;
  is_active: boolean;
  sort_order: number;
};

export type CategoryRule = {
  id: string;
  keyword: string;
  category_id: string;
};

export type Payee = {
  id: string;
  name: string;
  upi_id: string | null;
  phone: string | null;
  default_category_id: string | null;
  is_personal: boolean;
  total: number;
  payment_count: number;
};

export const TRANSACTION_STATUSES = ["paid", "verified", "pending", "failed"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const TRANSACTION_TYPES = ["expense", "advance", "reimbursement"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** "expense" is shown as "Direct": paid straight to the person or vendor for the work. */
export const TYPE_LABEL: Record<TransactionType, string> = {
  expense: "Direct",
  advance: "Advance",
  reimbursement: "Reimbursement",
};

export type Transaction = {
  id: string;
  amount: number;
  type: TransactionType;
  status: TransactionStatus;
  paid_at: string;
  utr: string | null;
  payee_id: string | null;
  site_id: string | null;
  category_id: string | null;
  note: string | null;
  screenshot_path: string | null;
  has_proof: boolean;
  needs_review: boolean;
  confidence: number | null;
  created_at: string;
  updated_at: string;
  payee: { id: string; name: string } | null;
  site: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
};

export type TransactionListResponse = {
  items: Transaction[];
  /** Rows matching the filters (all statuses). */
  count: number;
  /** Sum of matching rows with status paid or verified, in rupees. */
  total: number;
  page: number;
  pageSize: number;
};

export type ApiError = { error: string; existingId?: string };

export type StatsResponse = {
  today: { date: string; total: number; count: number };
  month: {
    month: string;
    /** Paid and verified, all types included. */
    total: number;
    count: number;
    /** Parts of the total that are advances and reimbursements, shown separately. */
    advances: number;
    reimbursements: number;
    /** Month total divided by days so far (current month). */
    dailyAverage: number;
  };
  lastMonth: { month: string; total: number; changePct: number | null };
  topCategory: { name: string; total: number } | null;
  topSite: { name: string; total: number } | null;
  needsReview: number;
  recent: Transaction[];
};

export type DailyResponse = {
  month: string;
  total: number;
  count: number;
  dailyAverage: number;
  /** One row per IST day that has spend, oldest first. */
  days: Array<{
    day: string;
    total: number;
    count: number;
    running: number;
    categories: Array<{ name: string; total: number }>;
  }>;
};

export type LedgerResponse = {
  total: number;
  count: number;
  byType: Record<TransactionType, { total: number; count: number }>;
  byCategory: Array<{ name: string; total: number; count: number }>;
  /** Newest first, capped at `limit`. */
  items: Transaction[];
  truncated: boolean;
};
