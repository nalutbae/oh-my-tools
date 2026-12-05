/**
 * Modbus 레지스터(16비트 워드) ↔ 값 변환
 *
 * 32/64비트 값은 장치마다 워드·바이트 순서가 다릅니다.
 *   ABCD: 빅엔디언 (Modbus 표준 바이트 순서, 상위 워드 먼저)
 *   CDAB: 워드 스왑 (하위 워드 먼저) — 많은 PLC·계측기
 *   BADC: 바이트 스왑
 *   DCBA: 리틀엔디언
 */

export type ValueType =
  | "uint16" | "int16" | "hex16" | "bin16"
  | "uint32" | "int32" | "float32"
  | "uint64" | "int64" | "float64"
  | "ascii";

export type ByteOrder = "ABCD" | "CDAB" | "BADC" | "DCBA";

export const VALUE_TYPES: { id: ValueType; label: string; words: number }[] = [
  { id: "uint16", label: "UINT16", words: 1 },
  { id: "int16", label: "INT16", words: 1 },
  { id: "hex16", label: "HEX", words: 1 },
  { id: "bin16", label: "BIN", words: 1 },
  { id: "uint32", label: "UINT32", words: 2 },
  { id: "int32", label: "INT32", words: 2 },
  { id: "float32", label: "FLOAT32", words: 2 },
  { id: "uint64", label: "UINT64", words: 4 },
  { id: "int64", label: "INT64", words: 4 },
  { id: "float64", label: "FLOAT64", words: 4 },
  { id: "ascii", label: "문자열 (ASCII)", words: 1 },
];

export const BYTE_ORDERS: { id: ByteOrder; label: string }[] = [
  { id: "ABCD", label: "ABCD (빅엔디언)" },
  { id: "CDAB", label: "CDAB (워드 스왑)" },
  { id: "BADC", label: "BADC (바이트 스왑)" },
  { id: "DCBA", label: "DCBA (리틀엔디언)" },
];

export function wordsOf(type: ValueType): number {
  return VALUE_TYPES.find((t) => t.id === type)!.words;
}

const wordSwap = (o: ByteOrder) => o === "CDAB" || o === "DCBA";
const byteSwap = (o: ByteOrder) => o === "BADC" || o === "DCBA";

/** 레지스터들을 빅엔디언 바이트열로 (순서 보정 포함) */
export function registersToBytes(regs: number[], order: ByteOrder): Uint8Array {
  const words = wordSwap(order) ? [...regs].reverse() : regs;
  const out = new Uint8Array(words.length * 2);
  words.forEach((w, i) => {
    const hi = (w >> 8) & 0xff;
    const lo = w & 0xff;
    out[i * 2] = byteSwap(order) ? lo : hi;
    out[i * 2 + 1] = byteSwap(order) ? hi : lo;
  });
  return out;
}

/** 빅엔디언 바이트열을 레지스터로 (registersToBytes의 역변환) */
export function bytesToRegisters(bytes: Uint8Array, order: ByteOrder): number[] {
  const regs: number[] = [];
  for (let i = 0; i < bytes.length; i += 2) {
    const a = bytes[i];
    const b = bytes[i + 1] ?? 0;
    regs.push(byteSwap(order) ? (b << 8) | a : (a << 8) | b);
  }
  return wordSwap(order) ? regs.reverse() : regs;
}

/** 유효숫자: float32 7자리, float64 15자리 */
function formatFloat(x: number, digits: number): string {
  if (Number.isNaN(x)) return "NaN";
  if (!Number.isFinite(x)) return x > 0 ? "+∞" : "−∞";
  if (x !== 0 && (Math.abs(x) >= 1e15 || Math.abs(x) < 1e-6)) return Number(x.toPrecision(digits)).toExponential();
  return String(Number(x.toPrecision(digits)));
}

/** 레지스터 묶음 하나를 값으로 */
export function decodeValue(regs: number[], type: ValueType, order: ByteOrder = "ABCD"): string {
  const w = regs[0] ?? 0;
  switch (type) {
    case "uint16": return String(w);
    case "int16": return String((w << 16) >> 16);
    case "hex16": return "0x" + w.toString(16).toUpperCase().padStart(4, "0");
    case "bin16": return w.toString(2).padStart(16, "0").replace(/(.{4})(?!$)/g, "$1 ");
    case "ascii": {
      const bytes = registersToBytes(regs, byteSwap(order) ? "BADC" : "ABCD");
      return Array.from(bytes, (c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : c === 0 ? "␀" : "·")).join("");
    }
  }
  const view = new DataView(registersToBytes(regs, order).buffer);
  switch (type) {
    case "uint32": return String(view.getUint32(0));
    case "int32": return String(view.getInt32(0));
    case "float32": return formatFloat(view.getFloat32(0), 7);
    case "uint64": return view.getBigUint64(0).toString();
    case "int64": return view.getBigInt64(0).toString();
    case "float64": return formatFloat(view.getFloat64(0), 15);
  }
}

