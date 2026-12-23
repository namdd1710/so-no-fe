'use client';

import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TablePagination from '@mui/material/TablePagination';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '@/components/ConfirmDialog';
import DebtorDialog from './DebtorDialog';
import BalanceBreakdown from '@/components/ledger/BalanceBreakdown';
import DayEditDialog from '@/components/ledger/DayEditDialog';
import DayFolderList from '@/components/ledger/DayFolderList';
import DueDateChip from '@/components/ledger/DueDateChip';
import DueDateDialog from '@/components/ledger/DueDateDialog';
import EntryDialog from '@/components/ledger/EntryDialog';
import ConfirmationsPanel from './ConfirmationsPanel';
import MoneyText from '@/components/ledger/MoneyText';
import { DateField, MonthField } from '@/components/ui/DateField';
import SettleDialog from '@/components/ledger/SettleDialog';
import {
  filledFilterFieldSx,
  softIconButtonSx,
  softPaperSx,
  statusToggleGroupSx,
} from '@/components/ui/softBlock';
import { apiFetch } from '@/lib/client-api';
import { formatDateVn, formatDateTimeVn, formatMonthVn, formatVnd } from '@/lib/format';
import type { EntryJson, LedgerResponse, SettlementJson } from '@/lib/types';

type Props = { debtorId: string };

type Status = 'unsettled' | 'settled' | 'all';

type Snack = { open: boolean; message: string; severity: 'success' | 'error' | 'info' };

type FilterState = {
  status: Status;
  month: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
};

/** Số ngày mỗi trang — khớp giới hạn `pageSize` của API (1..50). */
const PAGE_SIZE_OPTIONS = [10, 20, 50];

function buildQuery(next: FilterState) {
  const params = new URLSearchParams();
  params.set('status', next.status);
  params.set('page', String(next.page));
  params.set('pageSize', String(next.pageSize));
  if (next.from || next.to) {
    if (next.from) params.set('from', next.from);
    if (next.to) params.set('to', next.to);
  } else if (next.month) {
    params.set('month', next.month);
  }
  return `?${params.toString()}`;
}

function periodLabel(month: string, from: string, to: string) {
  if (from || to) {
    if (from && to) return `${formatDateVn(from)} → ${formatDateVn(to)}`;
    if (from) return `từ ${formatDateVn(from)}`;
    return `đến ${formatDateVn(to)}`;
  }
  if (month) return formatMonthVn(month);
  return 'tất cả';
}

