'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import AmountField from './AmountField';
import BalanceBreakdown from './BalanceBreakdown';
import MoneyText from './MoneyText';
import { DateField } from '@/components/ui/DateField';
import { apiFetch } from '@/lib/client-api';
import { formatDateVn, formatVnd, nextDay } from '@/lib/format';
import type { SettlePreview } from '@/lib/types';

type Props = {
  open: boolean;
  onClose: () => void;
  debtorId: string;
  today: string;
  watermark: string | null;
  onSettled: () => void;
  onRejected: (message: string) => void;
};

/**
 * Dialog chốt đã thanh toán (BRIEF §4.3):
 * kỳ = sau lần chốt trước → ngày chốt (W ≤ D ≤ T), kèm tổng tiền / số khoản / số ngày.
 *
 * Số tiền đã nhận mặc định bằng tổng kỳ nhưng sửa được: con nợ trả trước một
 * phần thì phần còn lại được ghi thành khoản "Còn nợ sau chốt".
 */
export default function SettleDialog({ open, onClose, debtorId, today, watermark, onSettled, onRejected }: Props) {
  const [date, setDate] = useState(today);
  const [preview, setPreview] = useState<SettlePreview | null>(null);
  const [amountText, setAmountText] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDate(today);
    setError(null);
    setAmountText('');
  }, [open, today]);

  useEffect(() => {
    if (!open || !date) return;
    let cancelled = false;
    setLoading(true);

    apiFetch<SettlePreview>(`/api/debtors/${debtorId}/settle?periodEnd=${encodeURIComponent(date)}`).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (!result.ok || !result.data) {
        setPreview(null);
        setError(result.message ?? 'Không tính được kỳ chốt');
        return;
      }
      setPreview(result.data);
      // Mặc định chốt đủ kỳ; chủ nợ sửa lại nếu mới nhận một phần.
      setAmountText(result.data.ok ? String(result.data.amount) : '');
    });

    return () => {
      cancelled = true;
    };
  }, [open, date, debtorId]);

  const total = preview?.ok ? preview.amount : 0;
  const received = amountText ? Number(amountText) : 0;
  // Kỳ không có số dư (tổng ≤ 0) thì chỉ chốt đủ, không chia phần được.
  const partialAllowed = total > 0;
  const overTotal = Boolean(amountText) && received > total;
  const carried = Math.max(total - received, 0);
  const amountError = overTotal ? `Không được lớn hơn tổng kỳ (${formatVnd(total)}₫)` : undefined;
  const canConfirm =
    Boolean(preview?.ok) && total >= 0 && (!partialAllowed || (Boolean(amountText) && received > 0 && !overTotal));

  async function confirm() {
    if (!preview?.ok || !canConfirm) return;
    setSaving(true);
    setError(null);

    const payload: Record<string, unknown> = { periodEnd: date, expectedWatermark: watermark ?? '' };
    if (partialAllowed) payload.amount = received;

    const result = await apiFetch<{ settlement: { amount: number; carriedAmount: number } }>(
      `/api/debtors/${debtorId}/settle`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    setSaving(false);

    if (!result.ok) {
      if (result.code === 'STALE_WATERMARK') {
        onRejected(result.message ?? 'Sổ đã thay đổi, vui lòng tải lại');
        onClose();
        return;
      }
      setError(result.message ?? 'Không chốt được');
      return;
    }

    onSettled();
    onClose();
  }

  const periodLabel = watermark ? `sau ${formatDateVn(watermark)}` : 'từ đầu sổ';

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Chốt đã thanh toán</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            Không xoá khoản nào. Sau khi chốt, các khoản tới ngày chốt được coi là đã trả. Nếu con nợ mới trả{' '}
            <strong>một phần</strong>, phần còn lại được ghi thành khoản “Còn nợ sau chốt”.
          </Alert>

          <DateField
            label="Ngày chốt"
            value={date}
            onChange={setDate}
            min={watermark ? nextDay(watermark) : undefined}
            max={today}
            helperText={`Kỳ tính: ${periodLabel} → ${formatDateVn(date)}`}
            fullWidth
          />

          <Box
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              p: 2,
              bgcolor: 'action.hover',
            }}
          >
            {loading ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={18} />
                <Typography variant="body2" color="text.secondary">
                  Đang tính kỳ…
                </Typography>
              </Stack>
            ) : preview?.ok ? (
              <Stack spacing={0.5}>
                <BalanceBreakdown debt={preview.debtTotal} deduction={preview.deductionTotal} />
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Số khoản
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {preview.entryCount}
                  </Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Số ngày
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {preview.dayCount}
                  </Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ pt: 0.5 }}>
                  <Typography variant="subtitle2">Sau khi trừ</Typography>
                  <MoneyText variant="h6" amount={preview.amount} suffix="₫" />
                </Stack>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {preview?.message ?? 'Chọn ngày để xem kỳ chốt'}
              </Typography>
            )}
          </Box>

          {partialAllowed && (
            <Stack spacing={1}>
              <AmountField
                label="Số tiền đã nhận"
                value={amountText}
                onChange={setAmountText}
                error={amountError}
                helperText="Mặc định bằng tổng kỳ. Sửa lại nếu con nợ mới trả một phần."
              />
              {carried > 0 && !overTotal && (
                <Alert severity="warning" icon={false}>
                  Con nợ còn nợ <strong>{formatVnd(carried)}₫</strong> — sẽ ghi thành khoản “Còn nợ sau chốt” ngày{' '}
                  {formatDateVn(date)}.
                </Alert>
              )}
            </Stack>
          )}

          {preview?.ok && total < 0 && (
            <Alert severity="success">
              Kỳ này dư {formatVnd(Math.abs(total))}₫ sau khi trừ. Chọn kỳ có đủ khoản nợ để bù trừ; số dư hiện tại được giữ lại.
            </Alert>
          )}

          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={confirm} disabled={saving || loading || !canConfirm}>
          {saving ? 'Đang chốt…' : 'Xác nhận chốt'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
