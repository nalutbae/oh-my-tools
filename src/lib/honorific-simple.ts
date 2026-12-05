/**
 * 단순 경어체 변환 라이브러리 (합쇼체)
 *
 * 형태소 분석기 없이 동작하며, 다른 메뉴에서도 import하여 사용할 수 있습니다.
 *
 * 처리 순서
 * 1. 사용자 규칙(정규표현식 치환)을 순서대로 적용합니다. — 예외·고유 표현용
 * 2. 받침 분석 기반 자동 변환을 적용합니다.
 *    "…다"로 끝나는 어절의 마지막 음절 받침을 보고 어미를 고릅니다.
 *      ㅆ(갔다·있다·겠다) → 습니다,  는다 → 습니다,  ㄴ/ㄹ(간다·멀다) → ㅂ니다,
 *      그 밖의 받침(좋다·없다) → 습니다,  이다 → 입니다,  하다 → 합니다
 *    받침 없는 "…다"는 명사(바다, 나보다)와 구분할 수 없어 형용사 목록에 있는 것만 바꿉니다.
 *    이미 "…니다"로 끝나는 어절은 건드리지 않으므로 여러 번 적용해도 결과가 같습니다.
 *
 * ⚠️ JavaScript의 \b는 한글에서 동작하지 않으므로 어절 끝은 WORD_END lookahead로 판정합니다.
 *    문자열로 정규식을 쓸 때 \s는 반드시 "\\s"로 이스케이프해야 합니다.
 *
 * 사용법:
 *   import { simpleHonorific, DEFAULT_SIMPLE_RULES } from "@/lib/honorific-simple";
 *   const result = simpleHonorific("나는 학생이다.", DEFAULT_SIMPLE_RULES);
 */

import { JONG, jongOf, setLastJong, declarativeToHapsyo } from "./hangul";

export interface SimpleRule {
  /** 검색 패턴 (정규표현식 문자열) */
  pattern: string;
  /** 치환 문자열 ($1, $2 등 그룹 참조 가능) */
  replacement: string;
  /** 규칙 설명 (UI 표시용) */
  description: string;
}

/** 규칙 패턴에서 쓰는 "어절 끝" 조건 (공백·문장부호·따옴표·괄호·줄끝) */
export const WORD_END = "(?=[\\s,.?!;:'\"”’」』)\\]}…~]|$)";

/**
 * 기본 사용자 규칙 세트
 *
 * 일반적인 "…다" 어미는 아래 autoDeclarative() 가 받침을 분석해 자동 변환하므로
 * 여기에는 자동 변환이 다루지 못하는 예외만 둡니다.
 * 사용자 규칙은 자동 변환보다 먼저 실행되며, 결과가 "…니다"로 끝나면 자동 변환이 건드리지 않습니다.
 */
export const DEFAULT_SIMPLE_RULES: SimpleRule[] = [
  { pattern: "\\u200B", replacement: "", description: "폭 없는 공백 제거" },
  { pattern: "해라" + WORD_END, replacement: "하십시오", description: "해라 → 하십시오" },
  { pattern: "하자" + WORD_END, replacement: "합시다", description: "하자 → 합시다" },
];

export interface SimpleOptions {
  /** 받침 분석 기반 자동 어미 변환 사용 여부 (기본값 true) */
  auto?: boolean;
}

/** 받침 없는 어간으로 끝나는 형용사 (사전형 "…다"가 문장에 그대로 쓰이는 것) */
const VOWEL_ADJECTIVES = [
  "크", "싸", "짜", "바쁘", "기쁘", "슬프", "아프", "예쁘", "나쁘", "고프", "비싸", "빠르",
  "느리", "다르", "어리", "흐리", "게으르", "푸르", "바르", "이르", "그르", "드세",
];

/** "…니"로 끝나지만 의문형 어미가 아닌 명사 */
const NI_NOUNS = ["언니", "머니"]; // 어머니·할머니·주머니 포함

/**
 * "…다"로 끝나는 어절 하나를 합쇼체로 바꿉니다. 바꿀 수 없으면 null.
 *   갔다→갔습니다, 먹는다→먹습니다, 간다→갑니다, 멀다→멉니다, 좋다→좋습니다, 학생이다→학생입니다
 */
export function autoDeclarative(word: string): string | null {
  if (!word.endsWith("다") || word.length < 2) return null;
  const body = word.slice(0, -1);
  const last = body.at(-1)!;

  if (body.endsWith("니")) {
    // 이미 합쇼체(…니다)인 경우는 그대로, "아니다"만 변환
    return body.endsWith("아니") ? body.slice(0, -2) + "아닙니다" : null;
  }
  if (last === "이") return body.slice(0, -1) + "입니다"; // 이다 → 입니다
  if (last === "하") return body.slice(0, -1) + "합니다"; // 하다 → 합니다
  if (last === "시" && body.length >= 2) return body.slice(0, -1) + "십니다"; // 계시다 → 계십니다

  const jong = jongOf(last);
  if (jong === 0) {
    // 받침 없는 "…다"는 명사+다(바다, 나보다)와 구분이 안 되므로 형용사 목록만 처리
    const adj = VOWEL_ADJECTIVES.find((a) => (a.length === 1 ? body === a : body.endsWith(a)));
    return adj ? declarativeToHapsyo(word) : null;
  }
  return declarativeToHapsyo(word);
}

