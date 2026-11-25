import type { Metadata } from 'next';
import CategoriesClient from '@/components/admin/CategoriesClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Danh mục khoản · Sổ Nợ' };

/** Trang chỉ là vỏ — danh mục do trình duyệt gọi `/api/categories`. */
export default function CategoriesPage() {
  return <CategoriesClient />;
}
