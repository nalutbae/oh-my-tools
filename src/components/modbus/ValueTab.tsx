"use client";

import { useState } from "react";
import { encodeValues, decodeValue, ValueError, VALUE_TYPES, BYTE_ORDERS, wordsOf, type ValueType, type ByteOrder } from "@/lib/modbus/values";
import { hex4, parseHex, InputError } from "@/lib/modbus/codec";
import { Card, OutputRow, Segmented, inputCls } from "./ui";

const ENCODE_TYPES = VALUE_TYPES.filter((t) => t.id !== "bin16");
const MATRIX_TYPES: ValueType[] = ["uint32", "int32", "float32", "uint64", "int64", "float64"];

/** "0x41 0x20 0000" 또는 "4120 0000"을 레지스터로: 4자리씩 묶은 16진수 */
function parseRegisters(text: string): number[] {
  const bytes = parseHex(text);
  if (bytes.length % 2) throw new InputError("레지스터는 2바이트(16진수 4자리)씩입니다. 바이트 수가 홀수입니다.");
  const regs: number[] = [];
  for (let i = 0; i < bytes.length; i += 2) regs.push((bytes[i] << 8) | bytes[i + 1]);
  return regs;
}

export function ValueTab() {
  const [valuesText, setValuesText] = useState("3.14, -1.5");
  const [type, setType] = useState<ValueType>("float32");
  const [order, setOrder] = useState<ByteOrder>("ABCD");
  const [regText, setRegText] = useState("4048 F5C3");

  let regs: number[] = [];
  let encodeError = "";
  try { regs = encodeValues(valuesText, type, order); } catch (e) {
    if (e instanceof ValueError) encodeError = e.message; else throw e;
  }

  let decodeRegs: number[] = [];
  let decodeError = "";
  try { decodeRegs = regText.trim() ? parseRegisters(regText) : []; } catch (e) {
    if (e instanceof InputError) decodeError = e.message; else throw e;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="값 → 레지스터">
        <div className="space-y-3">
          <input value={valuesText} onChange={(e) => setValuesText(e.target.value)} placeholder="예: 3.14, -1.5 또는 문자열" className={`${inputCls} font-mono`} aria-label="변환할 값" />
          <div className="flex flex-wrap items-center gap-3">
            <select value={type} onChange={(e) => setType(e.target.value as ValueType)} className={`${inputCls} w-auto py-1 text-xs`} aria-label="값 형식">
              {ENCODE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            {(wordsOf(type) > 1 || type === "ascii") && (
              <Segmented value={order} options={BYTE_ORDERS.map((o) => ({ id: o.id, label: o.id }))} onChange={setOrder} />
            )}
          </div>
          {encodeError ? (
            <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{encodeError}</p>
          ) : (
            <div>
              <OutputRow label="레지스터" value={regs.map(hex4).join(" ")} />
              <OutputRow label="10진수" value={regs.join(", ")} />
              <OutputRow label="바이트" value={regs.map((r) => hex4(r).replace(/(..)(..)/, "$1 $2")).join(" ")} />
            </div>
          )}
          <p className="text-[11px] text-gray-400">
            {BYTE_ORDERS.map((o) => o.label).join(" · ")}. 장치 설명서에 적힌 순서가 없으면 아래 표에서 그럴듯한 값을 찾아보세요.
          </p>
        </div>
      </Card>

      <Card title="레지스터 → 값 (모든 형식·순서)">
        <div className="space-y-3">
          <input value={regText} onChange={(e) => setRegText(e.target.value)} placeholder="예: 4048 F5C3 (16진수)" className={`${inputCls} font-mono`} aria-label="레지스터 16진수" />
          {decodeError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{decodeError}</p>}
          {decodeRegs.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="py-1.5 pr-3 font-medium">형식</th>
                    {BYTE_ORDERS.map((o) => <th key={o.id} className="py-1.5 pr-3 font-medium text-right">{o.id}</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-100">
                    <td className="py-1 pr-3 text-gray-500">UINT16 / INT16</td>
                    <td colSpan={4} className="py-1 text-right break-all">
                      {decodeRegs.map((r) => `${r} / ${decodeValue([r], "int16")}`).join(" · ")}
                    </td>
                  </tr>
                  {MATRIX_TYPES.filter((t) => decodeRegs.length >= wordsOf(t)).map((t) => (
                    <tr key={t} className="border-b border-gray-100 last:border-b-0">
                      <td className="py-1 pr-3 text-gray-500">{t.toUpperCase()}</td>
                      {BYTE_ORDERS.map((o) => (
                        <td key={o.id} className="py-1 pr-3 text-right tabular-nums break-all">{decodeValue(decodeRegs.slice(0, wordsOf(t)), t, o.id)}</td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="py-1 pr-3 text-gray-500">문자열</td>
                    <td colSpan={2} className="py-1 pr-3 text-right">{decodeValue(decodeRegs, "ascii", "ABCD")}</td>
                    <td colSpan={2} className="py-1 text-right text-gray-500">스왑: {decodeValue(decodeRegs, "ascii", "BADC")}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-gray-400">32/64비트 값은 앞쪽 레지스터 {decodeRegs.length >= 4 ? "2개/4개" : "2개"}로 계산합니다.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
