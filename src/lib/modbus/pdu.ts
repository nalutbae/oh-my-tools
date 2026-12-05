/**
 * Modbus PDU(기능 코드 + 데이터) 해석
 *
 * 참고: MODBUS Application Protocol Specification V1.1b3
 */
import { hex2, hex4 } from "./codec";

export type Direction = "request" | "response";
export type FieldKind = "header" | "address" | "function" | "meta" | "data" | "check" | "error" | "unknown";

/** 프레임의 한 구간 */
export interface Field {
  start: number;
  length: number;
  name: string;
  value: string;
  note?: string;
  kind: FieldKind;
  bad?: boolean;
}

export type TableKind = "coil" | "discrete" | "input" | "holding";

export interface FunctionInfo {
  name: string;
  ko: string;
  table?: TableKind;
  /** 요청과 응답 형식이 같은(에코) 기능 */
  echo?: boolean;
  serialOnly?: boolean;
}

export const FUNCTIONS: Record<number, FunctionInfo> = {
  0x01: { name: "Read Coils", ko: "코일 읽기", table: "coil" },
  0x02: { name: "Read Discrete Inputs", ko: "입력 접점 읽기", table: "discrete" },
  0x03: { name: "Read Holding Registers", ko: "보유 레지스터 읽기", table: "holding" },
  0x04: { name: "Read Input Registers", ko: "입력 레지스터 읽기", table: "input" },
  0x05: { name: "Write Single Coil", ko: "코일 1개 쓰기", table: "coil", echo: true },
  0x06: { name: "Write Single Register", ko: "레지스터 1개 쓰기", table: "holding", echo: true },
  0x07: { name: "Read Exception Status", ko: "예외 상태 읽기", serialOnly: true },
  0x08: { name: "Diagnostics", ko: "진단", serialOnly: true, echo: true },
  0x0b: { name: "Get Comm Event Counter", ko: "통신 이벤트 카운터", serialOnly: true },
  0x0c: { name: "Get Comm Event Log", ko: "통신 이벤트 로그", serialOnly: true },
  0x0f: { name: "Write Multiple Coils", ko: "코일 여러 개 쓰기", table: "coil" },
  0x10: { name: "Write Multiple Registers", ko: "레지스터 여러 개 쓰기", table: "holding" },
  0x11: { name: "Report Server ID", ko: "서버(슬레이브) ID 보고", serialOnly: true },
  0x14: { name: "Read File Record", ko: "파일 레코드 읽기" },
  0x15: { name: "Write File Record", ko: "파일 레코드 쓰기", echo: true },
  0x16: { name: "Mask Write Register", ko: "레지스터 마스크 쓰기", table: "holding", echo: true },
  0x17: { name: "Read/Write Multiple Registers", ko: "레지스터 읽기/쓰기", table: "holding" },
  0x18: { name: "Read FIFO Queue", ko: "FIFO 큐 읽기", table: "holding" },
  0x2b: { name: "Encapsulated Interface Transport", ko: "캡슐화 인터페이스 (MEI)" },
};

export const EXCEPTIONS: Record<number, { name: string; ko: string; desc: string }> = {
  0x01: { name: "Illegal Function", ko: "지원하지 않는 기능", desc: "슬레이브가 이 기능 코드를 지원하지 않습니다." },
  0x02: { name: "Illegal Data Address", ko: "잘못된 데이터 주소", desc: "요청한 주소(또는 주소+개수) 범위가 슬레이브에 없습니다." },
  0x03: { name: "Illegal Data Value", ko: "잘못된 데이터 값", desc: "요청의 값이나 개수가 허용 범위를 벗어났습니다." },
  0x04: { name: "Server Device Failure", ko: "슬레이브 장치 오류", desc: "요청을 처리하는 중 복구할 수 없는 오류가 났습니다." },
  0x05: { name: "Acknowledge", ko: "접수됨 (처리 중)", desc: "요청을 받았지만 처리에 오래 걸립니다. 나중에 다시 확인하세요." },
  0x06: { name: "Server Device Busy", ko: "슬레이브 사용 중", desc: "다른 긴 작업을 처리 중입니다. 나중에 다시 보내세요." },
  0x08: { name: "Memory Parity Error", ko: "메모리 패리티 오류", desc: "파일 레코드 읽기 중 메모리 오류가 감지되었습니다." },
  0x0a: { name: "Gateway Path Unavailable", ko: "게이트웨이 경로 없음", desc: "게이트웨이가 대상 경로를 할당하지 못했습니다." },
  0x0b: { name: "Gateway Target Device Failed to Respond", ko: "게이트웨이 대상 무응답", desc: "게이트웨이 뒤의 장치가 응답하지 않았습니다." },
};

