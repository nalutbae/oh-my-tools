import { describe, it, expect } from "vitest";
import { convertDate, formatDate, ganzhi, DateInputError } from "./date-conversion";

describe("convertDate", () => {
  it("양력 → 음력 윤달 표시 (2023-04-10 = 음력 윤2월 20일)", async () => {
    const [, lunar] = await convertDate({ type: "gregorian", year: 2023, month: 4, day: 10 });
    expect(lunar).toMatchObject({ year: 2023, month: 2, day: 20, leap: true });
    expect(formatDate(lunar.year, lunar.month, lunar.day, "yyyy-mm-dd", undefined, lunar.leap)).toBe("2023-02-20 (윤달)");
  });

  it("음력 윤달 입력", async () => {
    const [, solar] = await convertDate({ type: "lunar", year: 2023, month: 2, day: 1, leap: true });
    expect(solar).toMatchObject({ year: 2023, month: 3, day: 22 });
    const [, normal] = await convertDate({ type: "lunar", year: 2023, month: 2, day: 1 });
    expect(normal).toMatchObject({ year: 2023, month: 2, day: 20 });
  });

  it("양력 결과에 요일, 음력 결과에 간지", async () => {
    const [g, l] = await convertDate({ type: "gregorian", year: 2024, month: 2, day: 10 });
    expect(g.note).toBe("토요일");
    expect(l.note).toBe("갑진년 · 용띠");
    expect(ganzhi(1984)).toBe("갑자년 · 쥐띠");
  });

  it("존재하지 않는 날짜는 DateInputError", async () => {
    await expect(convertDate({ type: "lunar", year: 2023, month: 1, day: 30 })).rejects.toBeInstanceOf(DateInputError);
    await expect(convertDate({ type: "lunar", year: 2023, month: 3, day: 1, leap: true })).rejects.toBeInstanceOf(DateInputError);
    await expect(convertDate({ type: "persian", year: 1402, month: 13, day: 1 })).rejects.toBeInstanceOf(DateInputError);
    await expect(convertDate({ type: "gregorian", year: 2023, month: 2, day: 30 })).rejects.toBeInstanceOf(DateInputError);
    await expect(convertDate({ type: "lunar", year: 2023, month: 0, day: 1 })).rejects.toBeInstanceOf(DateInputError);
  });

  it("페르시아력 왕복", async () => {
    const [, , persian] = await convertDate({ type: "gregorian", year: 2024, month: 3, day: 20 });
    expect(persian).toMatchObject({ year: 1403, month: 1, day: 1 });
  });
});
