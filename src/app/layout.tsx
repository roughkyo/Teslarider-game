import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '테슬라이더 3D · 카트 레이싱 에디션',
  description: '교실·발표·모둠 추첨을 위한 카트라이더 감성 1~32인용 3D 자동 레이스',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