export const DIAG_SUBFUNCTIONS: Record<number, string> = {
  0x00: "Return Query Data (에코 시험)",
  0x01: "Restart Communications Option (통신 재시작)",
  0x02: "Return Diagnostic Register (진단 레지스터)",
  0x03: "Change ASCII Input Delimiter (ASCII 구분자 변경)",
  0x04: "Force Listen Only Mode (수신 전용 모드)",
  0x0a: "Clear Counters and Diagnostic Register (카운터 초기화)",
  0x0b: "Return Bus Message Count (버스 메시지 수)",
  0x0c: "Return Bus Communication Error Count (CRC 오류 수)",
  0x0d: "Return Bus Exception Error Count (예외 응답 수)",
  0x0e: "Return Server Message Count (자기 앞 메시지 수)",
  0x0f: "Return Server No Response Count (무응답 수)",
  0x10: "Return Server NAK Count (NAK 수)",
  0x11: "Return Server Busy Count (Busy 수)",
  0x12: "Return Bus Character Overrun Count (문자 오버런 수)",
  0x14: "Clear Overrun Counter and Flag (오버런 초기화)",
};

export const DEVICE_ID_OBJECTS: Record<number, string> = {
  0x00: "VendorName (제조사)",
  0x01: "ProductCode (제품 코드)",
  0x02: "MajorMinorRevision (버전)",
  0x03: "VendorUrl",
  0x04: "ProductName (제품명)",
  0x05: "ModelName (모델명)",
  0x06: "UserApplicationName",
};

const READ_DEVICE_ID_CODES: Record<number, string> = {
  0x01: "기본 정보 (Basic, 스트림)",
  0x02: "일반 정보 (Regular, 스트림)",
  0x03: "확장 정보 (Extended, 스트림)",
  0x04: "개별 객체 1개",
};

const TABLE_PREFIX: Record<TableKind, string> = { coil: "0", discrete: "1", input: "3", holding: "4" };
export const TABLE_NAME: Record<TableKind, string> = {
  coil: "코일 (0x)",
  discrete: "입력 접점 (1x)",
  input: "입력 레지스터 (3x)",
  holding: "보유 레지스터 (4x)",
};

/** 0부터 시작하는 프로토콜 주소를 관례적 표기로: holding 0 → 40001, 9999 → 410000 */
export function refNotation(table: TableKind, address: number): string {
  const n = address + 1;
  return TABLE_PREFIX[table] + String(n).padStart(n > 9999 ? 5 : 4, "0");
}

export function functionLabel(fc: number): string {
  const base = fc & 0x7f;
  const info = FUNCTIONS[base];
  const name = info ? `${info.ko} (${info.name})` : "알 수 없는 기능";
  return fc & 0x80 ? `예외 응답 — ${name}` : name;
}

/** PDU 해석 결과 */
export interface PduInfo {
  fc: number;
  direction: Direction | "echo" | "unknown";
  /** 길이만으로 요청/응답을 구분할 수 없었음 */
  ambiguous?: boolean;
  exception?: number;
  /** PDU 기준 오프셋 */
  fields: Field[];
  summary: string;
  issues: string[];
  table?: TableKind;
  startAddress?: number;
  quantity?: number;
  /** 16비트 레지스터 값과, 첫 값의 PDU 내 위치 */
  registers?: number[];
  registerOffset?: number;
  coils?: boolean[];
}

