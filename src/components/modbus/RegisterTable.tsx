"use client";

import { useState } from "react";
import { refNotation, type TableKind } from "@/lib/modbus/pdu";
import { decodeValues, decodeValue, VALUE_TYPES, BYTE_ORDERS, wordsOf, type ValueType, type ByteOrder } from "@/lib/modbus/values";
import { hex4 } from "@/lib/modbus/codec";
import { Segmented, inputCls, parseNumber } from "./ui";

const WIDE_TYPES = VALUE_TYPES.filter((t) => t.words > 1 || t.id === "ascii");

function addrLabel(table: TableKind | undefined, start: number | undefined, i: number) {
  if (start === undefined) return `#${i}`;
  const a = start + i;
  return table ? `${a} · ${refNotation(table, a)}` : String(a);
}

/** 레지스터 값 표: 16비트 기본 해석 + 32/64비트·문자열 해석 */
export function RegisterTable({ registers, table, startAddress }: { registers: number[]; table?: TableKind; startAddress?: number }) {
  const [wide, setWide] = useState<ValueType>("float32");
  const [order, setOrder] = useState<ByteOrder>("ABCD");
  const [startText, setStartText] = useState("");
  const manual = parseNumber(startText);
  const start = startAddress ?? (Number.isNaN(manual) ? undefined : manual);
  const decoded = decodeValues(registers, wide, order);
  const words = wordsOf(wide);

  return (
    <div className="space-y-3">
      {startAddress === undefined && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span>응답에는 주소가 없습니다. 요청을 함께 넣거나 시작 주소를 입력하세요:</span>
          <input value={startText} onChange={(e) => setStartText(e.target.value)} placeholder="예: 0 또는 0x10" className={`${inputCls} w-32 py-1`} />
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs font-mono">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-200">
              <th className="py-1.5 pr-3 font-medium">주소</th>
              <th className="py-1.5 pr-3 font-medium">HEX</th>
              <th className="py-1.5 pr-3 font-medium text-right">UINT16</th>
              <th className="py-1.5 pr-3 font-medium text-right">INT16</th>
              <th className="py-1.5 pr-3 font-medium">BIN</th>
              <th className="py-1.5 font-medium">ASCII</th>
            </tr>
          </thead>
          <tbody>
            {registers.map((r, i) => (
              <tr key={i} className="border-b border-gray-100 last:border-b-0">
                <td className="py-1 pr-3 text-gray-500 whitespace-nowrap">{addrLabel(table, start, i)}</td>
                <td className="py-1 pr-3">{hex4(r)}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{r}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{decodeValue([r], "int16")}</td>
                <td className="py-1 pr-3 text-gray-600 whitespace-nowrap">{decodeValue([r], "bin16")}</td>
                <td className="py-1">{decodeValue([r], "ascii")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {registers.length >= 2 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-gray-700">여러 레지스터를 묶어 해석</span>
            <select value={wide} onChange={(e) => setWide(e.target.value as ValueType)} className={`${inputCls} w-auto py-1 text-xs`} aria-label="데이터 형식">
              {WIDE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <Segmented value={order} options={BYTE_ORDERS.map((o) => ({ id: o.id, label: o.id }))} onChange={setOrder} />
          </div>
          {decoded.length === 0 ? (
            <p className="text-xs text-gray-400">레지스터가 {words}개 이상 있어야 합니다.</p>
          ) : (
            <table className="w-full text-xs font-mono">
              <tbody>
                {decoded.map((d) => (
                  <tr key={d.index} className="border-b border-gray-200 last:border-b-0">
                    <td className="py-1 pr-3 text-gray-500 whitespace-nowrap">{wide === "ascii" ? "전체" : addrLabel(table, start, d.index)}</td>
                    <td className="py-1 pr-3 text-gray-500">{d.regs.map(hex4).join(" ")}</td>
                    <td className="py-1 text-right font-semibold text-gray-800 break-all">{d.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {registers.length % words !== 0 && wide !== "ascii" && (
            <p className="text-[11px] text-gray-400">마지막 {registers.length % words}개 레지스터는 묶을 짝이 없어 제외했습니다.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function CoilGrid({ coils, table, startAddress }: { coils: boolean[]; table?: TableKind; startAddress?: number }) {
  return (
    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
      {coils.map((on, i) => (
        <div key={i} className={`rounded-md border px-1.5 py-1 text-center ${on ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-gray-50 border-gray-200 text-gray-500"}`}>
          <div className="text-[10px] text-gray-400 font-mono truncate">{startAddress !== undefined && table ? refNotation(table, startAddress + i) : `#${i}`}</div>
          <div className="text-xs font-semibold">{on ? "ON" : "OFF"}</div>
        </div>
      ))}
    </div>
  );
}
