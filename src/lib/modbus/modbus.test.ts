import { describe, it, expect } from "vitest";
import { crc16, lrc, toHex, toRtu, toAscii, toTcp, parseHex, stripLinePrefix } from "./codec";
import { analyze, convertFrame, splitRtu } from "./frame";
import { decodePdu, refNotation } from "./pdu";
import { decodeValues, encodeValues, decodeValue } from "./values";
import { buildRequestPdu, parseCoils } from "./build";
import { serialTiming } from "./timing";

const fields = (text: string) => analyze(text).frames[0].fields.map((f) => `${f.name}=${toHex(analyze(text).frames[0].bytes.slice(f.start, f.start + f.length))}`);

describe("체크섬", () => {
  it("CRC-16/MODBUS 알려진 값", () => {
    expect(toHex(toRtu(1, [0x03, 0, 0, 0, 0x0a]))).toBe("01 03 00 00 00 0A C5 CD");
    expect(toHex(toRtu(0x11, [0x03, 0x00, 0x6b, 0x00, 0x03]))).toBe("11 03 00 6B 00 03 76 87");
    expect(crc16([0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39])).toBe(0x4b37); // CRC 카탈로그 check 값
  });
  it("LRC 알려진 값", () => {
    expect(lrc([0x11, 0x03, 0x00, 0x6b, 0x00, 0x03])).toBe(0x7e);
    expect(toAscii(1, [3, 0, 0, 0, 1])).toBe(":010300000001FB\r\n");
  });
});

describe("입력 해석", () => {
  it("여러 16진 표기", () => {
    expect(parseHex("01 03 00 00")).toEqual([1, 3, 0, 0]);
    expect(parseHex("0x01,0x03, 0x0A")).toEqual([1, 3, 10]);
    expect(parseHex("0103000A")).toEqual([1, 3, 0, 10]);
    expect(parseHex("\\x01\\x03")).toEqual([1, 3]);
    expect(() => parseHex("01 0G")).toThrow();
    expect(() => parseHex("01030")).toThrow();
  });
  it("타임스탬프·방향 표시 제거", () => {
    expect(stripLinePrefix("[12:00:01.123] TX: 01 03")).toBe("01 03");
    expect(stripLinePrefix("12:00:01 RX> 01 03")).toBe("01 03");
    expect(stripLinePrefix("01 03 00 00")).toBe("01 03 00 00");
  });
});

