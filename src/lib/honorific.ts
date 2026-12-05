/**
 * Garu 기반 한국어 경어체 변환 엔진 (v5)
 *
 * 설계 원칙
 * - 형태소 분석 결과는 "종결어미 종류·어간·품사"를 판정하는 데만 사용하고,
 *   실제 출력은 원문 어절(표면형)의 끝부분만 바꿔서 만듭니다.
 *   (형태소를 다시 이어 붙이면 켜+었→"켜었" 같은 축약 오류가 생기기 때문)
 * - 확신할 수 없는 어절은 원문을 그대로 둡니다.
 */

import {
  JONG,
  decompose,
  jongOf,
  setLastJong,
  infinitive,
  hapsyoForm,
  honorificImperative,
  hapsyoPropose,
  declarativeToHapsyo,
} from "./hangul";

export type HonorificLevel = "haeyo" | "hapsyo";

type GToken = { text: string; pos: string; start: number; end: number };

const PUNCT_POS = new Set(["SF", "SP", "SS", "SE", "SO", "SW"]);
const PRED_POS = new Set(["VV", "VA", "VX", "XSV", "XSA", "VCP", "VCN"]);
const WORD_CHAR = /[가-힣A-Za-z0-9]/;

/** 해체 어미 뒤에 '요'만 붙이면 해요체가 되는 종결어미 */
const APPEND_YO = new Set([
  "지", "네", "잖아", "거든", "는데", "ㄴ데", "은데", "던데", "나", "ㄴ가", "는가", "은가",
  "ㄹ까", "을까", "ㄹ래", "을래", "래", "대", "니까", "으니까", "는걸", "ㄴ걸", "은걸", "을걸", "ㄹ걸",
]);
const DECLARATIVE = new Set(["다", "ㄴ다", "는다"]);
const HAE = new Set(["어", "아", "여"]);
const QUESTION = new Set(["니", "냐", "느냐", "으냐"]);
const IMPERATIVE = new Set(["어라", "아라", "여라", "거라"]);
const ALREADY_HAEYO = new Set(["어요", "아요", "여요"]);

interface Ctx {
  core: string; // 앞뒤 문장부호를 뗀 어절 본문
  content: GToken[]; // 문장부호를 뺀 형태소
  ef: string; // 종결어미 텍스트
  stem: string;
  pos: string;
  predIndex: number;
  h: boolean; // 합쇼체 여부
}

// ── 공통 헬퍼 ──

/** core가 candidates 중 하나로 끝나면 그 앞부분(접두부)을 돌려줍니다. */
function prefixBefore(core: string, candidates: string[]): string | null {
  for (const c of candidates) {
    if (c && core.endsWith(c)) return core.slice(0, core.length - c.length);
  }
  return null;
}

/** 어간에 받침 ㄴ을 더한 형태 (가→간, 만들→만든) */
function withN(stem: string): string {
  const j = jongOf(stem.at(-1));
  if (j === 0 || j === JONG.L) return setLastJong(stem, JONG.N);
  return "";
}

/** 끝 음절 앞 음절에 ㅆ 받침이 있는가 (갔다, 했어, 있다, 겠다) */
function pastBefore(core: string, tailLen: number): boolean {
  return core.length > tailLen && jongOf(core.at(-1 - tailLen)) === JONG.SS;
}

// ── 서술격 조사 '이다' / '아니다' ──

function convertCopula(c: Ctx, question: boolean): string | null {
  const { core, content, ef, h } = c;
  if (!core.endsWith(ef)) return null;
  let base = core.slice(0, core.length - ef.length);

  if (c.pos === "VCN") {
    if (!base.endsWith("아니")) return null;
    base = base.slice(0, -2);
    return base + (h ? (question ? "아닙니까" : "아닙니다") : "아니에요");
  }

  // '이'가 표면에 드러나 있으면 떼어 냅니다. (학생이다 → 학생, 친구이다 → 친구, 아이다는 그대로)
  const noun = content
    .slice(0, c.predIndex)
    .map((t) => t.text)
    .join("");
  if (base.endsWith("이") && (noun === "" || base.endsWith(noun + "이"))) base = base.slice(0, -1);
  if (!base) return null;

  if (h) {
    if (base.endsWith("거") && !question) return base.slice(0, -1) + "겁니다";
    return base + (question ? "입니까" : "입니다");
  }
  return base + (jongOf(base.at(-1)) > 0 ? "이에요" : "예요");
}

// ── 종결어미별 변환 ──

