/**
 * 한글 음절 분해·조합 및 용언 활용 유틸리티
 *
 * 경어체 변환(honorific.ts, honorific-simple.ts)에서 공통으로 사용합니다.
 */

// 종성 인덱스
export const JONG = {
  NONE: 0,
  N: 4, // ㄴ
  D: 7, // ㄷ
  L: 8, // ㄹ
  B: 17, // ㅂ
  S: 19, // ㅅ
  SS: 20, // ㅆ
  H: 27, // ㅎ
} as const;

// 중성 인덱스
// 0=ㅏ,1=ㅐ,2=ㅑ,3=ㅒ,4=ㅓ,5=ㅔ,6=ㅕ,7=ㅖ,8=ㅗ,9=ㅘ,10=ㅙ,11=ㅚ,
// 12=ㅛ,13=ㅜ,14=ㅝ,15=ㅞ,16=ㅟ,17=ㅠ,18=ㅡ,19=ㅢ,20=ㅣ
const V = { A: 0, AE: 1, YA: 2, YAE: 3, EO: 4, E: 5, YEO: 6, YE: 7, O: 8, WA: 9, WAE: 10, OE: 11, U: 13, WO: 14, EU: 18, I: 20 } as const;

export function decompose(ch: string | undefined) {
  if (!ch) return null;
  const c = ch.charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return null;
  const base = c - 0xac00;
  return { cho: Math.floor(base / 588), jung: Math.floor(base / 28) % 21, jong: base % 28 };
}

export function compose(cho: number, jung: number, jong: number) {
  return String.fromCharCode(0xac00 + cho * 588 + jung * 28 + jong);
}

/** 종성 인덱스 (한글이 아니면 -1) */
export function jongOf(ch: string | undefined): number {
  return decompose(ch)?.jong ?? -1;
}

/** 단어의 마지막 음절 종성을 바꿉니다. */
export function setLastJong(word: string, jong: number): string {
  const d = decompose(word.at(-1));
  if (!d) return word;
  return word.slice(0, -1) + compose(d.cho, d.jung, jong);
}

export function isHangulSyllable(ch: string | undefined): boolean {
  return decompose(ch) !== null;
}

// ── 불규칙 용언 목록 ──

/** ㄷ 불규칙 (듣다→들어) — 끝부분 일치로 판정 */
const D_IRREGULAR = ["듣", "걷", "묻", "깨닫", "싣", "붇", "긷", "일컫"];
/** ㅂ 불규칙 동사 (형용사는 대부분 불규칙이므로 품사로 판정) */
const B_IRREGULAR_VERBS = new Set(["돕", "눕", "줍", "굽", "깁"]);
/** ㅂ 규칙 형용사 (예외) */
const B_REGULAR_ADJ = new Set(["좁", "수줍"]);
/** ㅅ 불규칙 (짓다→지어) */
const S_IRREGULAR = ["짓", "낫", "잇", "붓", "젓", "긋"];
/** 르 → 으 탈락만 일어나는 용언 (따르다→따라) */
const REU_EU_DROP = new Set(["따르", "치르", "들르", "다다르", "우러르"]);
/** 러 불규칙 (푸르다→푸르러) */
const REO_IRREGULAR = new Set(["푸르", "누르", "이르"]);

const endsWithAny = (s: string, list: string[]) => list.some((w) => s.endsWith(w));

export function isDIrregular(stem: string) {
  return jongOf(stem.at(-1)) === JONG.D && endsWithAny(stem, D_IRREGULAR);
}

export function isBIrregular(stem: string, pos = "") {
  if (jongOf(stem.at(-1)) !== JONG.B) return false;
  const lastSyl = stem.at(-1)!;
  if (B_IRREGULAR_VERBS.has(stem) || B_IRREGULAR_VERBS.has(lastSyl)) return true;
  if (B_REGULAR_ADJ.has(stem)) return false;
  // ~답다/~롭다/~스럽다 계열은 항상 불규칙
  if (/(답|롭|럽|깝|갑|겁|쉽|춥|덥|맵|밉|곱|아름답)$/.test(stem) && pos !== "VV") return true;
  return pos === "VA";
}

export function isSIrregular(stem: string) {
  return jongOf(stem.at(-1)) === JONG.S && endsWithAny(stem, S_IRREGULAR);
}

function isYang(jung: number) {
  return jung === V.A || jung === V.YA || jung === V.O;
}

function pickAeo(syl: string): "아" | "어" {
  const d = decompose(syl);
  return d && isYang(d.jung) ? "아" : "어";
}

/**
 * 어간 + '-아/어' 활용형 (해요체의 바탕)
 *   먹 → 먹어, 가 → 가, 오 → 와, 하 → 해, 듣 → 들어, 춥 → 추워, 모르 → 몰라
 */