export default function DebtorDetailClient({ debtorId }: Props) {
  // Sổ tải từ trình duyệt qua `/api/debtors/:id` (thấy được trong DevTools), không
  // nhận sẵn từ server — lần nào vào màn cũng là dữ liệu mới nhất.
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [status, setStatus] = useState<Status>('unsettled');
  const [month, setMonth] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [snack, setSnack] = useState<Snack>({ open: false, message: '', severity: 'success' });

  // `date` = ngày gợi ý khi thêm mới, để nút + trong một ngày mở đúng ngày đó.
  const [entryDialog, setEntryDialog] = useState<{
    open: boolean;
    entry: EntryJson | null;
    date: string;
    /** Ngày bắt đầu khoảng, khi thêm tiếp vào một ngày đang là khoảng. */
    startDate: string | null;
  }>({
    open: false,
    entry: null,
    date: '',
    startDate: null,
  });
  const [settleOpen, setSettleOpen] = useState(false);
  const [debtorDialogOpen, setDebtorDialogOpen] = useState(false);
  const [dueDialogOpen, setDueDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EntryJson | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [dayEdit, setDayEdit] = useState<{ date: string; entries: EntryJson[] } | null>(null);
  const [voidTarget, setVoidTarget] = useState<SettlementJson | null>(null);
  const [busy, setBusy] = useState(false);

  // Bộ lọc đang xem, giữ thêm trong ref để handler chạy ngoài closure của render mới
  // nhất (lúc mount, lúc trình duyệt khôi phục trang từ bfcache) vẫn tải đúng trang.
  const filtersRef = useRef<FilterState>({
    status: 'unsettled',
    month: '',
    from: '',
    to: '',
    page: 1,
    pageSize: 10,
  });

  const notify = (message: string, severity: Snack['severity'] = 'success') => setSnack({ open: true, message, severity });

  async function load(next: FilterState) {
    setLoading(true);
    const result = await apiFetch<LedgerResponse>(`/api/debtors/${debtorId}${buildQuery(next)}`);
    setLoading(false);

    if (!result.ok || !result.data) {
      if (result.status === 401) return window.location.replace('/admin/login');
      const message =
        result.status === 404 ? 'Không tìm thấy con nợ này — có thể đã bị xoá.' : result.message ?? 'Không tải được sổ';
      setLoadError(message);
      notify(message, 'error');
      return;
    }

    setLoadError(null);
    document.title = `${result.data.debtor.name} · Sổ Nợ`;
    setLedger(result.data);
    // Bỏ khỏi vùng chọn những khoản không còn hiển thị sau khi lọc/tải lại.
    const visible = new Set(result.data.entries.map((entry) => entry.id));
    setSelected((prev) => new Set([...prev].filter((id) => visible.has(id))));
    setStatus(result.data.status ?? next.status);
    setMonth(result.data.month ?? '');
    setFrom(result.data.from ?? '');
    setTo(result.data.to ?? '');
    setPage(result.data.pagination?.page ?? next.page);
    setPageSize(result.data.pagination?.pageSize ?? next.pageSize);
  }

  // Cứ vào màn là gọi lại server: Router Cache của Next có thể dùng lại bản RSC đã
  // dựng trước đó, nên danh sách sẽ thiếu khoản vừa thêm cho tới khi người dùng F5.
  const enteredAt = useRef(false);
  useEffect(() => {
    filtersRef.current = { status, month, from, to, page, pageSize };
  }, [status, month, from, to, page, pageSize]);

  useEffect(() => {
    if (enteredAt.current) return;
    enteredAt.current = true;
    void load(filtersRef.current);
  }, []);

  // Bấm Back/Forward thì trình duyệt có thể phục hồi nguyên trang từ bfcache — effect
  // mount không chạy lại, nên phải tự tải lại để không hiện danh sách cũ.
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      void load(filtersRef.current);
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  // Chưa có dữ liệu: chỉ hiện trạng thái tải/lỗi, sổ sẽ được API trả về ngay sau đó.
  if (!ledger) {
    return (
      <Stack spacing={2}>
        <a href="/admin" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <ArrowBackIcon fontSize="small" color="primary" />
          <Typography variant="body2" color="primary" fontWeight={600}>
            Danh sách con nợ
          </Typography>
        </a>
        <Paper elevation={0} sx={{ ...softPaperSx, p: 3 }}>
          {loadError ? (
            <Alert severity="error">{loadError}</Alert>
          ) : (
            <Stack direction="row" spacing={1.5} alignItems="center">
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Đang tải sổ…
              </Typography>
            </Stack>
          )}
        </Paper>
      </Stack>
    );
  }

  const { debtor, totals, watermark, groups, settlements, today, pagination } = ledger;
  const activeSettlements = settlements.filter((settlement) => settlement.status === 'active');

  function currentFilters(overrides: Partial<FilterState> = {}): FilterState {
    return {
      status,
      month,
      from,
      to,
      page,
      pageSize,
      ...overrides,
    };
  }

  /** Đổi số ngày mỗi trang → quay về trang 1 để không lạc trang. */
  function changePageSize(next: number) {
    setPageSize(next);
    setPage(1);
    void load(currentFilters({ pageSize: next, page: 1 }));
  }

  function changeStatus(next: Status | null) {
    if (!next) return;
    setStatus(next);
    setPage(1);
    void load(currentFilters({ status: next, page: 1 }));
  }

  function changeMonth(value: string) {
    setMonth(value);
    setFrom('');
    setTo('');
    setPage(1);
    void load(currentFilters({ month: value, from: '', to: '', page: 1 }));
  }

  function changeFrom(value: string) {
    setFrom(value);
    setMonth('');
    setPage(1);
    void load(currentFilters({ from: value, month: '', page: 1 }));
  }

  function changeTo(value: string) {
    setTo(value);
    setMonth('');
    setPage(1);
    void load(currentFilters({ to: value, month: '', page: 1 }));
  }

  function changePage(_event: unknown, nextZeroBased: number) {
    const nextPage = nextZeroBased + 1;
    setPage(nextPage);
    void load(currentFilters({ page: nextPage }));
  }

  function reload() {
    void load(currentFilters());
  }

  async function copyLink() {
    // Link phải dựng từ origin đang mở, không lấy shareUrl của BE: BE dựng link bằng
    // APP_BASE_URL, và biến đó dễ bị bỏ quên ở localhost → copy ra link chết.
    const shareUrl = `${window.location.origin}/s/${debtor.accessCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('Đã copy link của con nợ');
    } catch {
      notify(`Trình duyệt không cho copy. Link: ${shareUrl}`, 'info');
    }
  }

  async function toggleArchive() {
    const result = await apiFetch(`/api/debtors/${debtor.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ archived: debtor.active }),
    });
    if (!result.ok) return notify(result.message ?? 'Không cập nhật được', 'error');
    notify(debtor.active ? 'Đã lưu trữ con nợ' : 'Đã bỏ lưu trữ');
    reload();
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectMany(ids: string[], pick: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (pick) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function confirmBulkDelete() {
    const ids = [...selected];
    if (ids.length === 0) return;
    setBusy(true);
    const result = await apiFetch<{ deleted: number; skippedCount: number }>('/api/entries/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    setBusy(false);
    if (!result.ok) {
      notify(result.message ?? 'Không xoá được các khoản đã chọn', 'error');
      return;
    }
    const deleted = result.data?.deleted ?? 0;
    const skippedCount = result.data?.skippedCount ?? 0;
    setBulkDeleteOpen(false);
    setSelected(new Set());
    notify(
      skippedCount > 0
        ? `Đã xoá ${deleted} khoản; ${skippedCount} khoản thuộc kỳ đã chốt nên bỏ qua`
        : `Đã xoá ${deleted} khoản`,
      skippedCount > 0 ? 'info' : 'success',
    );
    reload();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    const result = await apiFetch(`/api/entries/${deleteTarget.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      notify(result.message ?? 'Không xoá được khoản', 'error');
      return;
    }
    setDeleteTarget(null);
    notify('Đã xoá khoản');
    reload();
  }

  async function confirmVoid(reason: string) {
    if (!voidTarget) return;
    setBusy(true);
    const result = await apiFetch(`/api/settlements/${voidTarget.id}`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    setBusy(false);
    if (!result.ok) {
      notify(result.message ?? 'Không huỷ được lần chốt', 'error');
      return;
    }
    setVoidTarget(null);
    notify('Đã huỷ lần chốt — tổng đã tính lại từ dữ liệu gốc');
    reload();
  }

  function entryActions(entry: EntryJson) {
    if (entry.carryOfSettlementId) {
      return (
        <Tooltip title="Khoản còn nợ do lần chốt một phần sinh ra. Huỷ lần chốt đó nếu muốn thay đổi.">
          <Typography variant="caption" color="text.secondary">
            Còn nợ
          </Typography>
        </Tooltip>
      );
    }
    if (!entry.editable) {
      return (
        <Tooltip title={`Khoản tạo trước lúc chốt kỳ ${formatDateVn(watermark)}. Huỷ chốt kỳ đó để sửa.`}>
          <Typography variant="caption" color="text.secondary">
            Đã chốt
          </Typography>
        </Tooltip>
      );
    }
    return (
      <Stack direction="row" spacing={0.25} justifyContent="flex-end">
        <Tooltip title="Sửa">
          <IconButton
            size="small"
            onClick={() => setEntryDialog({ open: true, entry, date: entry.date, startDate: entry.startDate })}
            aria-label="Sửa khoản"
          >
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Xoá">
          <IconButton size="small" onClick={() => setDeleteTarget(entry)} aria-label="Xoá khoản">
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    );
  }

  const emptyMessage = (() => {
    const period = periodLabel(month, from, to);
    if (status === 'unsettled') {
      return period === 'tất cả'
        ? 'Không có khoản chưa thanh toán.'
        : `Không có khoản chưa thanh toán trong ${period}.`;
    }
    if (status === 'settled') {
      return period === 'tất cả'
        ? 'Không có khoản đã thanh toán.'
        : `Không có khoản đã thanh toán trong ${period}.`;
    }
    return period === 'tất cả' ? 'Chưa có khoản nào. Bấm “Thêm khoản” để bắt đầu.' : `Không có khoản nào trong ${period}.`;
  })();

  return (
    <>
      <Stack spacing={2}>
        <a href="/admin" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <ArrowBackIcon fontSize="small" color="primary" />
          <Typography variant="body2" color="primary" fontWeight={600}>
            Danh sách con nợ
          </Typography>
        </a>

        {/* Một khối trắng như mockup: tên → tổng/CTA → lọc → ngày */}
        <Paper elevation={0} sx={{ ...softPaperSx, p: { xs: 2, sm: 2.5 } }}>
          <Stack spacing={2.25}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="h5" component="h1" sx={{ wordBreak: 'break-word' }}>
                    {debtor.name}
                  </Typography>
                  {!debtor.active && <Chip size="small" label="Đã lưu trữ" />}
                </Stack>
                {debtor.phone && (
                  <Typography variant="body2" color="text.secondary">
                    {debtor.phone}
                  </Typography>
                )}
                {debtor.note && (
                  <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                    {debtor.note}
                  </Typography>
                )}
              </Box>
              <Stack direction="row" spacing={0.75}>
                <Tooltip title="Copy link gửi con nợ">
                  <IconButton onClick={copyLink} aria-label="Copy link" sx={softIconButtonSx}>
                    <ContentCopyIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Sửa thông tin">
                  <IconButton onClick={() => setDebtorDialogOpen(true)} aria-label="Sửa con nợ" sx={softIconButtonSx}>
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={debtor.active ? 'Lưu trữ con nợ' : 'Bỏ lưu trữ'}>
                  <IconButton onClick={toggleArchive} aria-label="Lưu trữ con nợ" sx={softIconButtonSx}>
                    {debtor.active ? <ArchiveOutlinedIcon fontSize="small" /> : <UnarchiveOutlinedIcon fontSize="small" />}
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              alignItems={{ sm: 'center' }}
              justifyContent="space-between"
              sx={{ bgcolor: 'rgba(21, 101, 192, 0.06)', borderRadius: 1, px: 2, py: 1.5 }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary" display="block">
                  {totals.unsettled < 0 ? 'Đang dư sau khi trừ' : 'Nợ còn lại'}
                </Typography>
                <MoneyText variant="h5" component="p" amount={Math.abs(totals.unsettled)} suffix="₫" color="primary" fontWeight={700} sx={{ color: totals.unsettled < 0 ? 'success.main' : 'primary.main' }} />
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  <Chip size="small" label={`${totals.unsettledCount} khoản`} />
                  {watermark ? (
                    <Chip size="small" color="success" variant="outlined" label={`Đã chốt đến ${formatDateVn(watermark)}`} />
                  ) : (
                    <Chip size="small" variant="outlined" label="Chưa chốt lần nào" />
                  )}
                  <Chip size="small" variant="outlined" label={`Đã trả ${formatVnd(totals.settled)}₫`} />
                  <DueDateChip dueDate={debtor.dueDate} today={today} onClick={() => setDueDialogOpen(true)} />
                </Stack>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setEntryDialog({ open: true, entry: null, date: today, startDate: null })}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Thêm khoản
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => setSettleOpen(true)}
                  disabled={totals.settlePreviewCount === 0 || totals.settlePreview < 0}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Chốt · {formatVnd(totals.settlePreview)}₫
                </Button>
              </Stack>
            </Stack>

            <BalanceBreakdown debt={totals.unsettledDebt} deduction={totals.unsettledDeduction} />
            {totals.unsettled < 0 && (
              <Alert severity="success">
                Khoản trừ vượt khoản nợ {formatVnd(Math.abs(totals.unsettled))}₫. Số dư này được giữ lại để trừ vào nợ phát sinh sau.
              </Alert>
            )}

            <ConfirmationsPanel
              debtorId={debtor.id}
              items={ledger.confirmations ?? []}
              notify={notify}
              onChanged={reload}
            />

            {watermark && (
              <Alert severity="info" sx={{ borderRadius: 1 }}>
                Sổ đã chốt đến <strong>{formatDateVn(watermark)}</strong>. Khoản trong kỳ đã chốt bị khoá — trừ khoản
                cùng ngày chốt mà bạn tạo <em>sau</em> lúc chốt. Cần sửa khoản cũ thì huỷ chốt ở{' '}
                <em>Lịch sử thanh toán</em>.
              </Alert>
            )}

            <Divider />

            <Stack spacing={1.75}>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={status}
                onChange={(_event, next) => changeStatus(next)}
                aria-label="Lọc trạng thái thanh toán"
                sx={statusToggleGroupSx}
              >
                <ToggleButton value="unsettled">Chưa thanh toán</ToggleButton>
                <ToggleButton value="settled">Đã thanh toán</ToggleButton>
                <ToggleButton value="all">Tất cả</ToggleButton>
              </ToggleButtonGroup>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <MonthField
                  size="small"
                  label="Lọc theo tháng"
                  value={month}
                  onChange={changeMonth}
                  sx={{ width: { xs: '100%', sm: 190 }, ...filledFilterFieldSx }}
                />
                <DateField
                  size="small"
                  label="Từ ngày"
                  value={from}
                  onChange={changeFrom}
                  max={today}
                  sx={{ width: { xs: '100%', sm: 170 }, ...filledFilterFieldSx }}
                />
                <DateField
                  size="small"
                  label="Đến ngày"
                  value={to}
                  onChange={changeTo}
                  max={today}
                  sx={{ width: { xs: '100%', sm: 170 }, ...filledFilterFieldSx }}
                />
                <Box sx={{ flexGrow: 1, display: { xs: 'none', sm: 'block' } }} />
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="baseline"
                  flexWrap="wrap"
                  useFlexGap
                  sx={{ width: { xs: '100%', sm: 'auto' } }}
                >
                  {loading && <CircularProgress size={16} />}
                  <Typography variant="body2" color="text.secondary">
                    Sau khi trừ · {periodLabel(month, from, to)}:
                  </Typography>
                  <MoneyText amount={totals.monthTotal} suffix="₫" fontWeight={700} color="primary" sx={{ fontSize: '1.15rem', color: totals.monthTotal < 0 ? 'success.main' : 'primary.main' }} />
                </Stack>
              </Stack>
            </Stack>

            <BalanceBreakdown debt={totals.monthDebt} deduction={totals.monthDeduction} />

            {groups.length === 0 ? (
              <Alert severity="info" sx={{ borderRadius: 1 }}>
                {emptyMessage}
              </Alert>
            ) : (
              <>
                {selected.size > 0 && (
                  <Stack
                    direction="row"
                    spacing={1.5}
                    alignItems="center"
                    justifyContent="space-between"
                    flexWrap="wrap"
                    useFlexGap
                    sx={{ bgcolor: 'rgba(21, 101, 192, 0.06)', borderRadius: 1, px: 2, py: 1 }}
                  >
                    <Typography variant="body2">Đã chọn {selected.size} khoản</Typography>
                    <Button
                      size="small"
                      variant="contained"
                      color="error"
                      startIcon={<DeleteOutlineIcon />}
                      onClick={() => setBulkDeleteOpen(true)}
                    >
                      Xoá đã chọn
                    </Button>
                  </Stack>
                )}
                <DayFolderList
                  groups={groups}
                  renderActions={entryActions}
                  variant="embedded"
                  selection={{ selected, toggle: toggleSelect, toggleMany: toggleSelectMany }}
                  onAddToDay={(group) => {
                    // Thừa hưởng loại của ngày: ngày đang là khoảng thì mở sẵn chế độ khoảng
                    // với đúng ngày bắt đầu của khoản trong ngày, không rơi về "hôm nay".
                    const ranged = group.entries.filter((entry) => entry.startDate);
                    setEntryDialog({
                      open: true,
                      entry: null,
                      date: group.date,
                      startDate: ranged.length === group.entries.length && ranged.length > 0
                        ? ranged.map((entry) => entry.startDate!).sort()[0]!
                        : null,
                    });
                  }}
                  onEditDay={(group) => setDayEdit({ date: group.date, entries: group.entries })}
                />
                <TablePagination
                  component="div"
                  count={pagination?.totalGroups ?? 0}
                  page={Math.max(0, (page ?? 1) - 1)}
                  onPageChange={changePage}
                  rowsPerPage={pageSize}
                  rowsPerPageOptions={PAGE_SIZE_OPTIONS}
                  onRowsPerPageChange={(event) => changePageSize(Number(event.target.value))}
                  labelRowsPerPage="Số ngày mỗi trang"
                  labelDisplayedRows={({ from: rowFrom, to: rowTo, count }) =>
                    `${rowFrom}–${rowTo} / ${count !== -1 ? count : `hơn ${rowTo}`} ngày`
                  }
                  sx={{
                    width: '100%',
                    overflow: 'auto',
                    borderTop: 1,
                    borderColor: 'divider',
                    '.MuiTablePagination-toolbar': { flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.5, px: 0 },
                  }}
                />
              </>
            )}
          </Stack>
        </Paper>

        <Paper elevation={0} sx={{ ...softPaperSx, p: 2 }}>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
            Lịch sử thanh toán
          </Typography>
          {settlements.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Chưa có lần chốt nào.
            </Typography>
          ) : (
            <Stack divider={<Divider />}>
              {settlements.map((settlement) => {
                const isLatestActive = activeSettlements[0]?.id === settlement.id;
                return (
                  <Stack key={settlement.id} direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                    <Box sx={{ py: 1.25, minWidth: 0 }}>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <MoneyText amount={settlement.amount} suffix="₫" fontWeight={600} />
                        {settlement.carriedAmount > 0 && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={`Còn ${formatVnd(settlement.carriedAmount)}₫`}
                          />
                        )}
                        {settlement.status === 'void' && <Chip size="small" color="warning" label="Đã huỷ" />}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {settlement.periodStart ? `sau ${formatDateVn(settlement.periodStart)}` : 'từ đầu sổ'} →{' '}
                        {formatDateVn(settlement.periodEnd)} · {settlement.entryCount} khoản · chốt lúc{' '}
                        {formatDateTimeVn(settlement.createdAt)}
                      </Typography>
                      {settlement.status === 'void' && settlement.voidReason && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          Lý do: {settlement.voidReason}
                        </Typography>
                      )}
                    </Box>
                    {isLatestActive && (
                      <Button size="small" color="warning" onClick={() => setVoidTarget(settlement)} sx={{ mt: 1 }}>
                        Huỷ chốt
                      </Button>
                    )}
                  </Stack>
                );
              })}
            </Stack>
          )}
        </Paper>
      </Stack>

      <DueDateDialog
        open={dueDialogOpen}
        onClose={() => setDueDialogOpen(false)}
        debtorId={debtor.id}
        debtorName={debtor.name}
        dueDate={debtor.dueDate}
        unsettled={totals.unsettled}
        onSaved={(message) => {
          notify(message);
          reload();
        }}
      />

      <EntryDialog
        open={entryDialog.open}
        entry={entryDialog.entry}
        debtorId={debtor.id}
        categories={ledger.categories}
        categoryDefaults={ledger.categoryDefaults}
        today={today}
        initialDate={entryDialog.date}
        initialStartDate={entryDialog.startDate}
        onClose={() => setEntryDialog({ open: false, entry: null, date: today, startDate: null })}
        onSaved={(message) => {
          notify(message);
          reload();
        }}
      />

      <SettleDialog
        open={settleOpen}
        debtorId={debtor.id}
        today={today}
        watermark={watermark}
        onClose={() => setSettleOpen(false)}
        onSettled={() => {
          notify('Đã chốt thanh toán');
          reload();
        }}
        onRejected={(message) => {
          notify(message, 'error');
          reload();
        }}
      />

      <DebtorDialog
        open={debtorDialogOpen}
        debtor={debtor}
        onClose={() => setDebtorDialogOpen(false)}
        onSaved={(message) => {
          notify(message);
          reload();
        }}
      />

      <DayEditDialog
        open={Boolean(dayEdit)}
        debtorId={debtor.id}
        date={dayEdit?.date ?? today}
        entries={dayEdit?.entries ?? []}
        today={today}
        onClose={() => setDayEdit(null)}
        onSaved={(message) => {
          notify(message);
          setDayEdit(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={bulkDeleteOpen && selected.size > 0}
        title={`Xoá ${selected.size} khoản đã chọn?`}
        description="Các khoản sẽ bị ẩn khỏi sổ và khỏi mọi tổng số. Khoản thuộc kỳ đã chốt sẽ được bỏ qua và báo lại. Thao tác này không hoàn tác được trên giao diện."
        confirmLabel="Xoá khoản"
        confirmColor="error"
        busy={busy}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDelete}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xoá khoản này?"
        description={
          deleteTarget
            ? `${deleteTarget.entryKind === 'deduction' ? 'Khoản trừ' : 'Khoản nợ'} · ${deleteTarget.category} · ${formatVnd(Math.abs(deleteTarget.amount))}₫ ngày ${formatDateVn(deleteTarget.date)}. ${deleteTarget.entryKind === 'deduction' ? 'Xoá khoản trừ sẽ làm số nợ tăng lên.' : 'Xoá khoản nợ sẽ làm số nợ giảm xuống.'}`
            : undefined
        }
        confirmLabel="Xoá khoản"
        confirmColor="error"
        busy={busy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Huỷ lần chốt này?"
        description={
          voidTarget
            ? `Kỳ đến ${formatDateVn(voidTarget.periodEnd)} với ${formatVnd(voidTarget.amount)}₫. Không xoá dữ liệu — các khoản trở lại trạng thái chưa thanh toán.`
            : undefined
        }
        confirmLabel="Huỷ chốt"
        confirmColor="warning"
        reason={{ label: 'Lý do', defaultValue: 'Ghi nhầm' }}
        busy={busy}
        onClose={() => setVoidTarget(null)}
        onConfirm={confirmVoid}
      />

      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snack.severity}
          variant="filled"
          onClose={() => setSnack((current) => ({ ...current, open: false }))}
          sx={{ width: '100%' }}
        >
          {snack.message}
        </Alert>
      </Snackbar>
    </>
  );
}
