/**
 * Garu 형태소 분석기 공용 로더
 *
 * 경어체·평서문 변환이 같은 인스턴스를 공유해 모델(약 1MB)을 한 번만 내려받습니다.
 */
import type { Garu } from "garu-ko";

export type GToken = { text: string; pos: string; start: number; end: number };

let instance: Garu | null = null;
let loading: Promise<Garu> | null = null;

export async function loadGaru(): Promise<Garu> {
  if (instance) return instance;
  if (!loading) {
    loading = import("garu-ko")
      .then(({ Garu }) => Garu.load())
      .catch((e) => {
        loading = null; // 네트워크 오류 등으로 실패하면 다음 호출에서 다시 시도
        throw e;
      });
  }
  instance = await loading;
  return instance;
}

export function getGaru(): Garu {
  if (!instance) throw new Error("Garu not initialized");
  return instance;
}

export function setGaru(g: Garu) {
  instance = g;
}

/** 텍스트를 분석해 어절(같은 start/end를 가진 형태소 묶음) 단위로 돌려줍니다. */
export function analyzeEojeols(text: string): GToken[][] {
  const res = getGaru().analyze(text);
  const tokens = (Array.isArray(res) ? res.flatMap((r) => r.tokens) : res.tokens).map((t) => ({
    text: t.text, pos: t.pos as string, start: t.start ?? 0, end: t.end ?? 0,
  }));
  const groups: GToken[][] = [];
  for (const t of tokens) {
    const cur = groups.at(-1);
    if (cur && cur[0].start === t.start && cur[0].end === t.end) cur.push(t);
    else groups.push([t]);
  }
  return groups;
}
