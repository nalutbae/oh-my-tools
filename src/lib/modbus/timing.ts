/**
 * Modbus 시리얼(RTU) 통신 시간 계산
 *
 * 규격(Modbus over Serial Line v1.02 §2.5.1.1):
 * - 문자 1개 = 시작 1 + 데이터 8 + 패리티 1 + 정지 1 = 11비트 (패리티 없으면 정지 비트 2개로 11비트 유지)
 * - 프레임 사이 무통신 구간 t3.5, 문자 사이 허용 공백 t1.5
 * - 19200bps 초과에서는 고정값 t1.5 = 750µs, t3.5 = 1.75ms 권장
 */

export type Parity = "none" | "even" | "odd";

export interface SerialSettings {
  baud: number;
  dataBits: 7 | 8;
  parity: Parity;
  stopBits: 1 | 2;
}

export interface SerialTiming {
  bitsPerChar: number;
  charTimeMs: number;
  t15Ms: number;
  t35Ms: number;
  /** 고정값(19200bps 초과)을 썼는지 */
  fixed: boolean;
  /** 규격 권장(11비트 문자)인지 */
  standard: boolean;
  warnings: string[];
}

export const COMMON_BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

export function serialTiming(s: SerialSettings): SerialTiming {
  const bitsPerChar = 1 + s.dataBits + (s.parity === "none" ? 0 : 1) + s.stopBits;
  const charTimeMs = (bitsPerChar / s.baud) * 1000;
  const fixed = s.baud > 19200;
  const warnings: string[] = [];
  if (s.dataBits === 7) warnings.push("데이터 7비트는 ASCII 모드에서만 쓸 수 있습니다. RTU는 8비트입니다.");
  if (s.dataBits === 8 && bitsPerChar !== 11) {
    warnings.push(`규격은 문자당 11비트(8E1 기본, 패리티 없으면 8N2)를 요구합니다. 현재 ${bitsPerChar}비트(8${s.parity[0].toUpperCase()}${s.stopBits})는 흔히 쓰이지만 비표준입니다.`);
  }
  return {
    bitsPerChar,
    charTimeMs,
    t15Ms: fixed ? 0.75 : charTimeMs * 1.5,
    t35Ms: fixed ? 1.75 : charTimeMs * 3.5,
    fixed,
    standard: bitsPerChar === 11,
    warnings,
  };
}

/** 바이트 n개를 보내는 데 걸리는 시간 (ms) */
export function transmitMs(bytes: number, t: SerialTiming): number {
  return bytes * t.charTimeMs;
}

/**
 * 레지스터 읽기(FC03/04) 한 번의 왕복 시간 추정 (ms)
 * 요청 8바이트 + t3.5 + 응답(5 + 2N)바이트 + t3.5 + 슬레이브 처리 시간
 */
export function readCycleMs(registers: number, t: SerialTiming, slaveDelayMs = 0): number {
  return transmitMs(8, t) + t.t35Ms + slaveDelayMs + transmitMs(5 + registers * 2, t) + t.t35Ms;
}
