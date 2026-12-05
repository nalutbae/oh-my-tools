import { describe, it, expect } from "vitest";
import { simpleHonorific, autoDeclarative, DEFAULT_SIMPLE_RULES } from "./honorific-simple";

const c = (t: string) => simpleHonorific(t, DEFAULT_SIMPLE_RULES);

describe("autoDeclarative (받침 분석)", () => {
  it.each([
    ["갔다", "갔습니다"],
    ["있다", "있습니다"],
    ["오겠다", "오겠습니다"],
    ["추웠다", "추웠습니다"],
    ["먹는다", "먹습니다"],
    ["찾는다", "찾습니다"],
    ["간다", "갑니다"],
    ["부른다", "부릅니다"],
    ["만든다", "만듭니다"],
    ["멀다", "멉니다"],
    ["좋다", "좋습니다"],
    ["없다", "없습니다"],
    ["학생이다", "학생입니다"],
    ["행복하다", "행복합니다"],
    ["아니다", "아닙니다"],
    ["크다", "큽니다"],
    ["바쁘다", "바쁩니다"],
  ])("%s → %s", (src, dst) => {
    expect(autoDeclarative(src)).toBe(dst);
  });

  it.each(["바다", "나보다", "갑니다", "먹습니다", "다니다"])("%s 은(는) 바꾸지 않음", (w) => {
    expect(autoDeclarative(w)).toBeNull();
  });
});

describe("simpleHonorific", () => {
  it("문장 중간(공백 앞) 어미도 변환", () => {
    expect(c("나는 학생이다 그리고 너도 학생이다.")).toBe("나는 학생입니다 그리고 너도 학생입니다.");
  });

  it("~는다 오변환 방지", () => {
    expect(c("그는 밥을 찾는다.")).toBe("그는 밥을 찾습니다.");
    expect(c("그는 노래를 부른다.")).toBe("그는 노래를 부릅니다.");
  });

  it("연결어미·관형형은 그대로", () => {
    expect(c("밝혔다고 전했다.")).toBe("밝혔다고 전했습니다.");
    expect(c("먹었다는 사실")).toBe("먹었다는 사실");
    expect(c("날마다 바다에 간다.")).toBe("날마다 바다에 갑니다.");
  });

  it("따옴표·괄호 앞", () => {
    expect(c("그는 \"좋다\"라고 했다.")).toBe("그는 \"좋습니다\"라고 했습니다.");
    expect(c("(확정됐다)")).toBe("(확정됐습니다)");
  });

  it("이미 경어체면 그대로 (멱등)", () => {
    const once = c("그는 갔다. 날씨가 좋다.");
    expect(c(once)).toBe(once);
  });

  it("의문형", () => {
    expect(c("어디 가니?")).toBe("어디 갑니까?");
    expect(c("밥 먹었니?")).toBe("밥 먹었습니까?");
    expect(c("우리 언니?")).toBe("우리 언니?");
  });

  it("auto: false 면 사용자 규칙만 적용", () => {
    expect(simpleHonorific("그는 갔다. 해라", DEFAULT_SIMPLE_RULES, { auto: false })).toBe("그는 갔다. 하십시오");
  });
});
