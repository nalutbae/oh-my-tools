import { describe, it, expect } from "vitest";
import { diffText, tokenize } from "./diff";

const changed = (a: string, b: string) => diffText(a, b).filter((s) => s.changed).map((s) => s.text);

describe("diffText", () => {
  it("같으면 변경 없음", () => {
    expect(diffText("가 나 다", "가 나 다")).toEqual([{ text: "가 나 다", changed: false }]);
  });

  it("바뀐 어절만 표시", () => {
    expect(changed("그는 갔다. 나도 갔다.", "그는 갔습니다. 나도 갔습니다.")).toEqual(["갔습니다", "갔습니다"]);
  });

  it("삽입·삭제가 섞여도 정렬 유지", () => {
    expect(changed("a b c d e f", "a X c d Y Z e f").map((s) => s.trim())).toEqual(["X", "Y Z"]);
    expect(changed("a b c d", "c d")).toEqual([]);
    expect(changed("", "새 글")).toEqual(["새 글"]);
  });

  it("결과를 이어 붙이면 변환 후 텍스트", () => {
    const a = "목차로 돌아가기\n\n \n\n질문: 무엇인가?\n공격이 있었다.";
    const b = ".\n\n<제목>\n\n질문: 무엇입니까?\n공격이 있었습니다.";
    expect(diffText(a, b).map((s) => s.text).join("")).toBe(b);
  });

  it("무작위 입력에서 공통 토큰은 실제로 원문의 부분 수열", () => {
    const words = ["가", "나", "다", "라", " ", "."];
    for (let t = 0; t < 2000; t++) {
      const rand = () => Array.from({ length: Math.floor(Math.random() * 30) }, () => words[Math.floor(Math.random() * words.length)]).join("");
      const a = rand(), b = rand();
      const segs = diffText(a, b);
      expect(segs.map((s) => s.text).join("")).toBe(b);
      // 세그먼트를 이어 붙이면 떨어진 토큰이 합쳐질 수 있으므로 세그먼트별로 토큰화
      const kept = segs.filter((s) => !s.changed).flatMap((s) => tokenize(s.text));
      const ta = tokenize(a);
      let i = 0;
      for (const k of kept) { while (i < ta.length && ta[i] !== k) i++; expect(i).toBeLessThan(ta.length); i++; }
    }
  });
});
