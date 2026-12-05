"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { tools } from "@/lib/tools";

const ITEMS = [{ id: "home", href: "/", icon: "🏠", name: "홈" }, ...tools];

export function MobileNav() {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);

  // 항목이 화면보다 많으면 가로로 스크롤되므로, 현재 도구가 보이도록 맞춥니다
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav
      aria-label="도구 목록"
      className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-lg border-t border-gray-200 z-50 pb-safe"
    >
      <div className="flex items-center gap-0.5 py-1.5 px-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.id}
              ref={isActive ? activeRef : undefined}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center justify-center shrink-0 w-[4.25rem] px-1 py-1 rounded-lg transition-colors ${
                isActive ? "text-blue-600 bg-blue-50" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <span className="text-xl mb-0.5" aria-hidden>{item.icon}</span>
              <span className="text-[11px] font-medium leading-tight truncate max-w-full">{item.name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
