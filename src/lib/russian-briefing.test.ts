import { describe, it, expect } from "vitest";
import { simpleBriefing, diffSimpleBriefing, DEFAULT_BRIEFING_RULES } from "./russian-briefing";

describe("simpleBriefing", () => {
  it("단어 치환 + 경어체 변환", () => {
    expect(simpleBriefing("키이우에서 공격이 있었다. 북한군이 이동한다.")).toBe(
      "키예프에서 공격이 있었습니다. 조선군이 이동합니다.",
    );
  });

  it("비교 결과에 경어체 변환도 표시", () => {
    const changed = diffSimpleBriefing("공격이 있었다.").filter((s) => s.changed).map((s) => s.text);
    expect(changed).toEqual(["있었습니다"]);
  });

  it("패턴이 빈 규칙이 있어도 멈추지 않음", () => {
    const rules = [...DEFAULT_BRIEFING_RULES, { pattern: "", replacement: "", description: "" }, { pattern: "x*", replacement: "y", description: "" }];
    expect(simpleBriefing("공격이 있었다.", rules)).toBe("공격이 있었습니다.");
  });
});