const u16 = (p: number[], i: number) => ((p[i] << 8) | p[i + 1]) & 0xffff;

/** 길이로 요청/응답 형식을 판별합니다. */
function lengthFits(p: number[]): { request: boolean; response: boolean } {
  const L = p.length;
  const fc = p[0];
  if (fc & 0x80) return { request: false, response: L === 2 };
  switch (fc) {
    case 0x01: case 0x02:
      return { request: L === 5, response: L >= 3 && L === 2 + p[1] };
    case 0x03: case 0x04:
      return { request: L === 5, response: L >= 4 && L === 2 + p[1] && p[1] % 2 === 0 };
    case 0x05: case 0x06:
      return { request: L === 5, response: L === 5 };
    case 0x16:
      return { request: L === 7, response: L === 7 };
    case 0x08:
      return { request: L >= 5, response: L >= 5 };
    case 0x15:
      return { request: L >= 2 && L === 2 + p[1], response: L >= 2 && L === 2 + p[1] };
    case 0x07: case 0x0b: case 0x0c: case 0x11:
      return { request: L === 1, response: L > 1 };
    case 0x0f: case 0x10:
      return { request: L >= 7 && L === 6 + p[5], response: L === 5 };
    case 0x14:
      return {
        request: L >= 9 && L === 2 + p[1] && p[1] % 7 === 0 && p[2] === 6,
        response: L >= 5 && L === 2 + p[1] && p[3] === 6,
      };
    case 0x17:
      return { request: L >= 12 && L === 10 + p[9], response: L >= 4 && L === 2 + p[1] };
    case 0x18:
      return { request: L === 3, response: L >= 5 && L === 3 + u16(p, 1) };
    case 0x2b:
      return { request: L === 4 && p[1] === 0x0e, response: L > 4 && p[1] === 0x0e };
    default:
      return { request: false, response: false };
  }
}

/** 해석 중 필드를 쌓는 도우미 */
class Builder {
  fields: Field[] = [];
  issues: string[] = [];
  constructor(readonly p: number[]) {}
  /** 필요한 바이트가 있으면 필드를 추가하고 true */
  add(start: number, length: number, name: string, value: (p: number[]) => string, kind: FieldKind, note?: string, bad?: boolean): boolean {
    if (start + length > this.p.length) {
      this.issues.push(`"${name}" 항목을 읽기에 데이터가 부족합니다.`);
      return false;
    }
    this.fields.push({ start, length, name, value: value(this.p), kind, note, bad });
    return true;
  }
  /** 해석하지 않은 나머지 바이트 */
  rest(from: number, name = "남는 바이트") {
    if (from < this.p.length) {
      this.fields.push({ start: from, length: this.p.length - from, name, value: `${this.p.length - from}바이트`, kind: "unknown", bad: true });
      this.issues.push(`예상보다 ${this.p.length - from}바이트가 더 있습니다.`);
    }
  }
}

const num = (n: number) => `${n} (0x${hex4(n)})`;

