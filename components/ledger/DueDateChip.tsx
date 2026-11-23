'use client';

import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import type { ChipProps } from '@mui/material/Chip';
import { dueInfo } from '@/lib/due';
import { formatDateVn } from '@/lib/format';

type Props = {
  /** Ngày hẹn trả `YYYY-MM-DD`, `null` = chưa hẹn. */
  dueDate: string | null;
  /** Hôm nay theo giờ VN (`YYYY-MM-DD`) — dùng để tính trạng thái. */
  today: string;
  onClick?: () => void;
  size?: ChipProps['size'];
};

/**
 * Chip ngày hẹn trả, màu theo trạng thái:
 * xám (chưa hẹn) · xanh dương (chưa đến) · cam (sắp đến, ≤ 7 ngày) ·
 * tím (đến hạn hôm nay) · đỏ (quá hạn).
 */
export default function DueDateChip({ dueDate, today, onClick, size = 'small' }: Props) {
  const info = dueInfo(dueDate, today);

  const title = dueDate
    ? `Hẹn trả tổng nợ chưa trả: ${formatDateVn(dueDate)}${onClick ? ' — bấm để đổi' : ''}`
    : onClick
      ? 'Đặt ngày hẹn trả cho tổng nợ chưa trả'
      : 'Chưa hẹn ngày trả';

  return (
    <Tooltip title={title}>
      <Chip
        size={size}
        icon={<EventOutlinedIcon />}
        color={info.color === 'default' ? undefined : info.color}
        variant={info.state === 'none' ? 'outlined' : 'filled'}
        label={info.label}
        onClick={onClick}
        clickable={Boolean(onClick)}
      />
    </Tooltip>
  );
}
