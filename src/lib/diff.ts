/**
 * 텍스트 비교 유틸리티 (Myers diff, 토큰 단위)
 *
 * 변환 도구들이 "원문과 달라진 부분"을 강조할 때 사용합니다.
 * 결과는 변환 후 텍스트를 기준으로 하며, 바뀌거나 새로 생긴 토큰에 changed=true가 붙습니다.
 */

export interface DiffSegment {
  text: string;
  changed: boolean;
}

/** 한글·영숫자 연속은 한 토큰, 그 밖의 문자는 한 글자씩 토큰으로 나눕니다. */
export function tokenize(text: string): string[] {
  return text.match(/[가-힣A-Za-z0-9]+|[\s\S]/g) ?? [];
}

/**
 * Myers O((N+M)·D) 알고리즘으로 b의 각 토큰이 a에도 있는(공통) 토큰인지 표시합니다.
 * 앞뒤 공통 부분을 먼저 잘라 내므로 일부만 바뀐 긴 텍스트도 빠르게 처리합니다.
 */
function commonMask(a: string[], b: string[]): boolean[] {
  const keep = new Array<boolean>(b.length).fill(false);

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) keep[start++] = true;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
    keep[endB] = true;
  }

  const A = a.slice(start, endA);
  const B = b.slice(start, endB);
  const n = A.length;
  const m = B.length;
  if (n === 0 || m === 0) return keep;

  const max = n + m;
  // 편집 거리가 너무 크면(완전히 다른 텍스트) 전체를 변경으로 표시
  const limit = Math.min(max, 4000);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];

  let found = -1;
  for (let d = 0; d <= limit; d++) {
    trace.push(v.slice(offset - d, offset + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])
          ? v[offset + k + 1]
          : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) { x++; y++; }
      v[offset + k] = x;
      if (x >= n && y >= m) { found = d; break; }
    }
    if (found >= 0) break;
  }
  if (found < 0) return keep;

  // 역추적: 대각선 이동(공통 토큰)만 표시
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const prev = trace[d]; // d-1단계까지의 v, 인덱스는 k + d
    const at = (kk: number) => prev[kk + d];
    const k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1)); // 삽입(아래로 이동)
    const prevK = down ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    const midX = down ? prevX : prevX + 1;
    const midY = down ? prevY + 1 : prevY;
    while (x > midX && y > midY) {
      x--; y--;
      keep[start + y] = true;
    }
    x = prevX;
    y = prevY;
  }
  while (x > 0 && y > 0) { x--; y--; keep[start + y] = true; }
  return keep;
}

/** before → after 비교 결과를 after 기준 세그먼트로 돌려줍니다. 인접한 같은 상태는 합칩니다. */
export function diffText(before: string, after: string): DiffSegment[] {
  const b = tokenize(after);
  const keep = commonMask(tokenize(before), b);
  const out: DiffSegment[] = [];
  b.forEach((t, i) => {
    const changed = !keep[i];
    const last = out.at(-1);
    if (last && last.changed === changed) last.text += t;
    else out.push({ text: t, changed });
  });
  return out;
}