describe("프레임 해석", () => {
  it("RTU 보유 레지스터 읽기 요청", () => {
    const { frames } = analyze("01 03 00 00 00 0A C5 CD");
    const f = frames[0];
    expect(f.format).toBe("rtu");
    expect(f.check?.ok).toBe(true);
    expect(f.info.direction).toBe("request");
    expect(f.info.summary).toBe("보유 레지스터 읽기 요청: 40001부터 10개");
    expect(fields("01 03 00 00 00 0A C5 CD")).toEqual([
      "슬레이브 주소=01", "기능 코드=03", "시작 주소=00 00", "레지스터 개수=00 0A", "CRC-16=C5 CD",
    ]);
  });

  it("CRC 오류 표시", () => {
    const f = analyze("01 03 00 00 00 0A C5 CC").frames[0];
    expect(f.check?.ok).toBe(false);
    expect(f.issues[0]).toContain("C5 CD");
  });

  it("요청+응답이 이어진 스트림을 나누고 짝지음", () => {
    const req = toRtu(1, [3, 0, 0x10, 0, 2]);
    const res = toRtu(1, [3, 4, 0x40, 0x48, 0xf5, 0xc3]);
    const { frames } = analyze(toHex([...req, ...res]));
    expect(frames).toHaveLength(2);
    expect(frames[1].info.direction).toBe("response");
    expect(frames[1].pairedWith).toBe(0);
    expect(frames[1].info.startAddress).toBe(16);
    expect(frames[1].info.registers).toEqual([0x4048, 0xf5c3]);
  });

  it("줄마다 다른 프레임, 로그 형식", () => {
    const text = `[10:00:00] TX: ${toHex(toRtu(5, [1, 0, 0, 0, 10]))}\n[10:00:01] RX: ${toHex(toRtu(5, [1, 2, 0b1010_0101, 0b11]))}`;
    const { frames } = analyze(text);
    expect(frames.map((f) => f.info.direction)).toEqual(["request", "response"]);
    expect(frames[1].info.coils?.map(Number).join("")).toBe("1010010111");
  });

  it("예외 응답", () => {
    const f = analyze("01 83 02 C0 F1").frames[0];
    expect(f.check?.ok).toBe(true);
    expect(f.info.exception).toBe(2);
    expect(f.info.summary).toContain("잘못된 데이터 주소");
  });

  it("에코 기능(05, 06)", () => {
    const { frames } = analyze("01 05 00 00 FF 00 8C 3A\n01 05 00 00 FF 00 8C 3A");
    expect(frames[0].check?.ok).toBe(true);
    expect(frames[0].info.summary).toContain("ON");
    expect(frames[1].pairedWith).toBe(0);
    expect(analyze("01 06 00 01 00 03 98 0B").frames[0].check?.ok).toBe(true);
  });

  it("레지스터 여러 개 쓰기 요청", () => {
    const f = analyze("01 10 00 01 00 02 04 00 0A 01 02 92 30").frames[0];
    expect(f.check?.ok).toBe(true);
    expect(f.info.registers).toEqual([10, 258]);
    expect(f.issues).toEqual([]);
  });

  it("ASCII 프레임", () => {
    const f = analyze(":1103006B00037E").frames[0];
    expect(f.format).toBe("ascii");
    expect(f.check?.ok).toBe(true);
    expect(f.info.summary).toBe("보유 레지스터 읽기 요청: 40108부터 3개");
    expect(analyze(":1103006B000300").frames[0].check?.ok).toBe(false);
  });

  it("TCP 프레임 (여러 개 이어짐)", () => {
    const a = toTcp(1, [3, 0, 0, 0, 2], 7);
    const b = toTcp(1, [3, 4, 0, 1, 0, 2], 7);
    const { frames } = analyze(toHex([...a, ...b]));
    expect(frames.map((f) => f.format)).toEqual(["tcp", "tcp"]);
    expect(frames[0].tcp?.transactionId).toBe(7);
    expect(frames[1].pairedWith).toBe(0);
    expect(frames[0].issues).toEqual([]);
  });

  it("형식 상호 변환", () => {
    const c = convertFrame(0x11, [3, 0, 0x6b, 0, 3], 1);
    expect(c.rtu).toBe("11 03 00 6B 00 03 76 87");
    expect(c.ascii).toBe(":1103006B00037E");
    expect(c.tcp).toBe("00 01 00 00 00 06 11 03 00 6B 00 03");
    // 변환 결과를 다시 해석하면 같은 내용
    for (const t of [c.rtu, c.ascii, c.tcp]) expect(analyze(t).frames[0].info.summary).toBe("보유 레지스터 읽기 요청: 40108부터 3개");
  });

  it("장치 식별(2B/0E) 응답", () => {
    const vendor = Array.from(new TextEncoder().encode("ACME"));
    const pdu = [0x2b, 0x0e, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, vendor.length, ...vendor];
    const f = analyze(toHex(toRtu(1, pdu))).frames[0];
    expect(f.info.direction).toBe("response");
    expect(f.info.summary).toContain("ACME");
  });

  it("길이가 틀리면 알림", () => {
    const info = decodePdu([0x10, 0, 1, 0, 2, 4, 0, 10]);
    expect(info.issues.join()).toMatch(/길이|부족/);
  });

  it("모든 생성 가능 요청이 스트림 분리·해석에서 요청으로 인식됨", () => {
    const pdus = [
      buildRequestPdu({ fc: 1, address: 0, quantity: 20 }),
      buildRequestPdu({ fc: 4, address: 100, quantity: 2 }),
      buildRequestPdu({ fc: 0x0f, address: 0, coils: [true, false, true] }),
      buildRequestPdu({ fc: 0x10, address: 0, registers: [1, 2, 3] }),
      buildRequestPdu({ fc: 0x16, address: 4, andMask: 0xf2, orMask: 0x25 }),
      buildRequestPdu({ fc: 0x17, address: 3, quantity: 6, writeAddress: 14, registers: [0xff, 0xff, 0xff] }),
      buildRequestPdu({ fc: 0x2b, readDeviceIdCode: 1, objectId: 0 }),
      buildRequestPdu({ fc: 0x08, subFunction: 0, data: 0xa537 }),
    ];
    const stream = pdus.flatMap((p) => toRtu(9, p));
    expect(splitRtu(stream)).toHaveLength(pdus.length);
    for (const p of pdus) {
      const info = decodePdu(p);
      expect(info.issues, toHex(p)).toEqual([]);
      expect(["request", "echo"]).toContain(info.direction);
    }
  });
});

