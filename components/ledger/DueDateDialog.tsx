'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { DateField } from '@/components/ui/DateField';
import { apiFetch } from '@/lib/client-api';
import { dueInfo } from '@/lib/due';
import { formatVnd, todayVn } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  debtorId: string;
  debtorName: string;
  /** Ngày hẹn hiện tại, `null` = chưa hẹn. */
  dueDate: string | null;
  /** Tổng nợ chưa trả — chỉ để hiện cho rõ hẹn trả cái gì. */
  unsettled: number;
  onSaved: (message: string) => void;
};

/**
 * Đặt/xoá ngày hẹn trả cho TỔNG nợ chưa trả của con nợ (không phải từng khoản).
 */
export default function DueDateDialog({ open, onClose, debtorId, debtorName, dueDate, unsettled, onSaved }: Props) {
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDate(dueDate ?? '');
    setError(null);
  }, [open, dueDate]);

  async function save(value: string | null) {
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/api/debtors/${debtorId}`, {
      method: 'PATCH',
      body: JSON.stringify({ dueDate: value }),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message ?? 'Không lưu được ngày hẹn trả');
      return;
    }
    onSaved(value ? 'Đã đặt ngày hẹn trả' : 'Đã bỏ ngày hẹn trả');
    onClose();
  }

  const preview = date ? dueInfo(date, todayVn()) : null;

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" component="form" onSubmit={(event) => { event.preventDefault(); void save(date || null); }}>
      <DialogTitle>Hẹn trả tiền</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <Typography variant="body2" color="text.secondary">
            Ngày hẹn áp cho <strong>tổng nợ chưa trả</strong> của {debtorName}
            {unsettled > 0 ? ` (${formatVnd(unsettled)}₫)` : ''} — không gắn theo từng khoản.
          </Typography>

          <DateField label="Ngày hẹn trả" value={date} onChange={setDate} fullWidth />

          {preview && (
            <Typography variant="body2" color="text.secondary">
              {preview.state === 'overdue'
                ? `Đã quá hạn ${Math.abs(preview.days ?? 0)} ngày.`
                : preview.state === 'today'
                  ? 'Đến hạn hôm nay.'
                  : `Còn ${preview.days} ngày nữa.`}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {dueDate && (
          <Button color="inherit" onClick={() => void save(null)} disabled={saving} sx={{ mr: 'auto', color: 'text.secondary' }}>
            Bỏ hẹn
          </Button>
        )}
        <Button onClick={onClose} disabled={saving}>
          Huỷ
        </Button>
        <Button type="submit" variant="contained" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
