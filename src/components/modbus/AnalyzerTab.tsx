"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { analyze, type FrameFormat } from "@/lib/modbus/frame";
import type { Direction } from "@/lib/modbus/pdu";
import { toHex, toRtu, toTcp, toAscii } from "@/lib/modbus/codec";
import { FrameView } from "./FrameView";
import { Segmented } from "./ui";

const ex = (unit: number, pdu: number[]) => toHex(toRtu(unit, pdu));

const SAMPLES: { label: string; text: string }[] = [
  { label: "RTU 읽기 요청+응답", text: `TX: ${ex(1, [3, 0, 0, 0, 4])}\nRX: ${ex(1, [3, 8, 0x00, 0xea, 0xff, 0x9c, 0x40, 0x48, 0xf5, 0xc3])}` },
  { label: "코일 읽기", text: `${ex(17, [1, 0, 0x13, 0, 0x25])}\n${ex(17, [1, 5, 0xcd, 0x6b, 0xb2, 0x0e, 0x1b])}` },
  { label: "레지스터 쓰기", text: `${ex(1, [0x10, 0, 1, 0, 2, 4, 0, 0x0a, 1, 2])}\n${ex(1, [0x10, 0, 1, 0, 2])}` },
  { label: "예외 응답", text: `${ex(1, [3, 0x27, 0x0f, 0, 1])}\n${ex(1, [0x83, 0x02])}` },
  { label: "CRC 오류", text: "01 03 00 00 00 0A C5 CC" },
  { label: "ASCII", text: toAscii(0x11, [3, 0, 0x6b, 0, 3]).trim() },
  { label: "TCP", text: `${toHex(toTcp(1, [4, 0, 0, 0, 2], 0x15))}\n${toHex(toTcp(1, [4, 4, 0x41, 0x20, 0, 0], 0x15))}` },
  { label: "이어진 덤프", text: `${ex(2, [6, 0, 1, 0, 3])}${ex(2, [6, 0, 1, 0, 3])}${ex(2, [5, 0, 0xac, 0xff, 0])}`.replace(/ /g, "") },
];

const FORMATS: { id: FrameFormat | "auto"; label: string }[] = [
  { id: "auto", label: "자동" },
  { id: "rtu", label: "RTU" },
  { id: "ascii", label: "ASCII" },
  { id: "tcp", label: "TCP" },
];
const DIRECTIONS: { id: Direction | "auto"; label: string }[] = [
  { id: "auto", label: "자동" },
  { id: "request", label: "요청" },
  { id: "response", label: "응답" },
];

export function AnalyzerTab({ input, onInput }: { input: string; onInput: (v: string) => void }) {
  const [format, setFormat] = useState<FrameFormat | "auto">("auto");
  const [direction, setDirection] = useState<Direction | "auto">("auto");
  const deferred = useDeferredValue(input);
  const result = useMemo(() => analyze(deferred, { format, direction }), [deferred, format, direction]);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          <span className="text-xs text-gray-500 mr-1">예제</span>
          {SAMPLES.map((s) => (
            <button key={s.label} onClick={() => onInput(s.text)}
              className="px-2 py-1 text-xs rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50" style={{ minHeight: 0 }}>
              {s.label}
            </button>
          ))}
        </div>
        <label htmlFor="modbus-input" className="sr-only">Modbus 패킷</label>
        <textarea
          id="modbus-input"
          value={input}
          onChange={(e) => onInput(e.target.value)}
          spellCheck={false}
          placeholder={"패킷을 16진수로 붙여넣으세요. 한 줄에 프레임 하나, 또는 이어진 덤프도 됩니다.\n예) 01 03 00 00 00 0A C5 CD\n    0x01,0x03,0x00,0x00,0x00,0x0A,0xC5,0xCD\n    :010300000001FB   (ASCII)\n    [12:00:01] TX: 01 03 ...   (로그 형식)"}
          className="w-full h-36 sm:h-40 p-3 border border-gray-200 rounded-xl text-sm font-mono text-gray-800 bg-white resize-y focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented label="형식" value={format} options={FORMATS} onChange={setFormat} />
          <Segmented label="방향" value={direction} options={DIRECTIONS} onChange={setDirection} />
          {input && (
            <button onClick={() => onInput("")} className="ml-auto text-xs text-gray-400 hover:text-red-600" style={{ minHeight: 0 }}>지우기</button>
          )}
        </div>
      </div>

      {result.errors.map((e, i) => (
        <div key={i} role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{e}</div>
      ))}

      {result.frames.length === 0 && !result.errors.length ? (
        <p className="text-sm text-gray-400 text-center py-8 border border-dashed border-gray-200 rounded-xl">
          패킷을 입력하면 구간별로 해석합니다. 위의 예제를 눌러 보세요.
        </p>
      ) : (
        <div className="space-y-4">
          {result.frames.length > 1 && <p className="text-xs text-gray-500">프레임 {result.frames.length}개를 찾았습니다.</p>}
          {result.frames.map((f, i) => <FrameView key={`${i}-${toHex(f.bytes, "")}`} frame={f} index={i} />)}
        </div>
      )}
    </div>
  );
}