describe("값 변환", () => {
  it("FLOAT32 바이트 순서", () => {
    expect(decodeValue([0x4048, 0xf5c3], "float32", "ABCD")).toBe("3.14");
    expect(decodeValue([0xf5c3, 0x4048], "float32", "CDAB")).toBe("3.14");
    expect(decodeValue([0x4840, 0xc3f5], "float32", "BADC")).toBe("3.14");
    expect(decodeValue([0xc3f5, 0x4840], "float32", "DCBA")).toBe("3.14");
    for (const o of ["ABCD", "CDAB", "BADC", "DCBA"] as const) {
      expect(decodeValue(encodeValues("3.14", "float32", o), "float32", o)).toBe("3.14");
    }
  });

  it("정수 왕복과 범위 검사", () => {
    expect(encodeValues("-1", "int16")).toEqual([0xffff]);
    expect(encodeValues("100000", "uint32", "ABCD")).toEqual([0x0001, 0x86a0]);
    expect(encodeValues("100000", "uint32", "CDAB")).toEqual([0x86a0, 0x0001]);
    expect(decodeValue([0xffff, 0xffff, 0xffff, 0xfffe], "int64")).toBe("-2");
    expect(() => encodeValues("70000", "uint16")).toThrow();
    expect(encodeValues("0x1F, 0b11", "uint16")).toEqual([31, 3]);
    expect(decodeValues([1, 2, 3, 4, 5], "uint32").map((v) => v.value)).toEqual(["65538", "196612"]);
  });

  it("문자열", () => {
    expect(encodeValues("ABC", "ascii")).toEqual([0x4142, 0x4300]);
    expect(decodeValue([0x4142, 0x4300], "ascii")).toBe("ABC␀");
  });
});

describe("기타", () => {
  it("관례적 주소 표기", () => {
    expect(refNotation("holding", 0)).toBe("40001");
    expect(refNotation("input", 9)).toBe("30010");
    expect(refNotation("coil", 0)).toBe("00001");
    expect(refNotation("holding", 9999)).toBe("410000");
  });
  it("코일 입력", () => {
    expect(parseCoils("1 0 ON off")).toEqual([true, false, true, false]);
    expect(parseCoils("1101")).toEqual([true, true, false, true]);
  });
  it("시리얼 타이밍", () => {
    const t = serialTiming({ baud: 9600, dataBits: 8, parity: "even", stopBits: 1 });
    expect(t.bitsPerChar).toBe(11);
    expect(t.t35Ms).toBeCloseTo(4.0104, 3);
    expect(serialTiming({ baud: 115200, dataBits: 8, parity: "none", stopBits: 1 }).t35Ms).toBe(1.75);
    expect(serialTiming({ baud: 9600, dataBits: 8, parity: "none", stopBits: 1 }).standard).toBe(false);
  });
});
