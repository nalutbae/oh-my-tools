"use client";

import { useState } from "react";
import { crc16, lrc, hex2, hex4, toHex, parseHex, InputError } from "@/lib/modbus/codec";
import { Card, OutputRow, inputCls } from "./ui";

export function ChecksumTab() {
  const [text, setText] = useState("01 03 00 00 00 0A");

  let bytes: number[] = [];
  let error = "";
  try { bytes = text.trim() ? parseHex(text) : []; } catch (e) {
    if (e instanceof InputError) error = e.message; else throw e;
  }
  const crc = crc16(bytes);
  const l = lrc(bytes);
  const crcBytes = [crc & 0xff, crc >> 8];

  // 입력 끝 2바이트가 이미 CRC라면 알려 줌
  const tailOk = bytes.length > 2 && crc16(bytes.slice(0, -2)) === (bytes[bytes.length - 2] | (bytes[bytes.length - 1] << 8));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="체크섬 계산">
        <div className="space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            aria-label="16진수 바이트"
            placeholder="체크섬을 뺀 프레임 (예: 01 03 00 00 00 0A)"
            className={`${inputCls} h-28 font-mono resize-y`}
          />
          {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}
          <p className="text-xs text-gray-500">{bytes.length}바이트</p>
          {tailOk && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
              입력의 마지막 2바이트가 이미 올바른 CRC입니다 (앞 {bytes.length - 2}바이트 기준).
            </p>
          )}
        </div>
      </Card>

      <Card title="결과">
        <OutputRow label="CRC-16" value={bytes.length ? `0x${hex4(crc)}` : ""} />
        <OutputRow label="프레임 순서" value={bytes.length ? toHex(crcBytes) : ""} />
        <OutputRow label="RTU 프레임" value={bytes.length ? toHex([...bytes, ...crcBytes]) : ""} />
        <OutputRow label="LRC" value={bytes.length ? `0x${hex2(l)}` : ""} />
        <OutputRow label="ASCII 프레임" value={bytes.length ? `:${toHex([...bytes, l], "")}` : ""} />
        <div className="mt-3 text-[11px] text-gray-400 space-y-1">
          <p>CRC-16/MODBUS: 다항식 0xA001(반사), 초기값 0xFFFF. 프레임에는 <b>하위 바이트가 먼저</b> 들어갑니다.</p>
          <p>LRC: 주소부터 데이터까지 바이트 합의 2의 보수(8비트). ASCII 모드에서 사용합니다.</p>
        </div>
      </Card>
    </div>
  );
}
