/**
 * 두 텍스트 비교 (텍스트 비교 도구용)
 *
 * - compareLines: 줄 단위 비교. 바뀐 줄은 짝을 지어 줄 안에서 바뀐 단어까지 표시합니다.
 * - compareInline: 단어/글자 단위 비교.
 * - unifiedDiff: `diff -u` 형식 패치 텍스트.
 */
import { diffSequence, type DiffOp } from "./diff";

export type CompareUnit = "line" | "word" | "char";

export interface CompareOptions {
  ignoreCase?: boolean;
  /** 공백의 양·종류 차이를 무시 (줄 비교에서는 앞뒤 공백도 무시) */
  ignoreWhitespace?: boolean;
}

export interface InlinePart {
  text: string;
  changed: boolean;
}

export interface LineSide {
  no: number; // 1부터
  text: string;
  /** 수정된 줄에서 바뀐 부분 강조 */
  parts?: InlinePart[];
}

export interface LineRow {
  type: "equal" | "delete" | "insert" | "modify";
  left?: LineSide;
  right?: LineSide;
}

export interface InlineSegment {
  type: "equal" | "delete" | "insert";
  text: string;
}

export interface CompareStats {
  added: number;
  removed: number;
  modified: number;
  identical: boolean;
}

// ── 토큰화 ──

export function splitLines(text: string): string[] {
  return text === "" ? [] : text.split(/\r?\n/);
}

export function splitWords(text: string): string[] {
  return text.match(/\s+|[\p{L}\p{N}_]+|[^\s]/gu) ?? [];
}

export function splitChars(text: string): string[] {
  return Array.from(text);
}

function keyFn(unit: CompareUnit, opts: CompareOptions) {
  return (t: string) => {
    let k = t;
    if (opts.ignoreWhitespace) k = unit === "line" ? k.replace(/\s+/g, " ").trim() : /^\s+$/.test(k) ? " " : k;
    if (opts.ignoreCase) k = k.toLowerCase();
    return k;
  };
}

// ── 줄 안 강조 ──

function inlineParts(left: string, right: string, opts: CompareOptions): { left: InlinePart[]; right: InlinePart[] } {
  const ops = diffSequence(splitWords(left), splitWords(right), keyFn("word", opts));
  const l: InlinePart[] = [];
  const r: InlinePart[] = [];
  const add = (arr: InlinePart[], text: string, changed: boolean) => {
    if (!text) return;
    const last = arr.at(-1);
    if (last && last.changed === changed) last.text += text;
    else arr.push({ text, changed });
  };
  for (const op of ops) {
    if (op.type !== "insert") add(l, op.a.join(""), op.type === "delete");
    if (op.type !== "delete") add(r, op.b.join(""), op.type === "insert");
  }
  return { left: l, right: r };
}

/** 두 줄이 "같은 줄을 고친 것"으로 볼 만큼 비슷한가 (공통 문자 비율) */
function similar(a: string, b: string): boolean {
  if (!a.trim() || !b.trim()) return false;
  let common = 0;
  for (const op of diffSequence(splitChars(a), splitChars(b), (t) => t, 500)) {
    if (op.type === "equal") common += op.a.length;
  }
  return (2 * common) / (a.length + b.length) >= 0.4;
}

// ── 줄 단위 비교 ──

export function compareLines(before: string, after: string, opts: CompareOptions = {}): LineRow[] {
  const ops = diffSequence(splitLines(before), splitLines(after), keyFn("line", opts));
  const rows: LineRow[] = [];
  let ln = 1;
  let rn = 1;

  // 연속된 삭제/추가를 한 묶음으로 모아 짝을 짓습니다
  let dels: string[] = [];
  let ins: string[] = [];
  const flush = () => {
    const n = Math.max(dels.length, ins.length);
    for (let i = 0; i < n; i++) {
      const d = dels[i];
      const a = ins[i];
      if (d !== undefined && a !== undefined) {
        // 비슷하면 줄 안에서 바뀐 단어만, 아니면 줄 전체를 강조
        const p = similar(d, a)
          ? inlineParts(d, a, opts)
          : { left: [{ text: d, changed: true }], right: [{ text: a, changed: true }] };
        rows.push({ type: "modify", left: { no: ln++, text: d, parts: p.left }, right: { no: rn++, text: a, parts: p.right } });
      } else {
        if (d !== undefined) rows.push({ type: "delete", left: { no: ln++, text: d } });
        if (a !== undefined) rows.push({ type: "insert", right: { no: rn++, text: a } });
      }
    }
    dels = [];
    ins = [];
  };

  for (const op of ops) {
    if (op.type === "equal") {
      flush();
      op.a.forEach((t, i) => rows.push({ type: "equal", left: { no: ln++, text: t }, right: { no: rn++, text: op.b[i] } }));
    } else if (op.type === "delete") dels.push(...op.a);
    else ins.push(...op.b);
  }
  flush();
  return rows;
}

