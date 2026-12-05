"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import type { DiffSegment } from "@/lib/diff";

export type Tone = "amber" | "emerald" | "blue";

/** Tailwind가 클래스를 찾을 수 있도록 색상별 클래스를 정적으로 둡니다. */
export const TONE = {
  amber: { mark: "bg-amber-200 text-amber-900", box: "bg-amber-50 border-amber-200", title: "text-amber-800", text: "text-amber-700", name: "노란색" },
  emerald: { mark: "bg-emerald-200 text-emerald-900", box: "bg-emerald-50 border-emerald-200", title: "text-emerald-800", text: "text-emerald-700", name: "초록색" },
  blue: { mark: "bg-blue-200 text-blue-900", box: "bg-blue-50 border-blue-200", title: "text-blue-800", text: "text-blue-700", name: "파란색" },
} as const;

interface Props {
  input: string;
  onInputChange: (value: string) => void;
  segments: DiffSegment[];
  output: string;
  tone: Tone;
  /** Ctrl/⌘+Enter 로 실행 */
  onSubmit?: () => void;
  inputLabel?: string;
  outputLabel?: string;
  placeholder?: string;
  busy?: boolean;
}

/** 입력창과 변경 강조 결과창 (스크롤 동기화, 복사 포함) */
export function ConverterPanels({
  input, onInputChange, segments, output, tone, onSubmit,
  inputLabel = "📥 입력 텍스트", outputLabel = "📤 변환 결과", placeholder = "변환할 텍스트를 입력하세요.", busy,
}: Props) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const syncing = useRef(false);
  const [copied, setCopied] = useState(false);

  const sync = useCallback((from: HTMLElement | null, to: HTMLElement | null) => {
    if (syncing.current || !from || !to) return;
    const fromMax = from.scrollHeight - from.clientHeight;
    const toMax = to.scrollHeight - to.clientHeight;
    if (fromMax <= 0 || toMax <= 0) return;
    syncing.current = true;
    to.scrollTop = (from.scrollTop / fromMax) * toMax;
    requestAnimationFrame(() => { syncing.current = false; });
  }, []);

  const copy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* 클립보드 권한 없음 */ }
  };

  const t = TONE[tone];

  return (
    <div className="flex flex-col md:grid md:grid-cols-2 gap-3 md:gap-4">
      <div>
        <label htmlFor="converter-input" className="block text-xs sm:text-sm font-medium text-gray-600 mb-1.5">{inputLabel}</label>
        <textarea
          id="converter-input"
          ref={inputRef}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onScroll={() => sync(inputRef.current, outputRef.current)}
          onKeyDown={(e) => {
            if (onSubmit && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSubmit(); }
          }}
          placeholder={placeholder}
          className="w-full h-56 sm:h-72 p-3 sm:p-4 border border-gray-200 rounded-xl text-sm text-gray-800 bg-white resize-y focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
        />
        <div className="mt-1.5 sm:mt-2 flex justify-between text-xs text-gray-400">
          <span>{input.length.toLocaleString()}자</span>
          {onSubmit && <span className="hidden sm:inline">Ctrl/⌘ + Enter 로 변환</span>}
        </div>
      </div>
      <div>
        <span className="block text-xs sm:text-sm font-medium text-gray-600 mb-1.5">{outputLabel}</span>
        <div
          ref={outputRef}
          onScroll={() => sync(outputRef.current, inputRef.current)}
          aria-live="polite"
          aria-busy={busy}
          className="w-full h-56 sm:h-72 p-3 sm:p-4 border border-gray-200 rounded-xl text-sm bg-gray-50 overflow-auto"
        >
          {busy ? (
            <span className="text-gray-400">변환 중…</span>
          ) : segments.length === 0 ? (
            <span className="text-gray-400">변환 결과가 여기에 표시됩니다</span>
          ) : (
            <span className="leading-relaxed whitespace-pre-wrap break-words">
              {segments.map((s, i) =>
                s.changed ? (
                  <mark key={i} className={`${t.mark} px-0.5 rounded`}>{s.text}</mark>
                ) : (
                  <span key={i}>{s.text}</span>
                ),
              )}
            </span>
          )}
        </div>
        <div className="mt-1.5 sm:mt-2 flex items-center justify-between">
          <span className="text-xs text-gray-400">{output.length.toLocaleString()}자</span>
          <button
            onClick={copy}
            disabled={!output}
            className="px-3 sm:px-4 py-2 border border-gray-200 bg-white rounded-lg text-xs sm:text-sm text-gray-600 hover:bg-gray-50 active:bg-gray-100 disabled:opacity-40 transition-colors"
          >
            {copied ? "✅ 복사됨" : "📋 복사"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 페이지 하단 안내 상자 */
export function NoteBox({ tone, children }: { tone: Tone; children: ReactNode }) {
  const t = TONE[tone];
  return (
    <div className={`mt-6 lg:mt-8 p-3 sm:p-4 border rounded-xl ${t.box}`}>
      <h3 className={`text-xs sm:text-sm font-semibold mb-1.5 sm:mb-2 ${t.title}`}>💡 알아두세요</h3>
      <ul className={`text-xs space-y-1 list-disc list-inside ${t.text}`}>
        {children}
        <li><mark className={`${t.mark} px-0.5 rounded`}>{t.name} 강조</mark>는 원문과 달라진 부분입니다.</li>
      </ul>
    </div>
  );
}