/** "…니?" 의문형을 합쇼체로: 가니?→갑니까?, 먹었니?→먹었습니까? */
function autoQuestion(word: string): string | null {
  if (!word.endsWith("니") || word.length < 2) return null;
  if (word === "니" || NI_NOUNS.some((n) => word.endsWith(n))) return null;
  const body = word.slice(0, -1);
  const jong = jongOf(body.at(-1));
  if (jong < 0) return null;
  if (jong === 0 || jong === JONG.L) return setLastJong(body, JONG.B) + "니까";
  return body + "습니까";
}

const AUTO_DECL = new RegExp("([가-힣]+다)" + WORD_END, "gm");
const AUTO_QUESTION = /([가-힣]+니)(?=\?)/gm;

/** 받침 분석 기반 자동 변환 */
export function autoHonorific(text: string): string {
  return text
    .replace(AUTO_DECL, (m, w: string) => autoDeclarative(w) ?? m)
    .replace(AUTO_QUESTION, (m, w: string) => autoQuestion(w) ?? m);
}

/**
 * 단순 경어체(합쇼체) 변환을 수행합니다.
 * 사용자 규칙(정규표현식)을 먼저 적용한 뒤, 받침 분석 기반 자동 변환을 적용합니다.
 *
 * @param text 변환할 텍스트
 * @param rules 치환 규칙 배열 (기본값: DEFAULT_SIMPLE_RULES)
 * @param options auto: 자동 어미 변환 사용 여부
 * @returns 변환된 텍스트
 */
export function simpleHonorific(
  text: string,
  rules: SimpleRule[] = DEFAULT_SIMPLE_RULES,
  options: SimpleOptions = {},
): string {
  let result = text;
  for (const rule of rules) {
    if (!rule.pattern) continue;
    try {
      const regex = new RegExp(rule.pattern, "gm");
      result = result.replace(regex, rule.replacement);
    } catch {
      // 잘못된 정규표현식은 스킵
    }
  }
  return options.auto === false ? result : autoHonorific(result);
}

/**
 * 입력 텍스트와 변환 결과를 비교하여 변경된 부분을 강조합니다.
 *
 * @returns 토큰 배열 (각 토큰은 text + changed 여부)
 */
export function diffSimpleHonorific(
  text: string,
  rules: SimpleRule[] = DEFAULT_SIMPLE_RULES,
  options: SimpleOptions = {},
): { text: string; changed: boolean }[] {
  return diffText(text, simpleHonorific(text, rules, options));
}

/** 두 텍스트를 어절 토큰 단위로 비교해 바뀐 부분을 표시합니다. */
export function diffText(before: string, after: string): { text: string; changed: boolean }[] {
  return diffTokens(tokenize(before), tokenize(after));
}

// ── 내부 유틸리티 ──

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let buf = "";
  for (const ch of text) {
    if (/[가-힣a-zA-Z0-9]/.test(ch)) {
      buf += ch;
    } else {
      if (buf) { tokens.push(buf); buf = ""; }
      tokens.push(ch);
    }
  }
  if (buf) tokens.push(buf);
  return tokens;
}

function diffTokens(
  src: string[],
  dst: string[],
): { text: string; changed: boolean }[] {
  const result: { text: string; changed: boolean }[] = [];
  let si = 0;
  let di = 0;
  while (si < src.length && di < dst.length) {
    if (src[si] === dst[di]) {
      result.push({ text: dst[di], changed: false });
      si++;
      di++;
    } else {
      let found = false;
      for (let ahead = 1; ahead <= 3 && si + ahead < src.length; ahead++) {
        if (src[si + ahead] === dst[di]) {
          for (let k = 0; k < ahead; k++) result.push({ text: src[si + k], changed: true });
          si += ahead;
          found = true;
          break;
        }
      }
      if (!found) {
        for (let ahead = 1; ahead <= 3 && di + ahead < dst.length; ahead++) {
          if (src[si] === dst[di + ahead]) {
            for (let k = 0; k < ahead; k++) result.push({ text: dst[di + k], changed: true });
            di += ahead;
            found = true;
            break;
          }
        }
      }
      if (!found) {
        result.push({ text: dst[di], changed: true });
        si++;
        di++;
      }
    }
  }
  while (di < dst.length) {
    result.push({ text: dst[di], changed: true });
    di++;
  }
  return result;
}