// ── 단어/글자 단위 비교 ──

export function compareInline(before: string, after: string, unit: "word" | "char", opts: CompareOptions = {}): InlineSegment[] {
  const split = unit === "word" ? splitWords : splitChars;
  const ops: DiffOp<string>[] = diffSequence(split(before), split(after), keyFn(unit, opts));
  const out: InlineSegment[] = [];
  for (const op of ops) {
    // 무시 옵션으로 같다고 본 부분은 바뀐 쪽(after) 원문을 보여 줍니다
    const text = (op.type === "delete" ? op.a : op.b).join("");
    const last = out.at(-1);
    if (last && last.type === op.type) last.text += text;
    else if (text) out.push({ type: op.type, text });
  }
  return out;
}

// ── 통계 ──

export function lineStats(rows: LineRow[]): CompareStats {
  const s = { added: 0, removed: 0, modified: 0 };
  for (const r of rows) {
    if (r.type === "insert") s.added++;
    else if (r.type === "delete") s.removed++;
    else if (r.type === "modify") s.modified++;
  }
  return { ...s, identical: s.added + s.removed + s.modified === 0 };
}

export function inlineStats(segs: InlineSegment[]): CompareStats {
  let added = 0;
  let removed = 0;
  for (const s of segs) {
    const n = Array.from(s.text.replace(/\s+/g, "")).length;
    if (s.type === "insert") added += n;
    else if (s.type === "delete") removed += n;
  }
  const changed = segs.some((s) => s.type !== "equal");
  return { added, removed, modified: 0, identical: !changed };
}

// ── unified diff ──

/** `diff -u` 형식 패치 텍스트를 만듭니다. 차이가 없으면 빈 문자열. */
export function unifiedDiff(
  before: string,
  after: string,
  opts: CompareOptions & { context?: number; fromLabel?: string; toLabel?: string } = {},
): string {
  const context = opts.context ?? 3;
  const ops = diffSequence(splitLines(before), splitLines(after), keyFn("line", opts));

  type L = { tag: " " | "-" | "+"; text: string; a: number; b: number };
  const lines: L[] = [];
  let a = 0;
  let b = 0;
  for (const op of ops) {
    if (op.type === "equal") op.b.forEach((t) => lines.push({ tag: " ", text: t, a: a++, b: b++ }));
    else if (op.type === "delete") op.a.forEach((t) => lines.push({ tag: "-", text: t, a: a++, b }));
    else op.b.forEach((t) => lines.push({ tag: "+", text: t, a, b: b++ }));
  }
  const changed = lines.map((l, i) => (l.tag !== " " ? i : -1)).filter((i) => i >= 0);
  if (changed.length === 0) return "";

  // 변경 줄 주변 context 줄을 포함해 hunk로 묶음
  const hunks: [number, number][] = [];
  for (const i of changed) {
    const s = Math.max(0, i - context);
    const e = Math.min(lines.length - 1, i + context);
    const last = hunks.at(-1);
    if (last && s <= last[1] + 1) last[1] = Math.max(last[1], e);
    else hunks.push([s, e]);
  }

  const out = [`--- ${opts.fromLabel ?? "a"}`, `+++ ${opts.toLabel ?? "b"}`];
  for (const [s, e] of hunks) {
    const chunk = lines.slice(s, e + 1);
    const aCount = chunk.filter((l) => l.tag !== "+").length;
    const bCount = chunk.filter((l) => l.tag !== "-").length;
    // 줄 수가 0이면 시작 위치는 "그 앞 줄" 번호 (diff -u 규칙)
    const aStart = aCount ? chunk.find((l) => l.tag !== "+")!.a + 1 : chunk[0].a;
    const bStart = bCount ? chunk.find((l) => l.tag !== "-")!.b + 1 : chunk[0].b;
    out.push(`@@ -${aStart},${aCount} +${bStart},${bCount} @@`);
    for (const l of chunk) out.push(l.tag + l.text);
  }
  return out.join("\n") + "\n";
}
