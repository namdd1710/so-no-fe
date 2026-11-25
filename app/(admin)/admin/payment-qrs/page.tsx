import type { Metadata } from 'next';
import PaymentQrsClient from '@/components/admin/PaymentQrsClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mã QR nhận tiền · Sổ Nợ' };

/** Trang chỉ là vỏ — ảnh QR do trình duyệt gọi `/api/payment-qrs`. */
export default function PaymentQrsPage() {
  return <PaymentQrsClient />;
}
