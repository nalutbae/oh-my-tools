/**
 * Modbus 프레임 해석 (RTU · ASCII · TCP)
 *
 * 입력 텍스트 → 프레임 분리 → 형식별 헤더/체크섬 해석 → PDU 해석 → 요청·응답 짝짓기
 */
import { crc16, lrc, hex2, hex4, toHex, toRtu, toAscii, toTcp, parseHex, stripLinePrefix, InputError } from "./codec";
import { decodePdu, type Direction, type Field, type PduInfo } from "./pdu";

export type FrameFormat = "rtu" | "ascii" | "tcp";

export interface FrameCheck {
  kind: "crc" | "lrc";
  actual: number;
  expected: number;
  ok: boolean;
}

export interface ParsedFrame {
  format: FrameFormat;
  /** 이진 프레임 바이트 (ASCII는 16진 문자를 풀어낸 값, ':'와 CRLF 제외) */
  bytes: number[];
  /** ASCII 원문 */
  text?: string;
  unitId: number;
  pdu: number[];
  /** bytes 안에서 PDU가 시작하는 위치 */
  pduOffset: number;
  check?: FrameCheck;
  tcp?: { transactionId: number; protocolId: number; length: number };
  info: PduInfo;
  /** 프레임 전체 기준 필드 */
  fields: Field[];
  issues: string[];
  /** 짝지은 요청 프레임 번호 (응답일 때) */
  pairedWith?: number;
}

export interface AnalyzeOptions {
  format?: FrameFormat | "auto";
  direction?: Direction | "auto";
}

export interface AnalyzeResult {
  frames: ParsedFrame[];
  errors: string[];
}

const u16 = (b: number[], i: number) => ((b[i] << 8) | b[i + 1]) & 0xffff;

// ── 형식 판별 ──

export function rtuCrcOk(bytes: number[]): boolean {
  if (bytes.length < 4) return false;
  const crc = crc16(bytes.slice(0, -2));
  return bytes[bytes.length - 2] === (crc & 0xff) && bytes[bytes.length - 1] === crc >> 8;
}

function looksLikeTcp(bytes: number[]): boolean {
  return bytes.length >= 8 && u16(bytes, 2) === 0 && u16(bytes, 4) === bytes.length - 6;
}

/** 길이가 기능 코드 형식에 맞는 PDU인가 (스트림 분리용) */
function plausiblePdu(pdu: number[]): boolean {
  if (!pdu.length) return false;
  const info = decodePdu(pdu);
  return info.direction !== "unknown" && !info.issues.some((s) => s.includes("길이") || s.includes("부족") || s.includes("더 있습니다"));
}

/** 이어 붙은 RTU 프레임을 CRC와 길이로 나눕니다. */
export function splitRtu(bytes: number[]): number[][] {
  const frames: number[][] = [];
  let i = 0;
  while (i < bytes.length) {
    let found = 0;
    // CRC가 맞고 PDU 형식도 맞는 가장 짧은 길이를 찾고, 없으면 CRC만 맞는 길이
    let crcOnly = 0;
    for (let len = 4; len <= Math.min(256, bytes.length - i); len++) {
      const f = bytes.slice(i, i + len);
      if (!rtuCrcOk(f)) continue;
      if (plausiblePdu(f.slice(1, -2))) { found = len; break; }
      if (!crcOnly) crcOnly = len;
    }
    const len = found || crcOnly;
    if (!len) { frames.push(bytes.slice(i)); break; }
    frames.push(bytes.slice(i, i + len));
    i += len;
  }
  return frames;
}

/** 이어 붙은 TCP 프레임을 MBAP 길이로 나눕니다. 나눌 수 없으면 null */
export function splitTcp(bytes: number[]): number[][] | null {
  const frames: number[][] = [];
  let i = 0;
  while (i < bytes.length) {
    if (bytes.length - i < 8 || u16(bytes, i + 2) !== 0) return null;
    const len = u16(bytes, i + 4) + 6;
    if (len < 8 || i + len > bytes.length) return null;
    frames.push(bytes.slice(i, i + len));
    i += len;
  }
  return frames;
}

// ── 형식별 해석 (PDU 해석 전 단계) ──

type RawFrame = Omit<ParsedFrame, "info" | "fields"> & { headFields: Field[]; tailFields: Field[] };

