/** Kiểu dữ liệu dùng chung, phản chiếu hình dạng API của so-no-be. */

/** `single` = thêm lẻ một ngày, `range` = sinh ra từ khoảng ngày. */
export type EntryType = 'single' | 'range';

/** Tính chất giao dịch, độc lập với phạm vi ngày. Số tiền luôn là số dương. */
export type EntryKind = 'debt' | 'deduction';

export type DebtorSummary = {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  accessCode: string;
  active: boolean;
  createdAt: string;
  archivedAt: string | null;
  /** Ngày hẹn trả phần nợ chưa trả (tổng cả sổ); `null` = chưa hẹn. */
  dueDate: string | null;
  unsettled: number;
  settled: number;
  lastSettledAt: string | null;
  entryCount: number;
};

export type EntryJson = {
  id: string;
  date: string;
  category: string;
  /** Giá trị dương của khoản = unitAmount × quantity. */
  amount: number;
  entryKind: EntryKind;
  /** Đơn giá nhập vào (×1). */
  unitAmount: number;
  /** Số lượng (≥ 1). */
  quantity: number;
  /** Nguồn tạo khoản. */
  entryType: EntryType;
  /** Ngày bắt đầu của khoảng (null nếu khoản một ngày). */
  startDate: string | null;
  /** Ngày kết thúc của khoảng (null nếu khoản một ngày). */
  endDate: string | null;
  note: string;
  /** Có giá trị khi khoản này do một lần chốt MỘT PHẦN sinh ra (khoản còn nợ). */
  carryOfSettlementId: string | null;
  editable: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SettlementJson = {
  id: string;
  periodStart: string | null;
  periodEnd: string;
  /** Số tiền thực nhận. */
  amount: number;
  /** Tổng kỳ lúc chốt (bằng `amount` với lần chốt đủ). */
  periodAmount: number;
  /** Phần còn nợ đã chuyển thành khoản mới (0 = chốt đủ). */
  carriedAmount: number;
  entryCount: number;
  status: 'active' | 'void';
  voidReason: string | null;
  createdAt: string;
  voidedAt: string | null;
};

export type LedgerTotals = {
  unsettled: number;
  unsettledDebt: number;
  unsettledDeduction: number;
  settled: number;
  monthTotal: number;
  monthDebt: number;
  monthDeduction: number;
  unsettledCount: number;
  settlePreview: number;
  settlePreviewDebt: number;
  settlePreviewDeduction: number;
  settlePreviewCount: number;
};

export type DayGroup = {
  date: string;
  total: number;
  debtTotal: number;
  deductionTotal: number;
  count: number;
  entries: EntryJson[];
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  totalGroups: number;
  totalPages: number;
};

/** Ảnh QR nhận tiền chủ nợ tải lên (base64 lưu trong DB). */
export type PaymentQrJson = {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  note: string;
  image: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Con nợ tự báo đã chuyển khoản, chờ chủ nợ kiểm tra. */
export type ConfirmationJson = {
  id: string;
  amount: number;
  note: string;
  status: 'pending' | 'confirmed' | 'rejected';
  /** Phản hồi của chủ nợ, con nợ đọc được. */
  reply: string;
  declaredAt: string;
  resolvedAt: string | null;
};

/** Danh mục dùng chung cho mọi con nợ: tên + đơn giá cố định. */
export type CategoryJson = {
  id: string;
  name: string;
  unitPrice: number;
};

export type LedgerResponse = {
  debtor: DebtorSummary;
  today: string;
  watermark: string | null;
  latestSettlement: SettlementJson | null;
  totals: LedgerTotals;
  entries: EntryJson[];
  groups: DayGroup[];
  settlements: SettlementJson[];
  month: string | null;
  status: 'unsettled' | 'settled' | 'all';
  from: string | null;
  to: string | null;
  pagination: PaginationMeta;
  categories: string[];
  /** Danh mục dùng chung kèm đơn giá — chọn danh mục là tự điền giá. */
  categoryDefaults?: CategoryJson[];
  /** Các lần con nợ báo đã chuyển khoản (mới nhất trước). */
  confirmations?: ConfirmationJson[];
};

export type PublicEntry = {
  id: string;
  date: string;
  category: string;
  amount: number;
  entryKind: EntryKind;
  unitAmount: number;
  quantity: number;
  entryType: EntryType;
  startDate: string | null;
  endDate: string | null;
  note: string;
};

export type PublicLedgerResponse = {
  name: string;
  today: string;
  watermark: string | null;
  /** Ngày sớm nhất của phần còn nợ — mốc "trả nợ từ ngày" khi chuyển khoản. */
  debtFrom: string | null;
  latestSettlement: { periodEnd: string; amount: number } | null;
  totals: Pick<LedgerTotals, 'unsettled' | 'unsettledCount' | 'unsettledDebt' | 'unsettledDeduction' | 'settled' | 'monthTotal' | 'monthDebt' | 'monthDeduction'>;
  /** Lời báo đã chuyển khoản của chính con nợ này (kèm phản hồi của chủ nợ). */
  confirmations: ConfirmationJson[];
  entries: PublicEntry[];
  groups: { date: string; total: number; debtTotal: number; deductionTotal: number; count: number; entries: PublicEntry[] }[];
  settlements: {
    id: string;
    periodStart: string | null;
    periodEnd: string;
    amount: number;
    periodAmount: number;
    carriedAmount: number;
    entryCount: number;
    createdAt: string;
  }[];
  month: string | null;
  status: 'unsettled' | 'settled' | 'all';
  from: string | null;
  to: string | null;
  pagination: PaginationMeta;
};

export type SettlePreview = {
  ok: boolean;
  periodStart: string | null;
  periodEnd: string;
  amount: number;
  debtTotal: number;
  deductionTotal: number;
  entryCount: number;
  dayCount: number;
  code?: string;
  message?: string;
};

export type ApiErrorShape = {
  error?: { code?: string; message?: string; [key: string]: unknown };
};
