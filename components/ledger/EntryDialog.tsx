'use client';

import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RemoveIcon from '@mui/icons-material/Remove';
import Autocomplete from '@mui/material/Autocomplete';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useEffect, useMemo, useState } from 'react';
import AmountField from './AmountField';
import { DateField } from '@/components/ui/DateField';
import { statusToggleGroupSx } from '@/components/ui/softBlock';
import { apiFetch } from '@/lib/client-api';
import { formatDateVn, formatVnd } from '@/lib/format';
import type { CategoryJson, EntryJson, EntryKind } from '@/lib/types';

type Props = {
  open: boolean;
  onClose: () => void;
  debtorId: string;
  /** null = thêm mới, có giá trị = sửa. */
  entry: EntryJson | null;
  categories: string[];
  /** Danh mục dùng chung kèm đơn giá — chọn là tự điền giá. */
  categoryDefaults?: CategoryJson[];
  today: string;
  onSaved: (message: string) => void;
  /** Ngày gợi ý khi thêm mới (nút + trong một ngày cụ thể). */
  initialDate?: string;
  /** Ngày bắt đầu khoảng gợi ý — có khi ngày đó đang là khoản theo khoảng. */
  initialStartDate?: string | null;
};

type Mode = 'single' | 'range';

/** POST trả thêm `createdCount` khi thêm nhiều khoản. */
type SaveResponse = { entry: EntryJson; createdCount?: number };

/** Một dòng nhập trong dialog — mỗi dòng thành một khoản. */
type Row = {
  key: string;
  category: string;
  /** Đơn giá, chuỗi chữ số. */
  digits: string;
  quantity: string;
  entryKind: EntryKind;
  note: string;
};

let rowSeq = 0;

function emptyRow(): Row {
  rowSeq += 1;
  return { key: `row-${rowSeq}`, category: '', digits: '', quantity: '1', entryKind: 'debt', note: '' };
}

/** Số ngày trong [from, to], tính cả hai đầu (lịch UTC cho khỏi lệch múi giờ). */
function rangeDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86_400_000) + 1;
}

function unitOf(row: Row): number {
  return Number(row.digits) || 0;
}

function qtyOf(row: Row): number {
  return Math.max(1, Math.floor(Number(row.quantity) || 1));
}

function amountOf(row: Row): number {
  return unitOf(row) * qtyOf(row);
}

