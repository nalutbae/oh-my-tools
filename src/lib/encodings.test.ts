import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { transform, encodingMethods, ERROR_PREFIX } from "./encodings";

const enc = (id: string, s: string) => transform(id, "encode", s);
const dec = (id: string, s: string) => transform(id, "decode", s);
const SAMPLES = ["", "hello", "안녕하세요, 세상!", "emoji 😀 𠜎", "a".repeat(55), "가".repeat(100), "x".repeat(70000)];

describe("encodings", () => {
  it("MD5는 UTF-8 기준으로 Node crypto와 같음", () => {
    for (const s of SAMPLES) expect(enc("md5", s)).toBe(createHash("md5").update(s).digest("hex"));
  });

  it("HEX / Binary / URL(전체)는 UTF-8 바이트 기준", () => {
    expect(enc("hex", "안")).toBe("EC 95 88");
    expect(dec("hex", "EC 95 88")).toBe("안");
    expect(enc("binary", "안")).toBe("11101100 10010101 10001000");
    expect(enc("url-all", "한")).toBe("%ED%95%9C");
  });

  it("Base64는 Node Buffer와 같음", () => {
    for (const s of SAMPLES) expect(enc("base64", s)).toBe(Buffer.from(s).toString("base64"));
    expect(enc("base64url", "😀?>")).toBe(Buffer.from("😀?>").toString("base64url"));
  });

  it("인코딩 → 디코딩 왕복", () => {
    for (const m of encodingMethods.filter((x) => x.id !== "md5" && x.id !== "html")) {
      // md5는 단방향, html 디코딩은 브라우저 DOM이 필요해 제외
      for (const s of SAMPLES) expect(dec(m.id, enc(m.id, s)), `${m.id}: ${s.slice(0, 20)}`).toBe(s);
    }
  });

  it("잘못된 입력은 예외 대신 오류 메시지", () => {
    expect(enc("url", "\uD800")).toMatch(new RegExp(`^${ERROR_PREFIX}`));
    expect(dec("url", "%E0%A4%A")).toMatch(new RegExp(`^${ERROR_PREFIX}`));
    expect(dec("hex", "ZZ")).toMatch(new RegExp(`^${ERROR_PREFIX}`));
    expect(dec("hex", "FF")).toMatch(new RegExp(`^${ERROR_PREFIX}`)); // 잘못된 UTF-8
    expect(dec("base64", "!!!")).toMatch(new RegExp(`^${ERROR_PREFIX}`));
  });

  it("Unicode Escape는 서로게이트 쌍을 한 문자로", () => {
    expect(enc("unicode-escape", "안😀")).toBe("\\uC548\\u{1F600}");
  });
});
