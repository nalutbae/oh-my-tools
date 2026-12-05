import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { MobileNav } from "@/components/MobileNav";

export const metadata: Metadata = {
  title: {
    default: "oh-my-tool — 스위스아미나이프",
    template: "%s · oh-my-tool",
  },
  description: "경어체 변환, 글자수 세기, 인코딩, 이미지 리사이즈 등 자주 쓰는 도구를 한 곳에 모은 웹 애플리케이션",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="flex flex-col lg:flex-row h-screen bg-gray-50">
        <Sidebar />
        {/* 모바일에서는 하단 고정 내비 높이 + 홈 인디케이터 영역만큼 여백 확보 */}
        <main className="flex-1 overflow-auto pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</main>
        <MobileNav />
      </body>
    </html>
  );
}
