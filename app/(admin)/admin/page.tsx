import type { Metadata } from 'next';
import DebtorsClient from '@/components/admin/DebtorsClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Con nợ · Sổ Nợ' };

/**
 * Trang chỉ là vỏ — danh sách do trình duyệt gọi `/api/debtors` (thấy được trong
 * DevTools → Network) nên luôn là dữ liệu mới nhất, không phụ thuộc cache của Next.
 */
export default function AdminHomePage() {
  return <DebtorsClient />;
}