export function infinitive(stem: string, pos = ""): string {
  if (!stem) return "";
  if (stem.endsWith("하")) return stem.slice(0, -1) + "해";

  const head = stem.slice(0, -1);
  const last = stem.at(-1)!;
  const d = decompose(last);
  if (!d) return stem + "어";

  // 르 불규칙: 모르→몰라, 부르→불러 / 으 탈락: 따르→따라 / 러 불규칙: 푸르→푸르러
  if (last === "르" && head) {
    if (REO_IRREGULAR.has(stem) && pos === "VA") return stem + "러";
    const p = decompose(head.at(-1))!;
    const ending = p && isYang(p.jung) ? "라" : "러";
    if (REU_EU_DROP.has(stem) || !p || p.jong !== 0) return head + (ending === "라" ? "라" : "러");
    return head.slice(0, -1) + compose(p.cho, p.jung, JONG.L) + ending;
  }

  if (d.jong === JONG.D && isDIrregular(stem)) {
    return head + compose(d.cho, d.jung, JONG.L) + pickAeo(last);
  }
  if (d.jong === JONG.B && isBIrregular(stem, pos)) {
    const base = head + compose(d.cho, d.jung, 0);
    return base + (stem.endsWith("돕") || stem.endsWith("곱") ? "와" : "워");
  }
  if (d.jong === JONG.S && isSIrregular(stem)) {
    return head + compose(d.cho, d.jung, 0) + pickAeo(last);
  }
  // ㅎ 불규칙 (형용사): 그렇→그래, 빨갛→빨개, 하얗→하얘
  if (d.jong === JONG.H && pos === "VA" && !stem.endsWith("좋")) {
    const nj = d.jung === V.YA ? V.YAE : d.jung === V.YEO ? V.YE : V.AE;
    return head + compose(d.cho, nj, 0);
  }

  if (d.jong > 0) return stem + pickAeo(last);

  // ── 모음 어간 축약 ──
  switch (d.jung) {
    case V.EU: {
      // 으 탈락: 쓰→써, 바쁘→바빠, 예쁘→예뻐
      const p = decompose(head.at(-1));
      const nj = p && isYang(p.jung) ? V.A : V.EO;
      return head + compose(d.cho, nj, 0);
    }
    case V.A:
    case V.EO:
    case V.AE:
    case V.E:
    case V.YEO:
      return stem; // 가→가, 서→서, 보내→보내, 켜→켜
    case V.O:
      return head + compose(d.cho, V.WA, 0); // 오→와
    case V.U:
      if (stem === "푸") return "퍼";
      return head + compose(d.cho, V.WO, 0); // 주→줘
    case V.I:
      return head + compose(d.cho, V.YEO, 0); // 마시→마셔
    case V.OE:
      return head + compose(d.cho, V.WAE, 0); // 되→돼
    default:
      return stem + pickAeo(last); // 뛰→뛰어, 띄→띄어
  }
}

/** 어간 + '-ㅂ니다/습니다' (합쇼체 평서형) */
export function hapsyoForm(stem: string): string {
  const d = decompose(stem.at(-1));
  if (!d) return stem + "습니다";
  if (d.jong === 0 || d.jong === JONG.L) return setLastJong(stem, JONG.B) + "니다";
  return stem + "습니다";
}

/** 어간 + '-(으)세요' / '-(으)십시오' (존대 명령) */
export function honorificImperative(stem: string, ending: "세요" | "십시오", pos = ""): string {
  const d = decompose(stem.at(-1));
  if (!d) return stem + ending;
  if (d.jong === 0) return stem + ending;
  if (d.jong === JONG.L) return setLastJong(stem, 0) + ending; // 만들→만드세요
  if (d.jong === JONG.D && isDIrregular(stem)) return setLastJong(stem, JONG.L) + "으" + ending;
  if (d.jong === JONG.B && isBIrregular(stem, pos)) return setLastJong(stem, 0) + "우" + ending;
  if (d.jong === JONG.S && isSIrregular(stem)) return setLastJong(stem, 0) + "으" + ending;
  return stem + "으" + ending;
}

/** 어간 + '-ㅂ시다/읍시다' (합쇼체 청유) */
export function hapsyoPropose(stem: string): string {
  const d = decompose(stem.at(-1));
  if (!d) return stem + "읍시다";
  if (d.jong === 0 || d.jong === JONG.L) return setLastJong(stem, JONG.B) + "시다";
  return stem + "읍시다";
}

/**
 * 표면형 "…다"(평서형 해라체)를 합쇼체로 바꿉니다. 어간 정보 없이 받침만으로 판정합니다.
 *   먹는다→먹습니다, 간다→갑니다, 만든다→만듭니다, 멀다→멉니다, 갔다→갔습니다, 좋다→좋습니다
 * 처리할 수 없으면 null.
 */
export function declarativeToHapsyo(word: string): string | null {
  if (!word.endsWith("다") || word.length < 2) return null;
  const body = word.slice(0, -1);
  if (body.length >= 2 && body.endsWith("는")) return body.slice(0, -1) + "습니다";
  const d = decompose(body.at(-1));
  if (!d) return null;
  if (d.jong === 0 || d.jong === JONG.N || d.jong === JONG.L) return setLastJong(body, JONG.B) + "니다";
  return body + "습니다";
}