function rawRtu(bytes: number[]): RawFrame {
  const issues: string[] = [];
  if (bytes.length < 4) issues.push("RTU 프레임은 최소 4바이트(주소·기능·CRC 2)입니다.");
  const n = bytes.length;
  const body = bytes.slice(0, Math.max(1, n - 2));
  const expected = crc16(body);
  const actual = n >= 4 ? bytes[n - 2] | (bytes[n - 1] << 8) : 0;
  const ok = n >= 4 && actual === expected;
  if (n >= 4 && !ok) issues.push(`CRC가 맞지 않습니다. 올바른 CRC는 ${hex2(expected & 0xff)} ${hex2(expected >> 8)} 입니다.`);
  return {
    format: "rtu", bytes, unitId: bytes[0], pdu: n >= 4 ? bytes.slice(1, -2) : bytes.slice(1), pduOffset: 1, issues,
    check: n >= 4 ? { kind: "crc", actual, expected, ok } : undefined,
    headFields: [addressField(0, bytes[0])],
    tailFields: n >= 4 ? [{
      start: n - 2, length: 2, name: "CRC-16", kind: "check", bad: !ok,
      value: `0x${hex4(actual)} ${ok ? "✓ 정상" : "✗ 오류"}`,
      note: ok ? "하위 바이트가 먼저 전송됩니다 (Lo, Hi)." : `올바른 값: ${hex2(expected & 0xff)} ${hex2(expected >> 8)} (0x${hex4(expected)})`,
    }] : [],
  };
}

function rawTcp(bytes: number[]): RawFrame {
  const issues: string[] = [];
  const tid = u16(bytes, 0);
  const pid = u16(bytes, 2);
  const len = u16(bytes, 4);
  if (bytes.length < 8) issues.push("TCP 프레임은 최소 8바이트(MBAP 7 + 기능 코드)입니다.");
  if (pid !== 0) issues.push(`프로토콜 ID는 0이어야 합니다. (현재 ${pid})`);
  if (len !== bytes.length - 6) issues.push(`MBAP 길이 필드(${len})가 실제 길이(${bytes.length - 6})와 다릅니다.`);
  return {
    format: "tcp", bytes, unitId: bytes[6], pdu: bytes.slice(7), pduOffset: 7, issues,
    tcp: { transactionId: tid, protocolId: pid, length: len },
    headFields: [
      { start: 0, length: 2, name: "트랜잭션 ID", value: `${tid} (0x${hex4(tid)})`, kind: "header", note: "요청과 응답을 짝짓는 번호. 응답은 요청과 같은 값을 돌려줍니다." },
      { start: 2, length: 2, name: "프로토콜 ID", value: `${pid}${pid === 0 ? " — Modbus" : " (0이어야 함)"}`, kind: "header", bad: pid !== 0 },
      { start: 4, length: 2, name: "길이", value: `${len}바이트`, kind: "header", note: "유닛 ID부터 끝까지의 바이트 수", bad: len !== bytes.length - 6 },
      { start: 6, length: 1, name: "유닛 ID", value: `${bytes[6]} (0x${hex2(bytes[6])})`, kind: "address",
        note: bytes[6] === 0xff || bytes[6] === 0 ? "TCP 장치에서는 보통 무시됩니다 (0xFF 권장)." : "게이트웨이 뒤 시리얼 장치의 슬레이브 주소" },
    ],
    tailFields: [],
  };
}

function rawAscii(line: string): RawFrame {
  const issues: string[] = [];
  const text = line.trim();
  const m = text.match(/^:([0-9A-Fa-f]*)$/);
  if (!m) throw new InputError(`ASCII 프레임 형식이 아닙니다: "${text.slice(0, 30)}"`);
  if (m[1].length % 2) throw new InputError("ASCII 프레임의 16진 문자 수가 홀수입니다.");
  if (/[a-f]/.test(m[1])) issues.push("규격상 16진 문자는 대문자(A–F)여야 합니다.");
  const bytes = parseHex(m[1]);
  const n = bytes.length;
  if (n < 3) issues.push("ASCII 프레임은 최소 주소·기능·LRC 3바이트입니다.");
  const expected = lrc(bytes.slice(0, -1));
  const actual = bytes[n - 1];
  const ok = actual === expected;
  if (n >= 3 && !ok) issues.push(`LRC가 맞지 않습니다. 올바른 LRC는 ${hex2(expected)} 입니다.`);
  return {
    format: "ascii", bytes, text: ":" + m[1].toUpperCase() + "\r\n", unitId: bytes[0], pdu: bytes.slice(1, -1), pduOffset: 1, issues,
    check: { kind: "lrc", actual, expected, ok },
    headFields: [addressField(0, bytes[0])],
    tailFields: [{
      start: n - 1, length: 1, name: "LRC", kind: "check", bad: !ok,
      value: `0x${hex2(actual)} ${ok ? "✓ 정상" : "✗ 오류"}`,
      note: ok ? "주소부터 데이터까지 바이트 합의 2의 보수" : `올바른 값: ${hex2(expected)}`,
    }],
  };
}

