/**
 * Modbus 요청 PDU 만들기
 */

export class BuildError extends Error {}

export interface RequestSpec {
  fc: number;
  /** 시작 주소 (0부터) */
  address?: number;
  quantity?: number;
  /** 06/10/17: 쓸 레지스터 값 */
  registers?: number[];
  /** 05/0F: 쓸 코일 값 */
  coils?: boolean[];
  /** 08: 하위 기능과 데이터 */
  subFunction?: number;
  data?: number;
  /** 16: 마스크 */
  andMask?: number;
  orMask?: number;
  /** 17: 쓰기 시작 주소 */
  writeAddress?: number;
  /** 2B/0E: 읽기 코드, 객체 ID */
  readDeviceIdCode?: number;
  objectId?: number;
}

/** 생성기가 지원하는 요청 */
export const BUILDABLE: { fc: number; fields: ("address" | "quantity" | "registers" | "coils" | "coil" | "register" | "sub" | "masks" | "writeAddress" | "deviceId")[] }[] = [
  { fc: 0x01, fields: ["address", "quantity"] },
  { fc: 0x02, fields: ["address", "quantity"] },
  { fc: 0x03, fields: ["address", "quantity"] },
  { fc: 0x04, fields: ["address", "quantity"] },
  { fc: 0x05, fields: ["address", "coil"] },
  { fc: 0x06, fields: ["address", "register"] },
  { fc: 0x0f, fields: ["address", "coils"] },
  { fc: 0x10, fields: ["address", "registers"] },
  { fc: 0x16, fields: ["address", "masks"] },
  { fc: 0x17, fields: ["address", "quantity", "writeAddress", "registers"] },
  { fc: 0x07, fields: [] },
  { fc: 0x08, fields: ["sub"] },
  { fc: 0x0b, fields: [] },
  { fc: 0x0c, fields: [] },
  { fc: 0x11, fields: [] },
  { fc: 0x18, fields: ["address"] },
  { fc: 0x2b, fields: ["deviceId"] },
];

const w = (n: number) => [(n >> 8) & 0xff, n & 0xff];

function check(name: string, v: number | undefined, min: number, max: number): number {
  if (v === undefined || !Number.isInteger(v) || v < min || v > max) throw new BuildError(`${name}은(는) ${min}~${max} 범위의 정수여야 합니다.`);
  return v;
}

function packCoils(coils: boolean[]): number[] {
  const bytes = new Array(Math.ceil(coils.length / 8)).fill(0);
  coils.forEach((on, i) => { if (on) bytes[i >> 3] |= 1 << (i & 7); });
  return bytes;
}

export function buildRequestPdu(spec: RequestSpec): number[] {
  const { fc } = spec;
  const addr = () => check("시작 주소", spec.address, 0, 0xffff);
  switch (fc) {
    case 0x01: case 0x02:
      return [fc, ...w(addr()), ...w(check("개수", spec.quantity, 1, 2000))];
    case 0x03: case 0x04:
      return [fc, ...w(addr()), ...w(check("개수", spec.quantity, 1, 125))];
    case 0x05:
      return [fc, ...w(addr()), spec.coils?.[0] ? 0xff : 0x00, 0x00];
    case 0x06: {
      const v = spec.registers?.[0];
      if (v === undefined) throw new BuildError("쓸 값을 입력하세요.");
      return [fc, ...w(addr()), ...w(check("값", v, 0, 0xffff))];
    }
    case 0x0f: {
      const coils = spec.coils ?? [];
      check("코일 개수", coils.length, 1, 1968);
      const bytes = packCoils(coils);
      return [fc, ...w(addr()), ...w(coils.length), bytes.length, ...bytes];
    }
    case 0x10: {
      const regs = spec.registers ?? [];
      check("레지스터 개수", regs.length, 1, 123);
      return [fc, ...w(addr()), ...w(regs.length), regs.length * 2, ...regs.flatMap(w)];
    }
    case 0x16:
      return [fc, ...w(addr()), ...w(check("AND 마스크", spec.andMask, 0, 0xffff)), ...w(check("OR 마스크", spec.orMask, 0, 0xffff))];
    case 0x17: {
      const regs = spec.registers ?? [];
      check("쓰기 레지스터 개수", regs.length, 1, 121);
      return [
        fc, ...w(addr()), ...w(check("읽기 개수", spec.quantity, 1, 125)),
        ...w(check("쓰기 시작 주소", spec.writeAddress, 0, 0xffff)), ...w(regs.length), regs.length * 2, ...regs.flatMap(w),
      ];
    }
    case 0x07: case 0x0b: case 0x0c: case 0x11:
      return [fc];
    case 0x08:
      return [fc, ...w(check("하위 기능", spec.subFunction, 0, 0xffff)), ...w(check("데이터", spec.data ?? 0, 0, 0xffff))];
    case 0x18:
      return [fc, ...w(addr())];
    case 0x2b:
      return [fc, 0x0e, check("읽기 코드", spec.readDeviceIdCode ?? 1, 1, 4), check("객체 ID", spec.objectId ?? 0, 0, 0xff)];
    default:
      throw new BuildError(`생성을 지원하지 않는 기능 코드입니다: ${fc}`);
  }
}

/** "1 0 1", "ON,OFF", "true false", "1101"을 코일 배열로 */
export function parseCoils(text: string): boolean[] {
  const t = text.trim();
  if (/^[01]+$/.test(t)) return Array.from(t, (c) => c === "1");
  return t.split(/[\s,;]+/).filter(Boolean).map((s) => {
    if (/^(1|on|true|t)$/i.test(s)) return true;
    if (/^(0|off|false|f)$/i.test(s)) return false;
    throw new BuildError(`코일 값은 1/0, ON/OFF만 쓸 수 있습니다: "${s}"`);
  });
}
