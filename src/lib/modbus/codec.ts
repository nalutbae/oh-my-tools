/**
 * Modbus 체크섬과 프레임 형식 변환 (RTU · ASCII · TCP)
 *
 * 참고: Modbus over Serial Line Specification v1.02, Modbus Messaging on TCP/IP v1.0b
 */

/** CRC-16/MODBUS (다항식 0xA001 반사, 초기값 0xFFFF). 프레임에는 하위 바이트가 먼저 들어갑니다. */
export function crc16(bytes: ArrayLike<number>): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] & 0xff;
    for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

/** LRC (Modbus ASCII): 바이트 합의 2의 보수, 하위 8비트 */
export function lrc(bytes: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) sum = (sum + (bytes[i] & 0xff)) & 0xff;
  return (-sum) & 0xff;
}

export const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, "0");
export const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, "0");

export function toHex(bytes: ArrayLike<number>, sep = " "): string {
  return Array.from(bytes, hex2).join(sep);
}

// ── 프레임 만들기 ──

/** RTU: [주소][PDU][CRC Lo][CRC Hi] */
export function toRtu(unitId: number, pdu: number[]): number[] {
  const body = [unitId & 0xff, ...pdu];
  const crc = crc16(body);
  return [...body, crc & 0xff, crc >> 8];
}

/** ASCII: ":" + 16진 문자(주소·PDU·LRC) + CR LF */
export function toAscii(unitId: number, pdu: number[]): string {
  const body = [unitId & 0xff, ...pdu];
  return ":" + toHex([...body, lrc(body)], "") + "\r\n";
}

/** TCP: MBAP 헤더(트랜잭션 ID, 프로토콜 ID 0, 길이, 유닛 ID) + PDU */
export function toTcp(unitId: number, pdu: number[], transactionId = 1): number[] {
  const len = pdu.length + 1;
  return [transactionId >> 8 & 0xff, transactionId & 0xff, 0, 0, len >> 8 & 0xff, len & 0xff, unitId & 0xff, ...pdu];
}

// ── 입력 해석 ──

export class InputError extends Error {}

/** 줄 앞의 타임스탬프·방향 표시(TX/RX 등)를 떼어 냅니다. */
export function stripLinePrefix(line: string): string {
  return line
    .replace(/^\s*\[[^\]]*\]\s*/, "") // [12:00:01.123]
    .replace(/^\s*\d{1,4}[-/.]\d{1,2}[-/.]\d{1,2}[ T]/, "") // 2024-01-02 …
    .replace(/^\s*\d{1,2}:\d{2}:\d{2}(?:[.,]\d+)?\s*/, "") // 12:00:01.123
    .replace(/^\s*(?:tx|rx|req|res|resp|request|response|send|sent|recv|received|in|out|송신|수신|요청|응답)\s*(?:[:>=\-]+|\s)\s*/i, "");
}

/**
 * 16진 문자열을 바이트 배열로 바꿉니다.
 * "01 03 00 00", "0x01,0x03", "01030000", "\x01\x03", "01h 03h" 형식을 받습니다.
 */
export function parseHex(text: string): number[] {
  const cleaned = text.replace(/\\x/gi, " ").replace(/0x/gi, " ").replace(/\b([0-9a-f]{1,2})h\b/gi, "$1");
  const tokens = cleaned.split(/[\s,;|]+/).filter(Boolean);
  const bytes: number[] = [];
  for (const t of tokens) {
    if (!/^[0-9a-f]+$/i.test(t)) throw new InputError(`16진수가 아닌 값이 있습니다: "${t}"`);
    if (t.length <= 2 && tokens.length > 1) { bytes.push(parseInt(t, 16)); continue; }
    if (t.length % 2) throw new InputError(`16진수 자릿수가 홀수입니다: "${t}" (바이트는 두 자리씩 입력하세요)`);
    for (let i = 0; i < t.length; i += 2) bytes.push(parseInt(t.slice(i, i + 2), 16));
  }
  return bytes;
}
