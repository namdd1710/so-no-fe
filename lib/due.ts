/**
 * lib/due.ts — trạng thái "ngày hẹn trả" của con nợ để tô màu cho dễ phân biệt.
 *
 * Ngày là chuỗi `YYYY-MM-DD`, so sánh bằng UTC để không lệch múi giờ.
 */

/** Số ngày còn lại mà vẫn coi là "sắp đến". */
export const DUE_SOON_DAYS = 7;

export type DueState = 'none' | 'upcoming' | 'soon' | 'today' | 'overdue';

export type DueInfo = {
  state: DueState;
  /** Số ngày còn lại (âm = đã quá hạn bao nhiêu ngày); null khi chưa hẹn. */
  days: number | null;
  /** Nhãn ngắn hiện trên chip. */
  label: string;
  /** Màu chip của MUI; `default` = chip xám nhạt. */
  color: 'default' | 'info' | 'warning' | 'secondary' | 'error';
};

function diffDays(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function dueInfo(dueDate: string | null | undefined, today: string): DueInfo {
  if (!dueDate) {
    return { state: 'none', days: null, label: 'Chưa hẹn trả', color: 'default' };
  }

  const days = diffDays(today, dueDate);

  if (days < 0) {
    return { state: 'overdue', days, label: `Quá hạn ${Math.abs(days)} ngày`, color: 'error' };
  }
  if (days === 0) {
    return { state: 'today', days, label: 'Hẹn trả hôm nay', color: 'secondary' };
  }
  if (days <= DUE_SOON_DAYS) {
    return { state: 'soon', days, label: `Còn ${days} ngày`, color: 'warning' };
  }
  return { state: 'upcoming', days, label: `Còn ${days} ngày`, color: 'info' };
}
