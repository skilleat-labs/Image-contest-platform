import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KMI AI 이미지 콘테스트',
  description: 'AI 생성 이미지 콘테스트 플랫폼 — 작품을 올리고 투표하세요.',
  openGraph: {
    title: 'KMI AI 이미지 콘테스트',
    description: 'AI 생성 이미지 콘테스트 플랫폼',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className="antialiased">
        {/* Global header */}
        <header className="sticky top-0 z-40 bg-gray-950/80 backdrop-blur-md border-b border-gray-800/60">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-sm font-bold shadow-lg shadow-purple-900/30">
                K
              </div>
              <span className="font-bold text-lg text-gradient">KMI Contest</span>
            </a>
            <nav className="text-sm text-gray-400">
              <a href="/" className="hover:text-gray-100 transition-colors">콘테스트 목록</a>
            </nav>
          </div>
        </header>

        <main className="min-h-[calc(100vh-57px)]">
          {children}
        </main>

        <footer className="border-t border-gray-800/60 mt-16 py-8 text-center text-sm text-gray-600">
          <p>© 2024 KMI AI 이미지 콘테스트 · Powered by PocketBase &amp; Next.js</p>
        </footer>
      </body>
    </html>
  );
}
