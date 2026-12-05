"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import {
  compareLines,
  compareInline,
  lineStats,
  inlineStats,
  unifiedDiff,
  splitLines,
  type CompareUnit,
  type LineRow,
  type LineSide,
  type InlinePart,
} from "@/lib/text-compare";

type View = "split" | "unified";

/** 바뀐 줄 앞뒤로 보여 줄 같은 줄 수 */
const CONTEXT = 3;

const UNITS: { id: CompareUnit; label: string }[] = [
  { id: "line", label: "줄" },
  { id: "word", label: "단어" },
  { id: "char", label: "글자" },
];
const VIEWS: { id: View; label: string }[] = [
  { id: "split", label: "나란히" },
  { id: "unified", label: "한 줄로" },
];

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-gray-500">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
        {options.map((o) => (
          <button
            key={o.id}
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              value === o.id ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-blue-600 w-4 h-4" />
      {children}
    </label>
  );
}

function Parts({ side, tone }: { side: LineSide; tone: "del" | "ins" }) {
  if (!side.parts) return <>{side.text || " "}</>;
  const cls = tone === "del" ? "bg-red-200 text-red-900" : "bg-green-200 text-green-900";
  return (
    <>
      {side.parts.map((p: InlinePart, i) =>
        p.changed ? <mark key={i} className={`${cls} rounded-sm`}>{p.text}</mark> : <span key={i}>{p.text}</span>,
      )}
      {side.text === "" && " "}
    </>
  );
}

type Item = { kind: "row"; row: LineRow } | { kind: "gap"; count: number };

/** 바뀐 줄 근처만 남기고 같은 줄 묶음은 "N줄 같음"으로 접습니다. */
function collapseRows(rows: LineRow[], collapse: boolean): Item[] {
  if (!collapse) return rows.map((row) => ({ kind: "row", row }));
  const keep = new Array<boolean>(rows.length).fill(false);
  rows.forEach((r, i) => {
    if (r.type === "equal") return;
    for (let j = Math.max(0, i - CONTEXT); j <= Math.min(rows.length - 1, i + CONTEXT); j++) keep[j] = true;
  });
  const items: Item[] = [];
  let gap = 0;
  rows.forEach((row, i) => {
    if (keep[i]) {
      if (gap) items.push({ kind: "gap", count: gap });
      gap = 0;
      items.push({ kind: "row", row });
    } else gap++;
  });
  if (gap) items.push({ kind: "gap", count: gap });
  return items;
}

const numCls = "w-10 sm:w-12 shrink-0 select-none text-right pr-2 text-gray-400 tabular-nums";
const cellCls = "min-w-0 flex-1 px-2 whitespace-pre-wrap break-all";

function SplitView({ items, onExpand }: { items: Item[]; onExpand: () => void }) {
  return (
    <div className="font-mono text-xs leading-5">
      {items.map((it, i) => {
        if (it.kind === "gap") return <GapRow key={i} count={it.count} onExpand={onExpand} />;
        const { row } = it;
        const leftBg = row.type === "delete" || row.type === "modify" ? "bg-red-50" : row.left ? "" : "bg-gray-50";
        const rightBg = row.type === "insert" || row.type === "modify" ? "bg-green-50" : row.right ? "" : "bg-gray-50";
        return (
          <div key={i} className="flex border-b border-gray-100 last:border-b-0">
            <div className={`flex w-1/2 border-r border-gray-200 py-0.5 ${leftBg}`}>
              <span className={numCls}>{row.left?.no ?? ""}</span>
              <span className={cellCls}>{row.left && <Parts side={row.left} tone="del" />}</span>
            </div>
            <div className={`flex w-1/2 py-0.5 ${rightBg}`}>
              <span className={numCls}>{row.right?.no ?? ""}</span>
              <span className={cellCls}>{row.right && <Parts side={row.right} tone="ins" />}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function UnifiedView({ items, onExpand }: { items: Item[]; onExpand: () => void }) {
  const line = (key: string, sign: string, a: number | undefined, b: number | undefined, body: ReactNode, bg: string) => (
    <div key={key} className={`flex border-b border-gray-100 last:border-b-0 py-0.5 ${bg}`}>
      <span className={numCls}>{a ?? ""}</span>
      <span className={numCls}>{b ?? ""}</span>
      <span className="w-4 shrink-0 select-none text-center text-gray-500">{sign}</span>
      <span className={cellCls}>{body}</span>
    </div>
  );
  return (
    <div className="font-mono text-xs leading-5">
      {items.map((it, i) => {
        if (it.kind === "gap") return <GapRow key={i} count={it.count} onExpand={onExpand} />;
        const { row } = it;
        switch (row.type) {
          case "equal":
            return line(`${i}`, " ", row.left!.no, row.right!.no, row.right!.text || " ", "");
          case "delete":
            return line(`${i}`, "-", row.left!.no, undefined, row.left!.text || " ", "bg-red-50");
          case "insert":
            return line(`${i}`, "+", undefined, row.right!.no, row.right!.text || " ", "bg-green-50");
          case "modify":
            return [
              line(`${i}-`, "-", row.left!.no, undefined, <Parts side={row.left!} tone="del" />, "bg-red-50"),
              line(`${i}+`, "+", undefined, row.right!.no, <Parts side={row.right!} tone="ins" />, "bg-green-50"),
            ];
        }
      })}
    </div>
  );
}

function GapRow({ count, onExpand }: { count: number; onExpand: () => void }) {
  return (
    <button
      onClick={onExpand}
      className="w-full py-1 text-center text-xs text-blue-600 bg-blue-50/60 hover:bg-blue-50 border-b border-gray-100"
      style={{ minHeight: 0 }}
    >
      ⋯ 같은 줄 {count.toLocaleString()}개 (펼치기)
    </button>
  );
}

export default function DiffPage() {
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [unit, setUnit] = useState<CompareUnit>("line");
  const [view, setView] = useState<View>("split");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [collapse, setCollapse] = useState(true);
  const [copied, setCopied] = useState(false);

  // 입력 중에도 타이핑이 끊기지 않도록 비교는 한 박자 늦게 계산합니다
  const dBefore = useDeferredValue(before);
  const dAfter = useDeferredValue(after);
  const stale = dBefore !== before || dAfter !== after;
  const opts = useMemo(() => ({ ignoreWhitespace, ignoreCase }), [ignoreWhitespace, ignoreCase]);
  const empty = !dBefore && !dAfter;

  const lineRows = useMemo(
    () => (unit === "line" && !empty ? compareLines(dBefore, dAfter, opts) : []),
    [unit, empty, dBefore, dAfter, opts],
  );
  const inlineSegs = useMemo(
    () => (unit !== "line" && !empty ? compareInline(dBefore, dAfter, unit, opts) : []),
    [unit, empty, dBefore, dAfter, opts],
  );
  const stats = unit === "line" ? lineStats(lineRows) : inlineStats(inlineSegs);
  const items = useMemo(() => collapseRows(lineRows, collapse), [lineRows, collapse]);
  const statUnit = unit === "line" ? "줄" : "자";

  const swap = () => { setBefore(after); setAfter(before); };
  const clear = () => { setBefore(""); setAfter(""); };

  const copyPatch = async () => {
    const patch = unifiedDiff(before, after, { ...opts, fromLabel: "원본", toLabel: "비교 대상" });
    if (!patch) return;
    try {
      await navigator.clipboard.writeText(patch);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* 클립보드 권한 없음 */ }
  };

  const textareaCls =
    "w-full h-44 sm:h-60 p-3 sm:p-4 border border-gray-200 rounded-xl text-sm font-mono text-gray-800 bg-white resize-y focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent";

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1">🆚 텍스트 비교</h1>
        <p className="text-xs sm:text-sm text-gray-500">두 텍스트의 차이를 줄·단어·글자 단위로 비교합니다</p>
      </div>

      {/* 입력 */}
      <div className="grid md:grid-cols-[1fr_auto_1fr] gap-2 md:gap-3 items-start mb-4">
        <div>
          <label htmlFor="diff-before" className="block text-xs sm:text-sm font-medium text-gray-600 mb-1.5">📄 원본</label>
          <textarea id="diff-before" value={before} onChange={(e) => setBefore(e.target.value)} placeholder="원본 텍스트를 붙여넣으세요." spellCheck={false} className={textareaCls} />
          <div className="mt-1 text-xs text-gray-400">{splitLines(before).length.toLocaleString()}줄 · {before.length.toLocaleString()}자</div>
        </div>
        <div className="flex md:flex-col justify-center gap-2 md:pt-8">
          <button onClick={swap} disabled={!before && !after} title="원본과 비교 대상 바꾸기" aria-label="원본과 비교 대상 바꾸기"
            className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40">⇄</button>
          <button onClick={clear} disabled={!before && !after} title="모두 지우기" aria-label="모두 지우기"
            className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40">🗑️</button>
        </div>
        <div>
          <label htmlFor="diff-after" className="block text-xs sm:text-sm font-medium text-gray-600 mb-1.5">📝 비교 대상</label>
          <textarea id="diff-after" value={after} onChange={(e) => setAfter(e.target.value)} placeholder="비교할 텍스트를 붙여넣으세요." spellCheck={false} className={textareaCls} />
          <div className="mt-1 text-xs text-gray-400">{splitLines(after).length.toLocaleString()}줄 · {after.length.toLocaleString()}자</div>
        </div>
      </div>

      {/* 옵션 */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 bg-white border border-gray-200 rounded-xl px-3 py-2.5">
        <Segmented label="단위" value={unit} options={UNITS} onChange={setUnit} />
        {unit === "line" && <Segmented label="보기" value={view} options={VIEWS} onChange={setView} />}
        <Check checked={ignoreWhitespace} onChange={setIgnoreWhitespace}>공백 무시</Check>
        <Check checked={ignoreCase} onChange={setIgnoreCase}>대소문자 무시</Check>
        {unit === "line" && <Check checked={collapse} onChange={setCollapse}>바뀐 부분만</Check>}
      </div>

      {/* 결과 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center gap-2" aria-live="polite">
          <span className="text-xs sm:text-sm font-semibold text-gray-700 mr-1">🔍 비교 결과</span>
          {empty ? (
            <span className="text-xs text-gray-400">두 텍스트를 입력하면 바로 비교합니다</span>
          ) : stats.identical ? (
            <span className="text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full">✅ 두 텍스트가 같습니다{ignoreWhitespace || ignoreCase ? " (옵션 적용)" : ""}</span>
          ) : (
            <>
              <span className="text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full tabular-nums">+{stats.added.toLocaleString()}{statUnit} 추가</span>
              <span className="text-xs text-red-700 bg-red-50 px-2 py-0.5 rounded-full tabular-nums">−{stats.removed.toLocaleString()}{statUnit} 삭제</span>
              {unit === "line" && (
                <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full tabular-nums">~{stats.modified.toLocaleString()}줄 수정</span>
              )}
            </>
          )}
          {stale && <span className="text-xs text-gray-400">계산 중…</span>}
          {unit === "line" && !stats.identical && !empty && (
            <button onClick={copyPatch} title="diff -u 형식으로 복사"
              className="ml-auto text-xs text-gray-500 hover:text-blue-600 px-2 py-1.5 rounded-lg hover:bg-blue-50 transition-colors">
              {copied ? "✅ 복사됨" : "📋 diff 복사"}
            </button>
          )}
        </div>

        <div className={`max-h-[70vh] overflow-auto transition-opacity ${stale ? "opacity-60" : ""}`}>
          {empty ? (
            <p className="p-6 text-center text-sm text-gray-400">비교 결과가 여기에 표시됩니다</p>
          ) : unit === "line" ? (
            view === "split" ? (
              <SplitView items={items} onExpand={() => setCollapse(false)} />
            ) : (
              <UnifiedView items={items} onExpand={() => setCollapse(false)} />
            )
          ) : (
            <p className="p-3 sm:p-4 text-sm leading-relaxed whitespace-pre-wrap break-words font-mono">
              {inlineSegs.map((s, i) =>
                s.type === "equal" ? (
                  <span key={i}>{s.text}</span>
                ) : s.type === "delete" ? (
                  <del key={i} className="bg-red-100 text-red-800 rounded-sm">{s.text}</del>
                ) : (
                  <ins key={i} className="bg-green-100 text-green-800 no-underline rounded-sm">{s.text}</ins>
                ),
              )}
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 lg:mt-8 p-3 sm:p-4 bg-gray-50 border border-gray-200 rounded-xl">
        <h3 className="text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 sm:mb-2">💡 알아두세요</h3>
        <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
          <li><strong>줄</strong> 단위는 코드·문서 비교에, <strong>단어·글자</strong> 단위는 문장 교정 확인에 알맞습니다.</li>
          <li>줄 단위에서 비슷한 줄은 짝을 지어 줄 안에서 바뀐 단어까지 <mark className="bg-green-200 rounded-sm">진하게</mark> 표시합니다.</li>
          <li><strong>diff 복사</strong>는 <code>diff -u</code>(git diff) 형식으로 복사합니다.</li>
          <li>입력한 텍스트는 브라우저 안에서만 비교되며 어디에도 전송되지 않습니다.</li>
        </ul>
      </div>
    </div>
  );
}
