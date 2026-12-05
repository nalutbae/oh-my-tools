/**
 * 텍스트 비교 유틸리티 (Myers diff)
 *
 * - diffSequence: 임의의 토큰 배열 두 개의 편집 스크립트(같음/삭제/추가)를 구합니다.
 * - diffText: 변환 도구들이 "원문과 달라진 부분"을 강조할 때 쓰는 간단한 형태입니다.
 */

export type OpType = "equal" | "delete" | "insert";

/** 같은 종류의 연속 편집. equal이면 a와 b에 대응 토큰이 같은 개수로 들어 있습니다. */
export interface DiffOp<T> {
  type: OpType;
  a: T[];
  b: T[];
}

export interface DiffSegment {
  text: string;
  changed: boolean;
}

/** 한글·영숫자 연속은 한 토큰, 그 밖의 문자는 한 글자씩 토큰으로 나눕니다. */
export function tokenize(text: string): string[] {
  return text.match(/[가-힣A-Za-z0-9]+|[\s\S]/g) ?? [];
}

/** 편집 거리가 이보다 크면 비교를 포기하고 "전체 교체"로 처리합니다 (메모리 ~ 한도²). */
const DEFAULT_MAX_EDITS = 3000;

/**
 * Myers O((N+M)·D) 알고리즘.
 * 앞뒤 공통 부분을 먼저 잘라 내므로 일부만 바뀐 긴 텍스트도 빠르게 처리합니다.
 *
 * @param key 토큰 비교에 쓸 값 (대소문자·공백 무시 등). 기본은 토큰 자체.
 */
export function diffSequence<T>(
  a: T[],
  b: T[],
  key: (t: T) => unknown = (t) => t,
  maxEdits = DEFAULT_MAX_EDITS,
): DiffOp<T>[] {
  const ka = a.map(key);
  const kb = b.map(key);

  let start = 0;
  while (start < a.length && start < b.length && ka[start] === kb[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && ka[endA - 1] === kb[endB - 1]) { endA--; endB--; }

  const n = endA - start;
  const m = endB - start;
  // 원소 단위 편집 (역순으로 쌓은 뒤 뒤집음)
  const steps: { type: OpType; i: number; j: number }[] = [];

  const middle = (): boolean => {
    if (n === 0 && m === 0) return true;
    const max = n + m;
    const limit = Math.min(max, maxEdits);
    const offset = max + 1;
    const v = new Int32Array(2 * max + 3);
    const trace: Int32Array[] = [];
    const A = (x: number) => ka[start + x];
    const B = (y: number) => kb[start + y];

    let found = -1;
    for (let d = 0; d <= limit && found < 0; d++) {
      trace.push(v.slice(offset - d, offset + d + 1));
      for (let k = -d; k <= d; k += 2) {
        let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && A(x) === B(y)) { x++; y++; }
        v[offset + k] = x;
        if (x >= n && y >= m) { found = d; break; }
      }
    }
    if (found < 0) return false;

    let x = n;
    let y = m;
    for (let d = found; d > 0; d--) {
      const prev = trace[d]; // d-1단계까지의 v, 인덱스는 k + d
      const at = (kk: number) => prev[kk + d];
      const k = x - y;
      const down = k === -d || (k !== d && at(k - 1) < at(k + 1)); // 아래로 = 추가
      const prevK = down ? k + 1 : k - 1;
      const prevX = at(prevK);
      const prevY = prevX - prevK;
      const midX = down ? prevX : prevX + 1;
      const midY = down ? prevY + 1 : prevY;
      while (x > midX && y > midY) { x--; y--; steps.push({ type: "equal", i: start + x, j: start + y }); }
      if (down) steps.push({ type: "insert", i: -1, j: start + prevY });
      else steps.push({ type: "delete", i: start + prevX, j: -1 });
      x = prevX;
      y = prevY;
    }
    while (x > 0 && y > 0) { x--; y--; steps.push({ type: "equal", i: start + x, j: start + y }); }
    return true;
  };

  if (!middle()) {
    // 너무 다르면 중간 부분 전체를 삭제 후 추가로 처리
    steps.length = 0;
    for (let j = endB - 1; j >= start; j--) steps.push({ type: "insert", i: -1, j });
    for (let i = endA - 1; i >= start; i--) steps.push({ type: "delete", i, j: -1 });
  }

  const ops: DiffOp<T>[] = [];
  const push = (type: OpType, ai: T[], bi: T[]) => {
    const last = ops.at(-1);
    if (last && last.type === type) { last.a.push(...ai); last.b.push(...bi); }
    else ops.push({ type, a: [...ai], b: [...bi] });
  };
  if (start > 0) push("equal", a.slice(0, start), b.slice(0, start));
  for (let s = steps.length - 1; s >= 0; s--) {
    const st = steps[s];
    if (st.type === "equal") push("equal", [a[st.i]], [b[st.j]]);
    else if (st.type === "delete") push("delete", [a[st.i]], []);
    else push("insert", [], [b[st.j]]);
  }
  if (endA < a.length) push("equal", a.slice(endA), b.slice(endB));
  return ops;
}

/** before → after 비교 결과를 after 기준 세그먼트로 돌려줍니다. 인접한 같은 상태는 합칩니다. */
export function diffText(before: string, after: string): DiffSegment[] {
  const out: DiffSegment[] = [];
  for (const op of diffSequence(tokenize(before), tokenize(after))) {
    if (op.type === "delete") continue;
    const changed = op.type === "insert";
    const text = op.b.join("");
    const last = out.at(-1);
    if (last && last.changed === changed) last.text += text;
    else out.push({ text, changed });
  }
  return out;
}