function convertDeclarative(c: Ctx): string | null {
  const { core, stem, pos, h } = c;
  if (!core.endsWith("다")) return null;

  // 과거·미래·있다: ㅆ다 → ㅆ어요 / ㅆ습니다
  if (pastBefore(core, 1)) return core.slice(0, -1) + (h ? "습니다" : "어요");
  if (h) return declarativeToHapsyo(core);

  if (!stem) return null;
  const prefix = prefixBefore(core, [stem + "다", stem + "는다", withN(stem) + "다"]);
  if (prefix === null) return null;
  return prefix + infinitive(stem, pos) + "요";
}

function convertHae(c: Ctx): string | null {
  const { core, stem, pos, h } = c;
  const lastSyl = core.at(-1)!;

  // 하지 마 → 하지 마세요 / 마십시오
  if (pos === "VX" && stem === "말") {
    const prefix = prefixBefore(core, ["말아", "마"]);
    if (prefix !== null) return prefix + (h ? "마십시오" : "마세요");
  }
  if (!h) return core + "요";

  // 갔어 → 갔습니다
  if ("어아여".includes(lastSyl) && pastBefore(core, 1)) return core.slice(0, -1) + "습니다";
  if (!stem) return null;

  const prefix = prefixBefore(core, [infinitive(stem, pos)]);
  if (prefix === null) return null;
  // 보조동사 명령: 해줘 → 해주십시오, 해봐 → 해보십시오
  if (pos === "VX" && (stem === "주" || stem === "보")) return prefix + stem + "십시오";
  return prefix + hapsyoForm(stem);
}

function convertAlreadyHaeyo(c: Ctx): string | null {
  const { core, stem, pos, h } = c;
  if (!h || !core.endsWith("요")) return null;
  if (pastBefore(core, 2)) return core.slice(0, -2) + "습니다"; // 갔어요 → 갔습니다
  if (!stem) return null;
  const prefix = prefixBefore(core, [infinitive(stem, pos) + "요"]);
  return prefix === null ? null : prefix + hapsyoForm(stem);
}

function convertPropose(c: Ctx): string | null {
  const { core, stem, pos, h } = c;
  if (!core.endsWith("자")) return null;
  const body = core.slice(0, -1);
  if (h) return hapsyoPropose(body);
  if (stem && body.endsWith(stem)) return body.slice(0, body.length - stem.length) + infinitive(stem, pos) + "요";
  return infinitive(body) + "요";
}

function convertImperative(c: Ctx): string | null {
  const { core, stem, pos, h } = c;
  if (!stem) return null;
  const prefix = prefixBefore(core, [infinitive(stem, pos) + "라", stem + "거라"]);
  if (prefix === null) return null;
  return prefix + honorificImperative(stem, h ? "십시오" : "세요", pos);
}

function convertQuestion(c: Ctx): string | null {
  const { core, ef, h } = c;
  const surf = ef === "느냐" ? "느냐" : ef === "으냐" ? "으냐" : ef;
  if (!core.endsWith(surf)) return null;
  const body = core.slice(0, core.length - surf.length);
  if (!body) return null;
  if (!h) return body + "나요";
  const d = decompose(body.at(-1));
  if (!d) return null;
  if (d.jong === 0 || d.jong === JONG.L) return setLastJong(body, JONG.B) + "니까";
  return body + "습니까";
}

function convertPromise(c: Ctx): string | null {
  const { core, stem, h } = c;
  if (!core.endsWith("게")) return null;
  if (!h) return core + "요";
  if (core.endsWith("을게")) return core.slice(0, -2) + "겠습니다"; // 먹을게 → 먹겠습니다
  const body = core.slice(0, -1);
  if (jongOf(body.at(-1)) !== JONG.L) return null;
  // ㄹ 어간(만들게)은 ㄹ 유지, 그 외(갈게)는 ㄹ 제거
  if (stem && jongOf(stem.at(-1)) === JONG.L && body.endsWith(stem)) return body + "겠습니다";
  return setLastJong(body, 0) + "겠습니다";
}

function convertExclamation(c: Ctx): string | null {
  const { core } = c;
  if (core.endsWith("구나")) return core.slice(0, -2) + "군요";
  if (core.endsWith("군")) return core + "요";
  return null;
}

// ── 어절 단위 변환 ──

function splitPunct(surface: string) {
  let s = 0;
  let e = surface.length;
  while (s < e && !WORD_CHAR.test(surface[s])) s++;
  while (e > s && !WORD_CHAR.test(surface[e - 1])) e--;
  return { lead: surface.slice(0, s), core: surface.slice(s, e), trail: surface.slice(e) };
}

