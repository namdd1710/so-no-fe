import type { Metadata } from 'next';
import PublicLedgerClient from '@/components/public/PublicLedgerClient';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ code: string }> };

export const metadata: Metadata = {
  title: 'Sổ nợ',
  robots: { index: false, follow: false },
};

/**
 * Trang công khai `/s/{code}` — CHỈ ĐỌC, không index (BRIEF §8, §9).
 *
 * Trang chỉ là vỏ và truyền `code` xuống client: sổ được tải bằng
 * `/api/public/{code}` từ trình duyệt (thấy trong DevTools), lần nào vào cũng là
 * dữ liệu mới nhất thay vì bản dựng sẵn của server.
 */
export default async function PublicLedgerPage({ params }: Props) {
  const { code } = await params;
  return <PublicLedgerClient code={code} />;
}
