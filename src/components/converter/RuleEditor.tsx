"use client";

import { useState, type ReactNode } from "react";

export interface EditableRule {
  pattern: string;
  replacement: string;
  description: string;
}

interface Props<R extends EditableRule> {
  rules: R[];
  onChange: (rules: R[]) => void;
  defaults: R[];
  placeholders: { pattern: string; replacement: string; description: string };
  /** 툴바 왼쪽에 들어갈 추가 컨트롤 (예: 자동 변환 토글) */
  children?: ReactNode;
}

function regexError(pattern: string): string | null {
  if (!pattern) return null;
  try {
    new RegExp(pattern, "gm");
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** 정규식 치환 규칙 편집 패널 */
export function RuleEditor<R extends EditableRule>({ rules, onChange, defaults, placeholders, children }: Props<R>) {
  const [open, setOpen] = useState(false);
  const errorCount = rules.filter((r) => regexError(r.pattern)).length;
  const modified = rules !== defaults;

  const update = (index: number, field: keyof EditableRule, value: string) =>
    onChange(rules.map((r, i) => (i === index ? { ...r, [field]: value } : r)));

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {children}
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 active:bg-gray-100 transition-colors"
        >
          {open ? "규칙 닫기 ▲" : `규칙 편집 (${rules.length}) ▼`}
        </button>
        {errorCount > 0 && <span className="text-xs text-red-600">오류 {errorCount}개 — 해당 규칙은 건너뜁니다</span>}
        {open && (
          <>
            <button
              onClick={() => onChange([...rules, { pattern: "", replacement: "", description: "" } as R])}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 active:bg-emerald-200 transition-colors"
            >
              + 규칙 추가
            </button>
            <button
              onClick={() => onChange(defaults)}
              disabled={!modified}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 active:bg-gray-100 disabled:opacity-40 transition-colors"
            >
              초기화
            </button>
          </>
        )}
      </div>
      {open && (
        <div className="border border-gray-200 rounded-xl p-3 bg-gray-50 max-h-72 overflow-y-auto space-y-2">
          <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 text-xs font-semibold text-gray-500 px-1">
            <span>정규표현식</span>
            <span>치환 문자열</span>
            <span>설명</span>
            <span></span>
          </div>
          {rules.length === 0 && <p className="text-xs text-gray-400 px-1 py-2">규칙이 없습니다.</p>}
          {rules.map((rule, i) => {
            const err = regexError(rule.pattern);
            return (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 items-center">
                <input
                  type="text"
                  value={rule.pattern}
                  onChange={(e) => update(i, "pattern", e.target.value)}
                  aria-label={`규칙 ${i + 1} 정규표현식`}
                  aria-invalid={!!err}
                  title={err ?? undefined}
                  className={`min-w-0 px-2 py-1.5 text-xs border rounded-lg font-mono bg-white focus:outline-none focus:ring-1 ${
                    err ? "border-red-300 ring-1 ring-red-200 focus:ring-red-400" : "border-gray-200 focus:ring-emerald-400"
                  }`}
                  placeholder={placeholders.pattern}
                />
                <input
                  type="text"
                  value={rule.replacement}
                  onChange={(e) => update(i, "replacement", e.target.value)}
                  aria-label={`규칙 ${i + 1} 치환 문자열`}
                  className="min-w-0 px-2 py-1.5 text-xs border border-gray-200 rounded-lg font-mono bg-white focus:outline-none focus:ring-1 focus:ring-emerald-400"
                  placeholder={placeholders.replacement}
                />
                <input
                  type="text"
                  value={rule.description}
                  onChange={(e) => update(i, "description", e.target.value)}
                  aria-label={`규칙 ${i + 1} 설명`}
                  className="px-2 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-400 w-20 sm:w-32"
                  placeholder={placeholders.description}
                />
                <button
                  onClick={() => onChange(rules.filter((_, j) => j !== i))}
                  className="w-7 h-7 flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 active:bg-red-200 transition-colors text-sm"
                  title="규칙 삭제"
                  aria-label={`규칙 ${i + 1} 삭제`}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