function addressField(at: number, id: number): Field {
  const note = id === 0 ? "브로드캐스트 — 모든 슬레이브가 실행하며 응답하지 않습니다." : id > 247 ? "248~255는 예약된 주소입니다." : "슬레이브 주소 (1~247)";
  return { start: at, length: 1, name: "슬레이브 주소", value: `${id} (0x${hex2(id)})`, kind: "address", note, bad: id > 247 };
}

// ── 입력 → 프레임 ──

function rawFrames(text: string, format: FrameFormat | "auto"): { raws: RawFrame[]; errors: string[] } {
  const raws: RawFrame[] = [];
  const errors: string[] = [];
  const lines = text.split(/\n/).map((l) => stripLinePrefix(l.replace(/\r$/, ""))).filter((l) => l.trim());

  for (const line of lines) {
    try {
      const t = line.trim();
      if (format === "ascii" || (format === "auto" && t.startsWith(":"))) {
        // 한 줄에 ASCII 프레임이 여러 개 붙어 있을 수도 있음
        for (const part of t.split(/(?=:)/).filter((s) => s.trim())) raws.push(rawAscii(part));
        continue;
      }
      const bytes = parseHex(t);
      if (!bytes.length) continue;
      if (format === "tcp") {
        for (const f of splitTcp(bytes) ?? [bytes]) raws.push(rawTcp(f));
      } else if (format === "rtu") {
        for (const f of splitRtu(bytes)) raws.push(rawRtu(f));
      } else if (rtuCrcOk(bytes)) {
        raws.push(rawRtu(bytes));
      } else {
        const tcp = looksLikeTcp(bytes) || (bytes.length >= 8 && u16(bytes, 2) === 0) ? splitTcp(bytes) : null;
        if (tcp) for (const f of tcp) raws.push(rawTcp(f));
        else for (const f of splitRtu(bytes)) raws.push(rawRtu(f));
      }
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { raws, errors };
}

/** 입력 텍스트를 해석합니다. 줄마다 따로, 한 줄에 여러 프레임이 이어져 있으면 나눕니다. */
export function analyze(text: string, opts: AnalyzeOptions = {}): AnalyzeResult {
  const { raws, errors } = rawFrames(text, opts.format ?? "auto");
  const frames: ParsedFrame[] = [];
  let lastReq: { index: number; info: PduInfo; unitId: number; tid?: number } | null = null;

  raws.forEach((raw, index) => {
    const sameExchange = lastReq && lastReq.unitId === raw.unitId && (raw.tcp ? lastReq.tid === raw.tcp.transactionId : true);
    const ctx = sameExchange && lastReq ? { request: lastReq.info } : undefined;
    const info = decodePdu(raw.pdu, opts.direction ?? "auto", ctx);
    const pduFields = info.fields.map((f) => ({ ...f, start: f.start + raw.pduOffset }));
    const frame: ParsedFrame = {
      format: raw.format, bytes: raw.bytes, text: raw.text, unitId: raw.unitId, pdu: raw.pdu, pduOffset: raw.pduOffset,
      check: raw.check, tcp: raw.tcp, info,
      fields: [...raw.headFields, ...pduFields, ...raw.tailFields],
      issues: [...raw.issues, ...info.issues],
    };
    if (raw.unitId === 0 && info.direction === "response") frame.issues.push("브로드캐스트(주소 0) 요청에는 응답이 없어야 합니다.");

    const current = { index, info, unitId: raw.unitId, tid: raw.tcp?.transactionId };
    const matchesLast = !!ctx && lastReq?.info.fc === (info.fc & 0x7f);
    if (info.direction === "echo") {
      // 요청·응답 형식이 같은 기능: 같은 기능이 연달아 오면 두 번째를 응답으로 봅니다
      if (matchesLast && lastReq?.info.direction === "echo") { frame.pairedWith = lastReq.index; lastReq = null; }
      else lastReq = current;
    } else if (info.direction === "request") {
      lastReq = current;
    } else if (info.direction === "response") {
      if (matchesLast && lastReq) frame.pairedWith = lastReq.index;
      lastReq = null;
    }
    frames.push(frame);
  });

  return { frames, errors };
}

// ── 변환 ──

export interface Conversions {
  rtu: string;
  ascii: string;
  tcp: string;
}

/** 같은 내용(유닛 ID + PDU)을 세 형식으로 만듭니다. CRC·LRC·MBAP 길이는 새로 계산됩니다. */
export function convertFrame(unitId: number, pdu: number[], transactionId = 1): Conversions {
  return {
    rtu: toHex(toRtu(unitId, pdu)),
    ascii: toAscii(unitId, pdu).replace("\r\n", ""),
    tcp: toHex(toTcp(unitId, pdu, transactionId)),
  };
}