export interface DecodedValue {
  /** 첫 레지스터의 순번 (0부터) */
  index: number;
  regs: number[];
  value: string;
}

/** 레지스터 배열을 지정한 형식으로 차례로 해석합니다. 남는 레지스터는 버립니다. */
export function decodeValues(regs: number[], type: ValueType, order: ByteOrder = "ABCD"): DecodedValue[] {
  if (type === "ascii") return regs.length ? [{ index: 0, regs, value: decodeValue(regs, type, order) }] : [];
  const n = wordsOf(type);
  const out: DecodedValue[] = [];
  for (let i = 0; i + n <= regs.length; i += n) {
    const slice = regs.slice(i, i + n);
    out.push({ index: i, regs: slice, value: decodeValue(slice, type, order) });
  }
  return out;
}

export class ValueError extends Error {}

function parseInteger(s: string, min: bigint, max: bigint): bigint {
  const t = s.trim().replace(/_/g, "");
  let v: bigint;
  try {
    v = /^-?0x[0-9a-f]+$/i.test(t)
      ? (t.startsWith("-") ? -BigInt(t.slice(1)) : BigInt(t))
      : /^-?0b[01]+$/i.test(t)
        ? (t.startsWith("-") ? -BigInt(t.slice(1)) : BigInt(t))
        : BigInt(t);
  } catch {
    throw new ValueError(`정수가 아닙니다: "${s}"`);
  }
  if (v < min || v > max) throw new ValueError(`범위를 벗어났습니다: ${s} (${min} ~ ${max})`);
  return v;
}

const RANGES: Record<string, [bigint, bigint, number]> = {
  uint16: [BigInt(0), BigInt(0xffff), 2],
  int16: [BigInt(-0x8000), BigInt(0x7fff), 2],
  hex16: [BigInt(0), BigInt(0xffff), 2],
  bin16: [BigInt(0), BigInt(0xffff), 2],
  uint32: [BigInt(0), BigInt(0xffffffff), 4],
  int32: [BigInt(-0x80000000), BigInt(0x7fffffff), 4],
  uint64: [BigInt(0), (BigInt(1) << BigInt(64)) - BigInt(1), 8],
  int64: [-(BigInt(1) << BigInt(63)), (BigInt(1) << BigInt(63)) - BigInt(1), 8],
};

/**
 * 값 목록(쉼표·공백·줄바꿈 구분)을 레지스터로 바꿉니다.
 * 문자열(ascii)은 입력 전체를 한 문자열로 보고 2글자씩 레지스터에 담습니다 (홀수면 0x00으로 채움).
 */
export function encodeValues(input: string, type: ValueType, order: ByteOrder = "ABCD"): number[] {
  if (type === "ascii") {
    const bytes = Array.from(input, (c) => {
      const code = c.charCodeAt(0);
      if (code > 0xff) throw new ValueError(`ASCII로 표현할 수 없는 문자: "${c}"`);
      return code;
    });
    if (bytes.length % 2) bytes.push(0);
    return bytesToRegisters(Uint8Array.from(bytes), byteSwap(order) ? "BADC" : "ABCD");
  }
  const items = input.split(/[\s,;]+/).filter(Boolean);
  const regs: number[] = [];
  for (const item of items) {
    if (type === "float32" || type === "float64") {
      const x = Number(item.replace(/f$/i, ""));
      if (Number.isNaN(x) && !/^nan$/i.test(item)) throw new ValueError(`숫자가 아닙니다: "${item}"`);
      const buf = new DataView(new ArrayBuffer(type === "float32" ? 4 : 8));
      if (type === "float32") buf.setFloat32(0, x);
      else buf.setFloat64(0, x);
      regs.push(...bytesToRegisters(new Uint8Array(buf.buffer), order));
      continue;
    }
    const [min, max, size] = RANGES[type];
    const prefixed = type === "hex16" && !/^-?0x/i.test(item) ? "0x" + item : type === "bin16" && !/^0b/i.test(item) ? "0b" + item : item;
    let v = parseInteger(prefixed, min, max);
    if (v < BigInt(0)) v += BigInt(1) << BigInt(size * 8); // 2의 보수
    const bytes = new Uint8Array(size);
    for (let i = size - 1; i >= 0; i--) { bytes[i] = Number(v & BigInt(0xff)); v >>= BigInt(8); }
    regs.push(...bytesToRegisters(bytes, size === 2 ? "ABCD" : order));
  }
  return regs;
}