export function decodePdu(p: number[], dir: Direction | "auto" = "auto", ctx?: { request?: PduInfo }): PduInfo {
  const b = new Builder(p);
  const fc = p[0];
  if (p.length === 0) return { fc: -1, direction: "unknown", fields: [], summary: "PDU가 비어 있습니다", issues: ["기능 코드가 없습니다."] };

  // 방향 결정
  const fits = lengthFits(p);
  const info = FUNCTIONS[fc & 0x7f];
  let direction: PduInfo["direction"];
  let ambiguous = false;
  if (fc & 0x80) direction = "response";
  else if (!info) direction = "unknown";
  else if (dir !== "auto") direction = dir;
  else if (info.echo && fits.request) direction = "echo";
  else if (fits.request && fits.response) {
    ambiguous = true;
    direction = ctx?.request?.fc === fc ? "response" : "request";
  } else if (fits.request) direction = "request";
  else if (fits.response) direction = "response";
  else {
    direction = p.length === 5 || p.length === 1 ? "request" : "response";
    b.issues.push("데이터 길이가 이 기능 코드의 요청·응답 형식과 맞지 않습니다.");
  }

  b.add(0, 1, "기능 코드", () => `0x${hex2(fc)} — ${functionLabel(fc)}`, fc & 0x80 ? "error" : "function",
    fc & 0x80 ? `원래 기능 코드 0x${hex2(fc & 0x7f)}에 0x80을 더한 값 (예외 응답 표시)` : info?.serialOnly ? "시리얼(RTU/ASCII) 전용 기능" : undefined);

  const out: PduInfo = { fc, direction, ambiguous, fields: b.fields, summary: "", issues: b.issues, table: info?.table };
  const isReq = direction === "request" || direction === "echo";
  const req = ctx?.request?.fc === fc ? ctx.request : undefined;

  // ── 예외 응답 ──
  if (fc & 0x80) {
    const code = p[1];
    const ex = EXCEPTIONS[code];
    b.add(1, 1, "예외 코드", () => `0x${hex2(code)} — ${ex ? `${ex.ko} (${ex.name})` : "알 수 없는 예외"}`, "error", ex?.desc);
    b.rest(2);
    out.exception = code;
    out.summary = `예외 응답: ${info?.ko ?? `기능 0x${hex2(fc & 0x7f)}`} 실패 — ${ex?.ko ?? `코드 0x${hex2(code)}`}`;
    return out;
  }

  if (!info) {
    if (p.length > 1) b.fields.push({ start: 1, length: p.length - 1, name: "데이터", value: `${p.length - 1}바이트`, kind: "data" });
    out.summary = `알 수 없는 기능 코드 0x${hex2(fc)}`;
    b.issues.push("표준 Modbus 기능 코드가 아닙니다. (사용자 정의 기능 65~72, 100~110 범위일 수 있습니다)");
    return out;
  }

  const table = info.table;
  const ref = (a: number) => (table ? ` → ${refNotation(table, a)}` : "");
  const addrField = (at: number, name = "시작 주소") =>
    b.add(at, 2, name, (q) => `${num(u16(q, at))}${ref(u16(q, at))}`, "meta", "프로토콜 주소는 0부터 시작합니다. 화살표 오른쪽은 관례적 표기(1부터)입니다.");
  const registersAt = (at: number, count: number, name = "레지스터 값") => {
    const regs: number[] = [];
    for (let i = 0; i < count && at + i * 2 + 1 < p.length; i++) regs.push(u16(p, at + i * 2));
    if (count > 0) b.add(at, count * 2, name, () => `${regs.length}개: ${regs.slice(0, 8).map((r) => hex4(r)).join(" ")}${regs.length > 8 ? " …" : ""}`, "data");
    out.registers = regs;
    out.registerOffset = at;
  };
  const coilsAt = (at: number, byteCount: number, quantity?: number) => {
    const bits: boolean[] = [];
    for (let i = 0; i < byteCount * 8; i++) bits.push(((p[at + (i >> 3)] >> (i & 7)) & 1) === 1);
    const shown = quantity !== undefined ? bits.slice(0, quantity) : bits;
    b.add(at, byteCount, "상태 비트", () => shown.map((x) => (x ? 1 : 0)).join("").replace(/(.{8})/g, "$1 ").trim(), "data",
      "각 바이트의 최하위 비트(LSB)가 앞 번호입니다. 표시는 번호 순서(왼쪽부터 첫 번째)입니다.");
    out.coils = shown;
  };

  const label = info.ko;
  const name = `${label}${direction === "echo" ? "" : isReq ? " 요청" : " 응답"}`;

  switch (fc) {
    case 0x01: case 0x02: case 0x03: case 0x04: {
      const regs = fc >= 0x03;
      if (isReq) {
        addrField(1);
        b.add(3, 2, regs ? "레지스터 개수" : "비트 개수", (q) => num(u16(q, 3)), "meta");
        const qty = u16(p, 3);
        const max = regs ? 125 : 2000;
        if (qty < 1 || qty > max) b.issues.push(`개수는 1~${max} 범위여야 합니다. (현재 ${qty})`);
        out.startAddress = u16(p, 1);
        out.quantity = qty;
        out.summary = `${name}: ${table ? refNotation(table, out.startAddress) : out.startAddress}부터 ${qty}개`;
        b.rest(5);
      } else {
        const bc = p[1];
        b.add(1, 1, "바이트 수", () => `${bc}`, "meta", "뒤따르는 데이터 바이트 수");
        if (req?.quantity !== undefined) {
          const expected = regs ? req.quantity * 2 : Math.ceil(req.quantity / 8);
          if (expected !== bc) b.issues.push(`요청한 개수(${req.quantity})라면 바이트 수는 ${expected}여야 합니다.`);
          out.startAddress = req.startAddress;
        }
        if (regs) {
          if (bc % 2) b.issues.push("레지스터 응답의 바이트 수는 짝수여야 합니다.");
          registersAt(2, Math.floor(bc / 2));
          out.quantity = out.registers?.length;
        } else {
          coilsAt(2, Math.min(bc, p.length - 2), req?.quantity);
          out.quantity = out.coils?.length;
        }
        out.summary = `${name}: ${regs ? `레지스터 ${bc / 2}개` : `${bc}바이트 (최대 ${bc * 8}비트)`}${req?.startAddress !== undefined && table ? ` · ${refNotation(table, req.startAddress)}부터` : ""}`;
        b.rest(2 + bc);
      }
      break;
    }
    case 0x05: {
      addrField(1, "코일 주소");
      const v = u16(p, 3);
      const state = v === 0xff00 ? "ON" : v === 0x0000 ? "OFF" : "잘못된 값";
      b.add(3, 2, "출력 값", () => `0x${hex4(v)} — ${state}`, "data", "ON은 FF 00, OFF는 00 00만 허용됩니다.", state === "잘못된 값");
      if (state === "잘못된 값") b.issues.push("코일 값은 FF00(ON) 또는 0000(OFF)이어야 합니다.");
      out.startAddress = u16(p, 1);
      out.quantity = 1;
      out.coils = [v === 0xff00];
      out.summary = `${label}: ${refNotation("coil", out.startAddress)} ← ${state}${direction === "echo" ? " (요청·응답 동일)" : ""}`;
      b.rest(5);
      break;
    }
    case 0x06: {
      addrField(1, "레지스터 주소");
      b.add(3, 2, "쓸 값", (q) => `${num(u16(q, 3))} · 부호 있는 값 ${(u16(q, 3) << 16) >> 16}`, "data");
      out.startAddress = u16(p, 1);
      out.quantity = 1;
      out.registers = [u16(p, 3)];
      out.registerOffset = 3;
      out.summary = `${label}: ${refNotation("holding", out.startAddress)} ← ${u16(p, 3)}${direction === "echo" ? " (요청·응답 동일)" : ""}`;
      b.rest(5);
      break;
    }
    case 0x0f: case 0x10: {
      const regs = fc === 0x10;
      addrField(1);
      b.add(3, 2, regs ? "레지스터 개수" : "코일 개수", (q) => num(u16(q, 3)), "meta");
      const qty = u16(p, 3);
      out.startAddress = u16(p, 1);
      out.quantity = qty;
      if (isReq) {
        const bc = p[5];
        b.add(5, 1, "바이트 수", () => `${bc}`, "meta");
        const expected = regs ? qty * 2 : Math.ceil(qty / 8);
        if (bc !== expected) b.issues.push(`개수 ${qty}라면 바이트 수는 ${expected}여야 합니다.`);
        const max = regs ? 123 : 1968;
        if (qty < 1 || qty > max) b.issues.push(`개수는 1~${max} 범위여야 합니다.`);
        if (regs) registersAt(6, Math.floor(bc / 2), "쓸 값");
        else coilsAt(6, Math.min(bc, p.length - 6), qty);
        out.summary = `${name}: ${refNotation(table!, out.startAddress)}부터 ${qty}개 쓰기`;
        b.rest(6 + bc);
      } else {
        out.summary = `${name}: ${refNotation(table!, out.startAddress)}부터 ${qty}개 쓰기 완료`;
        b.rest(5);
      }
      break;
    }
    case 0x07: {
      if (isReq) out.summary = `${name}`;
      else {
        b.add(1, 1, "예외 상태 (출력 데이터)", (q) => `0x${hex2(q[1])} · ${q[1].toString(2).padStart(8, "0")}`, "data", "장치마다 의미가 정해진 8개 상태 비트");
        out.summary = `${name}: 0x${hex2(p[1])}`;
      }
      b.rest(isReq ? 1 : 2);
      break;
    }
    case 0x08: {
      const sub = u16(p, 1);
      b.add(1, 2, "하위 기능", () => `0x${hex4(sub)} — ${DIAG_SUBFUNCTIONS[sub] ?? "알 수 없음 / 예약"}`, "meta");
      if (p.length > 3) b.add(3, p.length - 3, "데이터", (q) => q.slice(3).map(hex2).join(" "), "data");
      out.summary = `진단: ${DIAG_SUBFUNCTIONS[sub] ?? `하위 기능 0x${hex4(sub)}`}`;
      break;
    }
    case 0x0b: {
      if (!isReq) {
        b.add(1, 2, "상태", (q) => (u16(q, 1) === 0xffff ? "0xFFFF — 이전 명령 처리 중" : `0x${hex4(u16(q, 1))} — 대기`), "meta");
        b.add(3, 2, "이벤트 수", (q) => num(u16(q, 3)), "data");
        b.rest(5);
      } else b.rest(1);
      out.summary = name;
      break;
    }
    case 0x0c: {
      if (!isReq) {
        const bc = p[1];
        b.add(1, 1, "바이트 수", () => `${bc}`, "meta");
        b.add(2, 2, "상태", (q) => `0x${hex4(u16(q, 2))}`, "meta");
        b.add(4, 2, "이벤트 수", (q) => num(u16(q, 4)), "data");
        b.add(6, 2, "메시지 수", (q) => num(u16(q, 6)), "data");
        if (bc > 6) b.add(8, bc - 6, "이벤트", (q) => q.slice(8, 2 + bc).map(hex2).join(" "), "data", "최근 이벤트부터 (최대 64개)");
        b.rest(2 + bc);
      } else b.rest(1);
      out.summary = name;
      break;
    }
    case 0x11: {
      if (!isReq) {
        const bc = p[1];
        b.add(1, 1, "바이트 수", () => `${bc}`, "meta");
        if (bc >= 1) b.add(2, 1, "서버 ID", (q) => `0x${hex2(q[2])}`, "data", "장치별로 정의됨");
        if (bc >= 2) b.add(3, 1, "실행 상태", (q) => (q[3] === 0xff ? "0xFF — ON (실행 중)" : q[3] === 0 ? "0x00 — OFF" : `0x${hex2(q[3])}`), "data");
        if (bc > 2) {
          const extra = p.slice(4, 2 + bc);
          const ascii = String.fromCharCode(...extra.map((c) => (c >= 32 && c < 127 ? c : 46)));
          b.add(4, bc - 2, "추가 데이터", () => `${extra.map(hex2).join(" ")}  "${ascii}"`, "data");
        }
        b.rest(2 + bc);
      } else b.rest(1);
      out.summary = name;
      break;
    }
    case 0x14: case 0x15: {
      const bc = p[1];
      b.add(1, 1, isReq && fc === 0x14 ? "바이트 수" : "데이터 길이", () => `${bc}`, "meta");
      let i = 2;
      let n = 1;
      while (i < 2 + bc && i < p.length) {
        if (fc === 0x14 && !isReq) {
          const len = p[i];
          b.add(i, 1, `#${n} 응답 길이`, () => `${len}`, "meta");
          b.add(i + 1, 1, `#${n} 참조 형식`, (q) => `0x${hex2(q[i + 1])}${q[i + 1] === 6 ? "" : " (6이어야 함)"}`, "meta", undefined, p[i + 1] !== 6);
          if (len > 1) b.add(i + 2, len - 1, `#${n} 레코드 데이터`, (q) => q.slice(i + 2, i + 1 + len).map(hex2).join(" "), "data");
          i += 1 + len;
        } else {
          const at = i;
          b.add(at, 1, `#${n} 참조 형식`, (q) => `0x${hex2(q[at])}${q[at] === 6 ? "" : " (6이어야 함)"}`, "meta", undefined, p[at] !== 6);
          b.add(at + 1, 2, `#${n} 파일 번호`, (q) => num(u16(q, at + 1)), "meta");
          b.add(at + 3, 2, `#${n} 레코드 번호`, (q) => num(u16(q, at + 3)), "meta");
          b.add(at + 5, 2, `#${n} 레코드 길이 (워드)`, (q) => num(u16(q, at + 5)), "meta");
          const words = u16(p, at + 5);
          if (fc === 0x15) {
            if (words) b.add(at + 7, words * 2, `#${n} 레코드 데이터`, (q) => q.slice(at + 7, at + 7 + words * 2).map(hex2).join(" "), "data");
            i += 7 + words * 2;
          } else i += 7;
        }
        n++;
      }
      out.summary = `${name}: 하위 요청 ${n - 1}개`;
      b.rest(Math.max(i, 2 + bc));
      break;
    }
    case 0x16: {
      addrField(1, "레지스터 주소");
      b.add(3, 2, "AND 마스크", (q) => `0x${hex4(u16(q, 3))} · ${u16(q, 3).toString(2).padStart(16, "0")}`, "data");
      b.add(5, 2, "OR 마스크", (q) => `0x${hex4(u16(q, 5))} · ${u16(q, 5).toString(2).padStart(16, "0")}`, "data",
        "결과 = (현재값 AND And_Mask) OR (Or_Mask AND (NOT And_Mask))");
      out.startAddress = u16(p, 1);
      out.quantity = 1;
      out.summary = `${label}: ${refNotation("holding", out.startAddress)}`;
      b.rest(7);
      break;
    }
    case 0x17: {
      if (isReq) {
        addrField(1, "읽기 시작 주소");
        b.add(3, 2, "읽기 개수", (q) => num(u16(q, 3)), "meta");
        addrField(5, "쓰기 시작 주소");
        b.add(7, 2, "쓰기 개수", (q) => num(u16(q, 7)), "meta");
        b.add(9, 1, "쓰기 바이트 수", (q) => `${q[9]}`, "meta");
        if (p[9] !== u16(p, 7) * 2) b.issues.push(`쓰기 개수 ${u16(p, 7)}라면 바이트 수는 ${u16(p, 7) * 2}여야 합니다.`);
        registersAt(10, Math.floor(p[9] / 2), "쓸 값");
        out.startAddress = u16(p, 1);
        out.quantity = u16(p, 3);
        out.summary = `${name}: ${refNotation("holding", u16(p, 1))}부터 ${u16(p, 3)}개 읽기, ${refNotation("holding", u16(p, 5))}부터 ${u16(p, 7)}개 쓰기`;
        b.rest(10 + p[9]);
      } else {
        b.add(1, 1, "바이트 수", (q) => `${q[1]}`, "meta");
        registersAt(2, Math.floor(p[1] / 2), "읽은 값");
        out.startAddress = req?.startAddress;
        out.quantity = out.registers?.length;
        out.summary = `${name}: 레지스터 ${Math.floor(p[1] / 2)}개`;
        b.rest(2 + p[1]);
      }
      break;
    }
    case 0x18: {
      if (isReq) {
        addrField(1, "FIFO 포인터 주소");
        out.summary = `${name}: ${refNotation("holding", u16(p, 1))}`;
        b.rest(3);
      } else {
        b.add(1, 2, "바이트 수", (q) => `${u16(q, 1)}`, "meta");
        b.add(3, 2, "FIFO 개수", (q) => `${u16(q, 3)}${u16(q, 3) > 31 ? " (최대 31)" : ""}`, "meta");
        registersAt(5, u16(p, 3), "FIFO 값");
        out.summary = `${name}: ${u16(p, 3)}개`;
        b.rest(3 + u16(p, 1));
      }
      break;
    }
    case 0x2b: {
      const mei = p[1];
      b.add(1, 1, "MEI 형식", () => `0x${hex2(mei)} — ${mei === 0x0e ? "Read Device Identification (장치 식별)" : mei === 0x0d ? "CANopen General Reference" : "알 수 없음"}`, "meta");
      if (mei !== 0x0e) {
        if (p.length > 2) b.add(2, p.length - 2, "MEI 데이터", (q) => q.slice(2).map(hex2).join(" "), "data");
        out.summary = "캡슐화 인터페이스 (MEI)";
        break;
      }
      b.add(2, 1, "읽기 코드", (q) => `0x${hex2(q[2])} — ${READ_DEVICE_ID_CODES[q[2]] ?? "알 수 없음"}`, "meta");
      if (isReq) {
        b.add(3, 1, "시작 객체 ID", (q) => `0x${hex2(q[3])} — ${DEVICE_ID_OBJECTS[q[3]] ?? "확장/제조사 정의"}`, "meta");
        out.summary = "장치 식별 정보 요청";
        b.rest(4);
        break;
      }
      b.add(3, 1, "적합성 수준", (q) => `0x${hex2(q[3])}`, "meta", "01/02/03 기본·일반·확장 (0x80 이상이면 개별 접근도 지원)");
      b.add(4, 1, "추가 데이터 있음", (q) => (q[4] === 0xff ? "0xFF — 다음 요청 필요" : "0x00 — 마지막"), "meta");
      b.add(5, 1, "다음 객체 ID", (q) => `0x${hex2(q[5])}`, "meta");
      b.add(6, 1, "객체 수", (q) => `${q[6]}`, "meta");
      let i = 7;
      const objs: string[] = [];
      for (let k = 0; k < p[6] && i + 1 < p.length; k++) {
        const id = p[i];
        const len = p[i + 1];
        const text = new TextDecoder().decode(Uint8Array.from(p.slice(i + 2, i + 2 + len)));
        const at = i;
        b.add(at, 2, `객체 0x${hex2(id)} ID·길이`, () => `${DEVICE_ID_OBJECTS[id] ?? "확장 객체"} · ${len}바이트`, "meta");
        if (len) b.add(at + 2, len, `객체 0x${hex2(id)} 값`, () => `"${text}"`, "data");
        objs.push(`${DEVICE_ID_OBJECTS[id]?.split(" ")[0] ?? `0x${hex2(id)}`}=${text}`);
        i += 2 + len;
      }
      out.summary = `장치 식별 응답: ${objs.join(", ")}`;
      b.rest(i);
      break;
    }
  }
  if (ambiguous) b.issues.push("길이만으로는 요청과 응답을 구분할 수 없어 " + (direction === "response" ? "앞 요청에 이어지는 응답" : "요청") + "으로 보았습니다. 방향을 직접 지정할 수 있습니다.");
  return out;
}
