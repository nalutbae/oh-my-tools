import { describe, it, expect } from "vitest";
import { compareLines, compareInline, lineStats, inlineStats, unifiedDiff, splitLines } from "./text-compare";

/** unified diff를 before에 적용해 after를 복원합니다 (패치 유효성 검사용) */
function applyPatch(before: string, patch: string): string {
  const src = splitLines(before);
  const out: string[] = [];
  let pos = 0;
  const lines = patch.split("\n").slice(2);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^@@ -(\d+),(\d+) \+\d+,\d+ @@$/);
    if (!m) continue;
    const start = Number(m[2]) === 0 ? Number(m[1]) : Number(m[1]) - 1;
    while (pos < start) out.push(src[pos++]);
    for (i++; i < lines.length && !lines[i].startsWith("@@"); i++) {
      const l = lines[i];
      if (l === "" && i === lines.length - 1) break;
      if (l[0] === " ") { expect(src[pos]).toBe(l.slice(1)); out.push(src[pos++]); }
      else if (l[0] === "-") { expect(src[pos]).toBe(l.slice(1)); pos++; }
      else if (l[0] === "+") out.push(l.slice(1));
    }
    i--;
  }
  while (pos < src.length) out.push(src[pos++]);
  return out.join("\n");
}

describe("compareLines", () => {
  it("같은 텍스트", () => {
    const rows = compareLines("a\nb", "a\nb");
    expect(lineStats(rows)).toEqual({ added: 0, removed: 0, modified: 0, identical: true });
  });

  it("추가·삭제·수정 구분과 줄 번호", () => {
    const rows = compareLines("첫째 줄\n둘째 줄\n셋째 줄", "첫째 줄\n둘째 줄입니다\n넷째\n셋째 줄\n끝");
    expect(rows.map((r) => r.type)).toEqual(["equal", "modify", "insert", "equal", "insert"]);
    const mod = rows[1];
    expect(mod.left?.no).toBe(2);
    expect(mod.right?.no).toBe(2);
    expect(mod.right?.parts?.filter((p) => p.changed).map((p) => p.text)).toEqual(["줄입니다"]);
    expect(rows[3]).toMatchObject({ left: { no: 3 }, right: { no: 4 } });
    expect(lineStats(rows)).toMatchObject({ added: 2, removed: 0, modified: 1 });
  });

  it("공백·대소문자 무시", () => {
    expect(lineStats(compareLines("Hello  World", "hello world ", { ignoreCase: true, ignoreWhitespace: true })).identical).toBe(true);
    expect(lineStats(compareLines("Hello  World", "hello world ")).identical).toBe(false);
  });

  it("빈 텍스트와 비교", () => {
    expect(lineStats(compareLines("", "a\nb"))).toMatchObject({ added: 2 });
    expect(lineStats(compareLines("a\nb", ""))).toMatchObject({ removed: 2 });
  });
});

describe("compareInline", () => {
  it("단어 단위", () => {
    const segs = compareInline("나는 사과를 먹었다", "나는 배를 먹었다", "word");
    expect(segs).toEqual([
      { type: "equal", text: "나는 " },
      { type: "delete", text: "사과를" },
      { type: "insert", text: "배를" },
      { type: "equal", text: " 먹었다" },
    ]);
    expect(inlineStats(segs)).toMatchObject({ added: 2, removed: 3, identical: false });
  });

  it("글자 단위 (이모지 포함)", () => {
    const segs = compareInline("a😀c", "a😁c", "char");
    expect(segs.filter((s) => s.type !== "equal").map((s) => s.text)).toEqual(["😀", "😁"]);
  });
});

describe("unifiedDiff", () => {
  it("차이가 없으면 빈 문자열", () => {
    expect(unifiedDiff("a\nb", "a\nb")).toBe("");
  });

  it("diff -u 형식", () => {
    expect(unifiedDiff("a\nb\nc", "a\nB\nc", { fromLabel: "old", toLabel: "new" })).toBe(
      "--- old\n+++ new\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n",
    );
  });

  it("무작위 입력: 패치를 적용하면 결과와 같음", () => {
    const pool = ["a", "b", "c", "d", "", "가나"];
    const rand = () => Array.from({ length: Math.floor(Math.random() * 25) }, () => pool[Math.floor(Math.random() * pool.length)]).join("\n");
    for (let t = 0; t < 500; t++) {
      const a = rand();
      const b = rand();
      const patch = unifiedDiff(a, b, { context: t % 4 });
      if (splitLines(a).join("\n") === splitLines(b).join("\n")) expect(patch).toBe("");
      else expect(applyPatch(a, patch)).toBe(splitLines(b).join("\n"));
    }
  });
});