function convertEojeol(ej: GToken[], surface: string, level: HonorificLevel, sentenceEnd: boolean): string | null {
  const { lead, core, trail } = splitPunct(surface);
  if (!core || !/[가-힣]$/.test(core)) return null;

  const h = level === "hapsyo";
  const content = ej.filter((t) => !PUNCT_POS.has(t.pos));
  const last = content.at(-1);
  if (!last) return null;

  let ef: string | null = null;
  if (last.pos === "EF") ef = last.text;
  else if (sentenceEnd && last.pos === "EC" && (IMPERATIVE.has(last.text) || HAE.has(last.text))) ef = last.text;
  // '학생이야'처럼 서술격 조사가 보조사로 분석된 경우
  else if (sentenceEnd && last.pos === "JX" && (last.text === "이야" || last.text === "야")) ef = "야";

  const done = (r: string | null) => (r === null || r === core ? null : lead + r + trail);

  if (ef === null) {
    // 분석 실패 대비: 문장 끝 "…ㅆ다"는 표면형만으로 안전하게 변환
    if (sentenceEnd && core.endsWith("다") && pastBefore(core, 1)) {
      return done(core.slice(0, -1) + (h ? "습니다" : "어요"));
    }
    return null;
  }

  let predIndex = -1;
  for (let i = content.length - 2; i >= 0; i--) {
    if (PRED_POS.has(content[i].pos)) { predIndex = i; break; }
  }
  const pred = predIndex >= 0 ? content[predIndex] : null;
  const c: Ctx = { core, content, ef, stem: pred?.text ?? "", pos: pred?.pos ?? "", predIndex, h };

  const isCopula = c.pos === "VCP" || c.pos === "VCN" || (last.pos === "JX" && ef === "야");
  if (isCopula && !(DECLARATIVE.has(ef) && pastBefore(core, 1))) {
    if (DECLARATIVE.has(ef) || ef === "야" || ef === "이야" || ef === "아" || ef === "어") return done(convertCopula(c, false));
    if (QUESTION.has(ef)) return done(convertCopula(c, true));
  }

  if (DECLARATIVE.has(ef)) return done(convertDeclarative(c));
  if (HAE.has(ef)) return done(convertHae(c));
  if (ALREADY_HAEYO.has(ef)) return done(convertAlreadyHaeyo(c));
  if (ef === "자") return done(convertPropose(c));
  if (IMPERATIVE.has(ef)) return done(convertImperative(c));
  if (QUESTION.has(ef)) return done(convertQuestion(c));
  if (ef === "ㄹ게" || ef === "을게") return done(convertPromise(c));
  if (ef === "구나" || ef === "는구나" || ef === "군" || ef === "는군") return done(convertExclamation(c));
  if (ef === "네" && h) return done(declarativeToHapsyo(core.slice(0, -1) + "다"));
  if (APPEND_YO.has(ef) || ef === "네") return done(core + "요");
  return null;
}

// ── Garu 관리 ──
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Garu = any;
let _garu: Garu = null;
let _garuPromise: Promise<Garu> | null = null;

async function ensureGaru() {
  if (_garu) return _garu;
  if (!_garuPromise) {
    _garuPromise = import("garu-ko").then(({ Garu }) => Garu.load());
  }
  _garu = await _garuPromise;
  return _garu;
}

export function setGaruInstance(instance: Garu) { _garu = instance; }

function tok(s: Garu): GToken[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return s.tokens.map((t: any) => ({ text: t.text, pos: t.pos, start: t.start ?? 0, end: t.end ?? 0 }));
}

/** 같은 어절(동일 start/end)에 속한 형태소끼리 묶습니다. */
function group(ts: GToken[]): GToken[][] {
  const gs: GToken[][] = [];
  for (const t of ts) {
    const cur = gs.at(-1);
    if (cur && cur[0].start === t.start && cur[0].end === t.end) cur.push(t);
    else gs.push([t]);
  }
  return gs;
}

function convertSentence(text: string, level: HonorificLevel): string {
  const ejs = group(tok(_garu.analyze(text)));
  let result = "";
  let pos = 0;

  ejs.forEach((ej, i) => {
    const s = ej[0].start;
    const e = ej[0].end;
    if (s < pos) return; // 겹치는 구간은 건너뜀
    result += text.slice(pos, s);

    const surface = text.slice(s, e);
    const nextStart = i + 1 < ejs.length ? ejs[i + 1][0].start : text.length;
    const gap = text.slice(e, nextStart);
    const sentenceEnd = /[.?!。…]\s*$/.test(surface) || nextStart >= text.length || gap.includes("\n");

    const c = convertEojeol(ej, surface, level, sentenceEnd);
    result += c ?? surface;
    pos = e;
  });

  return result + text.slice(pos);
}

export async function toHonorific(text: string, level: HonorificLevel): Promise<string> {
  _garu = await ensureGaru();
  return convertSentence(text, level);
}

export function toHonorificSync(text: string, level: HonorificLevel): string {
  if (!_garu) throw new Error("Garu not initialized");
  return convertSentence(text, level);
}