export default function EntryDialog({
  open,
  onClose,
  debtorId,
  entry,
  categories,
  categoryDefaults,
  today,
  onSaved,
  initialDate,
  initialStartDate,
}: Props) {
  const editing = Boolean(entry);
  const [mode, setMode] = useState<Mode>('single');
  const [date, setDate] = useState(today);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // Khoản đang gắn khoảng → mở đúng chế độ khoảng; khi thêm tiếp vào một ngày
    // đang là khoảng thì thừa hưởng luôn ngày bắt đầu của khoản trong ngày đó.
    const startHint = entry?.startDate ?? initialStartDate ?? null;
    setMode(startHint ? 'range' : 'single');
    setDate(entry?.date ?? initialDate ?? today);
    setFromDate(startHint ?? entry?.date ?? initialDate ?? today);
    setToDate(entry?.date ?? initialDate ?? today);
    setRows([
      entry
        ? {
            ...emptyRow(),
            category: entry.category,
            // Đơn giá hiển thị riêng; khoản cũ (chưa có unitAmount) thì lấy tổng.
            digits: String(Math.abs(entry.unitAmount ?? entry.amount)),
            quantity: String(entry.quantity ?? 1),
            entryKind: entry.entryKind ?? (entry.amount < 0 ? 'deduction' : 'debt'),
            note: entry.note ?? '',
          }
        : emptyRow(),
    ]);
    setError(null);
  }, [open, entry, today, initialDate, initialStartDate]);

  // Đơn giá theo danh mục dùng chung: chọn danh mục là điền sẵn giá.
  const priceByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of categoryDefaults ?? []) map.set(item.name, item.unitPrice);
    return map;
  }, [categoryDefaults]);

  // Danh sách chọn = danh mục dùng chung (có giá); client cũ chỉ có tên thì vẫn chạy.
  const categoryOptions = useMemo(() => {
    const base =
      categoryDefaults && categoryDefaults.length > 0 ? categoryDefaults.map((item) => item.name) : categories;
    // Khoản cũ có thể mang tên danh mục đã bị xoá — vẫn phải hiện trong ô chọn.
    if (!entry || base.includes(entry.category)) return base;
    return [entry.category, ...base];
  }, [categoryDefaults, categories, entry]);

  // Khoảng ngày chỉ để mô tả phạm vi — vẫn MỘT bản ghi cho mỗi khoản.
  const days = useMemo(() => (mode === 'range' ? rangeDays(fromDate, toDate) : 1), [mode, fromDate, toDate]);
  const debtTotal = rows.reduce((sum, row) => sum + (row.entryKind === 'debt' ? amountOf(row) : 0), 0);
  const deductionTotal = rows.reduce((sum, row) => sum + (row.entryKind === 'deduction' ? amountOf(row) : 0), 0);
  const total = debtTotal - deductionTotal;

  function patchRow(key: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addRow() {
    setRows((prev) => [...prev, emptyRow()]);
  }

  function removeRow(key: string) {
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((row) => row.key !== key)));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (mode === 'single') {
      if (!date) return setError('Chọn ngày phát sinh');
      if (date > today) return setError('Không được nhập ngày ở tương lai');
    } else {
      if (!fromDate || !toDate) return setError('Chọn đủ ngày bắt đầu và ngày kết thúc');
      if (fromDate > toDate) return setError('Ngày bắt đầu phải trước ngày kết thúc');
      if (toDate > today) return setError('Không được nhập ngày ở tương lai');
      if (days > 366) return setError('Mỗi lần chỉ thêm được tối đa 366 ngày');
    }

    for (const [index, row] of rows.entries()) {
      const label = rows.length > 1 ? `Khoản ${index + 1}: ` : '';
      if (!row.category.trim()) return setError(`${label}nhập danh mục`);
      if (!Number.isSafeInteger(Number(row.digits)) || Number(row.digits) <= 0) {
        return setError(`${label}nhập đơn giá là số nguyên dương`);
      }
      if (!Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1 || Number(row.quantity) > 1000) {
        return setError(`${label}số lượng phải là số nguyên từ 1 đến 1000`);
      }
      if (!Number.isSafeInteger(amountOf(row))) return setError(`${label}số tiền quá lớn`);
    }

    const items = rows.map((row) => ({
      category: row.category.trim(),
      entryKind: row.entryKind,
      unitAmount: unitOf(row),
      quantity: qtyOf(row),
      note: row.note.trim(),
    }));

    setSaving(true);
    const result = entry
      ? await apiFetch<SaveResponse>(`/api/entries/${entry.id}`, {
          method: 'PATCH',
          body: JSON.stringify(
            mode === 'range'
              ? // Sửa: ngày kết thúc nằm ở `date`, ngày bắt đầu ở `startDate`.
                { ...items[0], entryType: mode, date: toDate, startDate: fromDate }
              : { ...items[0], entryType: mode, date, startDate: null },
          ),
        })
      : await apiFetch<SaveResponse>(`/api/debtors/${debtorId}/entries`, {
          method: 'POST',
          body: JSON.stringify(mode === 'range' ? { fromDate, toDate, items } : { date, items }),
        });
    setSaving(false);

    if (!result.ok) {
      setError(result.message ?? 'Không lưu được khoản này');
      return;
    }

    const created = result.data?.createdCount ?? 1;
    if (entry) onSaved('Đã cập nhật khoản');
    else if (created > 1) onSaved(`Đã thêm ${created} khoản`);
    else onSaved('Đã thêm khoản');
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      component="form"
      onSubmit={submit}
      // Enter trong ô danh mục chỉ để chọn gợi ý. Dialog là <form> nên Enter ở
      // đó trước đây submit luôn và đóng modal ngay khi vừa chọn danh mục xong.
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-category-input]')) event.preventDefault();
      }}
    >
      <DialogTitle>{editing ? 'Sửa khoản' : 'Thêm khoản'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <ToggleButtonGroup
            exclusive
            size="small"
            value={mode}
            onChange={(_event, next: Mode | null) => {
              if (next) setMode(next);
            }}
            aria-label="Thêm một ngày hay nhiều ngày"
            sx={statusToggleGroupSx}
          >
            <ToggleButton value="single">Một ngày</ToggleButton>
            <ToggleButton value="range">Khoảng ngày</ToggleButton>
          </ToggleButtonGroup>

          {mode === 'single' ? (
            <DateField label="Ngày" value={date} onChange={setDate} max={today} fullWidth required />
          ) : (
            <Stack direction="row" spacing={1.5}>
              <DateField label="Từ ngày" value={fromDate} onChange={setFromDate} max={today} fullWidth required />
              <DateField label="Đến ngày" value={toDate} onChange={setToDate} max={today} fullWidth required />
            </Stack>
          )}

          {/* ---------- Danh sách khoản ---------- */}
          <Stack spacing={2}>
            {rows.map((row, index) => {
              // Khoản trừ dùng số tiền thực tế, kể cả khi chọn danh mục có giá sẵn.
              const lockedPrice = editing || row.entryKind === 'deduction' ? 0 : priceByCategory.get(row.category.trim()) ?? 0;
              const deduction = row.entryKind === 'deduction';
              const rowColor = deduction ? 'success' : 'primary';

              return (
              <Box
                key={row.key}
                sx={{
                  border: 1,
                  borderLeft: 4,
                  borderColor: `${rowColor}.main`,
                  bgcolor: (theme) => alpha(theme.palette[rowColor].main, 0.05),
                  borderRadius: 1,
                  p: 2,
                }}
              >
                <Stack spacing={1.5}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography variant="subtitle2" color="text.secondary">
                      {rows.length > 1 ? `Khoản ${index + 1}` : 'Khoản'}
                    </Typography>
                    {!editing && rows.length > 1 && (
                      <Tooltip title="Bỏ dòng này">
                        <IconButton
                          size="small"
                          aria-label={`Bỏ khoản ${index + 1}`}
                          onClick={() => removeRow(row.key)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>

                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={row.entryKind}
                    aria-label={`Loại giao dịch khoản ${index + 1}`}
                    disabled={saving}
                    onChange={(_event, next: EntryKind | null) => {
                      if (!next) return;
                      const suggested = priceByCategory.get(row.category.trim());
                      patchRow(row.key, {
                        entryKind: next,
                        ...(!editing && next === 'debt' && suggested ? { digits: String(suggested) } : null),
                      });
                    }}
                    sx={{
                      '& .MuiToggleButton-root': { gap: 0.5, fontWeight: 600 },
                      '& .MuiToggleButton-root[value="debt"].Mui-selected': {
                        color: 'primary.main',
                        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
                      },
                      '& .MuiToggleButton-root[value="deduction"].Mui-selected': {
                        color: 'success.main',
                        bgcolor: (theme) => alpha(theme.palette.success.main, 0.14),
                      },
                    }}
                  >
                    <ToggleButton value="debt"><AddIcon fontSize="small" />Khoản nợ</ToggleButton>
                    <ToggleButton value="deduction"><RemoveIcon fontSize="small" />Khoản trừ</ToggleButton>
                  </ToggleButtonGroup>
                  <Typography variant="caption" color={`${rowColor}.main`}>
                    {deduction
                      ? 'Nhập số dương. Khoản này sẽ tự động trừ khỏi số nợ, ví dụ tiền đặt đồ ăn hộ.'
                      : 'Nhập số dương. Khoản này sẽ được cộng vào số nợ.'}
                  </Typography>

                  <Autocomplete
                    freeSolo
                    options={categoryOptions}
                    value={row.category || null}
                    onChange={(_, value) => {
                      const name = value ?? '';
                      const suggested = priceByCategory.get(name.trim());
                      // Chọn danh mục là đơn giá tự điền theo danh mục chung.
                      patchRow(row.key, {
                        category: name,
                        ...(suggested ? { digits: String(suggested) } : null),
                      });
                    }}
                    // Gõ tên mới: vẫn nhận, khi lưu server tự thêm vào danh mục chung.
                    onInputChange={(_, value) => patchRow(row.key, { category: value })}
                    renderOption={(props, option) => {
                      const price = priceByCategory.get(option) ?? 0;
                      const { key, ...optionProps } = props as typeof props & { key: string };
                      return (
                        <Box component="li" key={key} {...optionProps} sx={{ display: 'flex', gap: 1 }}>
                          <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                            {option}
                          </Box>
                          {price > 0 && (
                            <Typography variant="caption" color="text.secondary">
                              {formatVnd(price)}₫
                            </Typography>
                          )}
                        </Box>
                      );
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        inputProps={{ ...params.inputProps, 'data-category-input': 'true' }}
                        label="Danh mục"
                        placeholder="Chọn danh mục…"
                        required
                        size="small"
                      />
                    )}
                  />
                  <Typography variant="caption" color="text.secondary">
                    {deduction ? (
                      <>Chọn hoặc nhập nội dung khoản trừ, rồi điền số tiền thực tế.</>
                    ) : lockedPrice > 0 ? (
                      <>Giá lấy theo danh mục. Thêm/sửa giá ở <a href="/admin/categories">Danh mục khoản</a>.</>
                    ) : editing ? (
                      <>Có thể điều chỉnh đơn giá của khoản đang sửa.</>
                    ) : row.category.trim() ? (
                      <>Danh mục mới — nhập đơn giá, khi lưu sẽ tự thêm vào <a href="/admin/categories">Danh mục khoản</a>.</>
                    ) : (
                      <>Gõ tên mới nếu chưa có trong danh sách — sẽ tự tạo danh mục khi lưu.</>
                    )}
                  </Typography>

                  <Stack direction="row" spacing={1.5}>
                    <Box sx={{ flex: 1 }}>
                      <AmountField
                        value={row.digits}
                        onChange={(digits) => patchRow(row.key, { digits })}
                        label="Đơn giá"
                        required
                        error={undefined}
                        readOnly={lockedPrice > 0}
                        helperText={
                          deduction
                            ? 'Số tiền dương cần trừ cho mỗi đơn vị'
                            : lockedPrice > 0
                            ? 'Giá theo danh mục — sửa ở trang Danh mục khoản'
                            : !editing && row.category.trim()
                              ? 'Đơn giá của danh mục mới'
                              : undefined
                        }
                      />
                    </Box>
                    <TextField
                      label="Số lượng"
                      type="number"
                      value={row.quantity}
                      onChange={(event) => patchRow(row.key, { quantity: event.target.value })}
                      slotProps={{ htmlInput: { min: 1, max: 1000, inputMode: 'numeric' } }}
                      sx={{ width: 110 }}
                    />
                  </Stack>

                  <TextField
                    label="Ghi chú"
                    value={row.note}
                    onChange={(event) => patchRow(row.key, { note: event.target.value })}
                    size="small"
                    inputProps={{ maxLength: 500 }}
                    fullWidth
                  />

                  <Typography variant="body2" color={`${rowColor}.main`} fontWeight={600}>
                    {deduction ? 'Trừ khỏi nợ: −' : 'Cộng vào nợ: +'}{formatVnd(amountOf(row))}₫
                  </Typography>
                </Stack>
              </Box>
              );
            })}
          </Stack>

          {!editing && (
            <Button startIcon={<AddIcon />} onClick={addRow} sx={{ alignSelf: 'flex-start' }}>
              Thêm khoản khác
            </Button>
          )}

          <Alert severity={total < 0 ? 'success' : 'info'} icon={false}>
            <Stack spacing={0.5} aria-live="polite">
              <Typography variant="body2">
                {mode === 'range'
                  ? `${rows.length} khoản cho khoảng ${formatDateVn(fromDate)} → ${formatDateVn(toDate)}${days > 0 ? ` (${days} ngày)` : ''}`
                  : `${rows.length} khoản ngày ${formatDateVn(date)}`}
              </Typography>
              <Typography variant="body2" color="primary.main">
                Tổng khoản nợ: +{formatVnd(debtTotal)}₫
              </Typography>
              <Typography variant="body2" color="success.main">
                Tổng khoản trừ: −{formatVnd(deductionTotal)}₫
              </Typography>
              <Typography variant="body2" fontWeight={700}>
                {total > 0 ? 'Nợ tăng' : total < 0 ? 'Nợ giảm' : 'Thay đổi số nợ'}: {formatVnd(Math.abs(total))}₫
              </Typography>
            </Stack>
          </Alert>

          {mode === 'range' && (
            <Typography variant="caption" color="text.secondary">
              Mỗi khoản là một bản ghi phủ cả khoảng, ghi vào ngày kết thúc. Muốn thêm khoản riêng cho một ngày trong
              khoảng thì thêm một khoản &quot;Một ngày&quot; với đúng ngày đó.
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>
          Huỷ
        </Button>
        <Button type="submit" variant="contained" disabled={saving}>
          {saving ? 'Đang lưu…' : rows.length > 1 && !editing ? `Lưu ${rows.length} khoản` : 'Lưu'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
