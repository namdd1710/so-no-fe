'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import DayFolderList from '@/components/ledger/DayFolderList';
import BalanceBreakdown from '@/components/ledger/BalanceBreakdown';
import MoneyText from '@/components/ledger/MoneyText';
import FakePayButton from '@/components/public/FakePayButton';
import MonthFilter from '@/components/public/MonthFilter';
import PaymentHistory from '@/components/public/PaymentHistory';
import PayQr from '@/components/public/PayQr';
import { softPaperSx } from '@/components/ui/softBlock';
import { apiFetch } from '@/lib/client-api';
import { formatDateVn, formatMonthVn } from '@/lib/format';
import type { PublicLedgerResponse } from '@/lib/types';

type Props = { code: string };

/** Sổ công khai tải bằng `/api/public/{code}` từ trình duyệt (thấy trong DevTools). */
export default function PublicLedgerClient({ code }: Props) {
  const searchParams = useSearchParams();
  const month = searchParams.get('month') ?? '';
  const page = searchParams.get('page') ?? '';

  const [data, setData] = useState<PublicLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Bộ lọc đang xem, giữ trong ref để handler chạy ngoài closure render mới nhất
  // (lúc mount, lúc trình duyệt khôi phục trang từ bfcache) vẫn tải đúng tháng/trang.
  const queryRef = useRef({ month, page });

  async function load(next: { month: string; page: string }) {
    const paramsQs = new URLSearchParams();
    if (next.month) paramsQs.set('month', next.month);
    if (next.page) paramsQs.set('page', next.page);
    // BE mặc định pageSize=10 và trang này không có pager → tránh cắt khoản.
    paramsQs.set('pageSize', '50');

    setLoading(true);
    const result = await apiFetch<PublicLedgerResponse>(
      `/api/public/${encodeURIComponent(code)}?${paramsQs.toString()}`,
    );
    setLoading(false);

    if (!result.ok || !result.data) {
      if (result.status === 404) {
        setNotFound(true);
        setLoadError(null);
        return;
      }
      setLoadError(result.message ?? 'Không tải được sổ nợ');
      return;
    }

    setNotFound(false);
    setLoadError(null);
    setData(result.data);
  }

  useEffect(() => {
    queryRef.current = { month, page };
  }, [month, page]);

  // Vào màn là tải lại; đổi tháng trên URL cũng tải lại theo tháng mới.
  useEffect(() => {
    void load({ month, page });
  }, [code, month, page]);

  // Back/Forward có thể phục hồi nguyên trang từ bfcache — effect mount không chạy
  // lại, nên phải tự tải lại để không hiện số liệu cũ.
  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      void load(queryRef.current);
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  if (notFound) {
    return (
      <Box sx={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', bgcolor: 'background.default' }}>
        <Container maxWidth="sm" sx={{ px: 2 }}>
          <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
            <Stack spacing={2} alignItems="center">
              <Typography variant="h5" component="h1">
                Không tìm thấy sổ nợ
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Đường dẫn không tồn tại hoặc đã bị gỡ.
              </Typography>
            </Stack>
          </Paper>
        </Container>
      </Box>
    );
  }

  if (!data) {
    return (
      <Container maxWidth="sm" sx={{ py: 6, px: 2 }}>
        <Paper elevation={0} sx={{ ...softPaperSx, p: 3 }}>
          {loadError ? (
            <Stack spacing={2} alignItems="flex-start">
              <Alert severity="error">{loadError}</Alert>
              <Button size="small" variant="outlined" onClick={() => void load(queryRef.current)}>
                Thử lại
              </Button>
            </Stack>
          ) : (
            <Stack direction="row" spacing={1.5} alignItems="center">
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Đang tải sổ nợ…
              </Typography>
            </Stack>
          )}
        </Paper>
      </Container>
    );
  }

  const hasDebt = data.totals.unsettled > 0;
  const hasCredit = data.totals.unsettled < 0;
  const periodLabel = month ? formatMonthVn(month) : 'tất cả';

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100dvh' }}>
      <Container maxWidth="sm" sx={{ px: { xs: 1.5, sm: 2 }, py: { xs: 2, sm: 4 } }}>
        <Stack spacing={2}>
          {/* Một khối trắng duy nhất như trang admin: tên → tổng → lọc → khoản theo ngày.
              Nhờ nền trắng mà các hàng tint xanh mới nổi (trước đây các khối rời
              nhau chỉ có viền, đặt trên canvas xám nên trông nhạt nhoà). */}
          <Paper elevation={0} sx={{ ...softPaperSx, p: { xs: 2, sm: 2.5 } }}>
            <Stack spacing={2.25}>
              {/* Chuyển tháng/trang thì giữ nội dung cũ và báo bằng thanh mảnh. */}
              {loading && <LinearProgress sx={{ borderRadius: 1 }} />}

              {loadError && <Alert severity="error">{loadError}</Alert>}

              {/* ---------- Header ---------- */}
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Sổ nợ
                </Typography>
                <Typography variant="h5" component="h1" sx={{ wordBreak: 'break-word' }}>
                  {data.name}
                </Typography>
              </Box>

              <Box sx={{ bgcolor: 'rgba(21, 101, 192, 0.06)', borderRadius: 1, px: 2, py: 1.75 }}>
                <Typography variant="overline" color="text.secondary">
                  {hasCredit ? 'Đang dư sau khi trừ' : hasDebt ? 'Nợ còn lại' : 'Không còn nợ'}
                </Typography>
                <MoneyText variant="h4" component="p" amount={Math.abs(data.totals.unsettled)} suffix="₫" sx={{ color: hasCredit ? 'success.main' : 'primary.main' }} />
                <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
                  <Chip size="small" label={`${data.totals.unsettledCount} khoản chưa thanh toán`} />
                  {data.watermark && (
                    <Chip
                      size="small"
                      variant="outlined"
                      color="success"
                      label={`Đã chốt đến ${formatDateVn(data.watermark)}`}
                    />
                  )}
                </Stack>
              </Box>

              <BalanceBreakdown debt={data.totals.unsettledDebt} deduction={data.totals.unsettledDeduction} />

              {hasDebt ? (
                <>
                  <PayQr
                    code={code}
                    amount={data.totals.unsettled}
                    fromDate={data.debtFrom}
                    toDate={data.today}
                    confirmations={data.confirmations ?? []}
                  />
                  {/* Tách hẳn khối QR ở trên để nút "Đã thanh toán" không bị hiểu
                      nhầm là bước xác nhận chuyển khoản. */}
                  <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                      Không dùng chuyển khoản?
                    </Typography>
                    <FakePayButton />
                  </Box>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {hasCredit
                    ? 'Khoản trừ vượt khoản nợ. Số dư được giữ lại để trừ vào nợ phát sinh sau.'
                    : 'Hiện không còn số nợ cần thanh toán.'}
                  {data.watermark ? ` Sổ đã được chốt đến ${formatDateVn(data.watermark)}.` : ''}
                </Typography>
              )}

              <Divider />

              {/* ---------- Lọc tháng ---------- */}
              <Stack spacing={1.75}>
                <MonthFilter value={month} basePath={`/s/${code}`} />
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  flexWrap="wrap"
                  useFlexGap
                  spacing={1}
                >
                  <Typography variant="body2" color="text.secondary">
                    Sau khi trừ · {periodLabel}
                  </Typography>
                  <MoneyText amount={data.totals.monthTotal} suffix="₫" fontWeight={700} color="primary" sx={{ color: data.totals.monthTotal < 0 ? 'success.main' : 'primary.main' }} />
                </Stack>
                <BalanceBreakdown debt={data.totals.monthDebt} deduction={data.totals.monthDeduction} />
              </Stack>

              {/* ---------- Khoản theo ngày (folder list) ---------- */}
              {data.groups.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {month ? `Không có khoản nào trong ${periodLabel}.` : 'Chưa có khoản nào.'}
                </Typography>
              ) : (
                <DayFolderList groups={data.groups} variant="embedded" />
              )}
            </Stack>
          </Paper>

          {/* ---------- Lịch sử thanh toán ---------- */}
          <Paper elevation={0} sx={{ ...softPaperSx, px: 2, py: 1.5 }}>
            <PaymentHistory settlements={data.settlements} />
          </Paper>

          <Typography variant="caption" color="text.secondary" align="center" sx={{ pb: 2 }}>
            Sổ này được cập nhật tự động · Xem lúc {formatDateVn(data.today)}
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
}
