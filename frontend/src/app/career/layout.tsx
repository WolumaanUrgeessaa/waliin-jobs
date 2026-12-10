import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Career workspace | Waliin Jobs' },
  robots: { index: false, follow: false },
};

export default function CareerLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
