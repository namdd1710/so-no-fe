import type { Metadata } from 'next';
import DebtorDetailClient from '@/components/admin/DebtorDetailClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sổ nợ' };

type Props = { params: Promise<{ id: string }> };

/**
 * Trang chỉ là vỏ và truyền `id` xuống client — sổ được tải bằng
 * `/api/debtors/:id` từ trình duyệt, nên lần nào vào cũng là dữ liệu mới nhất.
 */
export default async function DebtorPage({ params }: Props) {
  const { id } = await params;
  return <DebtorDetailClient debtorId={id} />;
}
