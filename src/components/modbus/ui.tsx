"use client";

import { useState, type ReactNode } from "react";
import type { FieldKind } from "@/lib/modbus/pdu";

/** 필드 종류별 색 (바이트 맵과 표에서 같이 사용) */
export const KIND_STYLE: Record<FieldKind, { chip: string; label: string }> = {
  header: { chip: "bg-slate-200 text-slate-800 border-slate-300", label: "MBAP 헤더" },
  address: { chip: "bg-sky-100 text-sky-800 border-sky-300", label: "주소" },
  function: { chip: "bg-violet-100 text-violet-800 border-violet-300", label: "기능 코드" },
  meta: { chip: "bg-amber-100 text-amber-800 border-amber-300", label: "주소·개수" },
  data: { chip: "bg-emerald-100 text-emerald-800 border-emerald-300", label: "데이터" },
  check: { chip: "bg-pink-100 text-pink-800 border-pink-300", label: "체크섬" },
  error: { chip: "bg-red-100 text-red-800 border-red-300", label: "예외" },
  unknown: { chip: "bg-gray-100 text-gray-600 border-gray-300", label: "기타" },
};

export function Card({ title, children, right }: { title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {title && (
        <div className="px-3 sm:px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center gap-2">
          <h2 className="text-xs sm:text-sm font-semibold text-gray-700">{title}</h2>
          {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
        </div>
      )}
      <div className="p-3 sm:p-4">{children}</div>
    </section>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label?: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {label && <span className="text-xs text-gray-500 shrink-0">{label}</span>}
      <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-white p-0.5">
        {options.map((o) => (
          <button
            key={o.id}
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${value === o.id ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "복사" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { /* 권한 없음 */ }
      }}
      disabled={!text}
      className="shrink-0 text-xs text-gray-500 hover:text-blue-600 px-2 py-1 rounded-md hover:bg-blue-50 disabled:opacity-40 transition-colors"
      style={{ minHeight: 0, minWidth: 0 }}
    >
      {copied ? "✅" : "📋"} {copied ? "복사됨" : label}
    </button>
  );
}

/** 라벨 + 값 + 복사 한 줄 */
export function OutputRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start gap-2 py-1.5 border-b border-gray-100 last:border-b-0">
      <span className="w-16 sm:w-20 shrink-0 text-xs font-semibold text-gray-500 pt-0.5">{label}</span>
      <span className={`flex-1 min-w-0 text-sm text-gray-800 break-all ${mono ? "font-mono" : ""}`}>{value || "—"}</span>
      <CopyButton text={value} />
    </div>
  );
}

export const inputCls =
  "w-full px-3 py-2 border border-gray-200 rounded-lg bg-white text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400";

export function Labeled({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-gray-400 mt-1">{hint}</span>}
    </label>
  );
}

/** "0x1F", "31", "1Fh" 등을 숫자로. 실패하면 NaN */
export function parseNumber(s: string): number {
  const t = s.trim();
  if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
  if (/^[0-9a-f]+h$/i.test(t)) return parseInt(t.slice(0, -1), 16);
  if (/^-?\d+$/.test(t)) return parseInt(t, 10);
  return NaN;
}
