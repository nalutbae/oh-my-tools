"use client";

import { useState } from "react";
import { BUILDABLE, BuildError, buildRequestPdu, parseCoils, type RequestSpec } from "@/lib/modbus/build";
import { convertFrame } from "@/lib/modbus/frame";
import { FUNCTIONS, DIAG_SUBFUNCTIONS, refNotation, functionLabel } from "@/lib/modbus/pdu";
import { hex2, hex4, toHex } from "@/lib/modbus/codec";
import { encodeValues, ValueError, VALUE_TYPES, BYTE_ORDERS, type ValueType, type ByteOrder } from "@/lib/modbus/values";
import { Card, Labeled, OutputRow, Segmented, inputCls, parseNumber } from "./ui";

const num = (s: string) => {
  const n = parseNumber(s);
  return Number.isNaN(n) ? undefined : n;
};

const ENCODE_TYPES = VALUE_TYPES.filter((t) => t.id !== "bin16");

export function BuilderTab({ onAnalyze }: { onAnalyze: (text: string) => void }) {
  const [unitText, setUnitText] = useState("1");
  const [fc, setFc] = useState(0x03);
  const [addrText, setAddrText] = useState("0");
  const [qtyText, setQtyText] = useState("10");
  const [valuesText, setValuesText] = useState("100");
  const [valueType, setValueType] = useState<ValueType>("uint16");
  const [order, setOrder] = useState<ByteOrder>("ABCD");
  const [coilsText, setCoilsText] = useState("1 0 1 1");
  const [coilOn, setCoilOn] = useState(true);
  const [sub, setSub] = useState(0);
  const [diagData, setDiagData] = useState("0x0000");
  const [andText, setAndText] = useState("0xFFF0");
  const [orText, setOrText] = useState("0x0005");
  const [writeAddrText, setWriteAddrText] = useState("0");
  const [devCode, setDevCode] = useState(1);
  const [objText, setObjText] = useState("0");
  const [tidText, setTidText] = useState("1");

  const fields = BUILDABLE.find((b) => b.fc === fc)?.fields ?? [];
  const table = FUNCTIONS[fc]?.table;
  const address = num(addrText);

  let pdu: number[] | null = null;
  let error = "";
  let registers: number[] = [];
  try {
    const unit = num(unitText);
    if (unit === undefined || unit < 0 || unit > 255) throw new BuildError("슬레이브 ID는 0~255여야 합니다.");
    if (fields.includes("registers") || fields.includes("register")) {
      registers = encodeValues(valuesText, fields.includes("register") ? "uint16" : valueType, order);
      if (fields.includes("register") && registers.length !== 1) throw new BuildError("FC06은 값 1개만 쓸 수 있습니다. 여러 개는 FC16(0x10)을 쓰세요.");
    }
    const spec: RequestSpec = {
      fc,
      address,
      quantity: num(qtyText),
      registers,
      coils: fields.includes("coil") ? [coilOn] : fields.includes("coils") ? parseCoils(coilsText) : undefined,
      subFunction: sub,
      data: num(diagData),
      andMask: num(andText),
      orMask: num(orText),
      writeAddress: num(writeAddrText),
      readDeviceIdCode: devCode,
      objectId: num(objText),
    };
    pdu = buildRequestPdu(spec);
  } catch (e) {
    if (e instanceof BuildError || e instanceof ValueError) error = e.message;
    else throw e;
  }

  const unit = num(unitText) ?? 1;
  const tid = (num(tidText) ?? 1) & 0xffff;
  const out = pdu ? convertFrame(unit, pdu, tid) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="요청 만들기">
        <div className="grid grid-cols-2 gap-3">
          <Labeled label="슬레이브 ID" hint="0 = 브로드캐스트(응답 없음)">
            <input value={unitText} onChange={(e) => setUnitText(e.target.value)} className={inputCls} inputMode="numeric" />
          </Labeled>
          <Labeled label="기능 코드">
            <select value={fc} onChange={(e) => setFc(Number(e.target.value))} className={inputCls}>
              {BUILDABLE.map((b) => (
                <option key={b.fc} value={b.fc}>{hex2(b.fc)} · {FUNCTIONS[b.fc].ko}</option>
              ))}
            </select>
          </Labeled>

          {fields.includes("address") && (
            <Labeled label="시작 주소 (0부터)" hint={address !== undefined && table && address >= 0 && address <= 0xffff ? `= ${refNotation(table, address)} · 0x${hex4(address)}` : "10진수 또는 0x.."}>
              <input value={addrText} onChange={(e) => setAddrText(e.target.value)} className={inputCls} />
            </Labeled>
          )}
          {fields.includes("quantity") && (
            <Labeled label={fc === 0x17 ? "읽을 개수" : "개수"} hint={fc <= 2 ? "1~2000" : "1~125"}>
              <input value={qtyText} onChange={(e) => setQtyText(e.target.value)} className={inputCls} inputMode="numeric" />
            </Labeled>
          )}
          {fields.includes("writeAddress") && (
            <Labeled label="쓰기 시작 주소">
              <input value={writeAddrText} onChange={(e) => setWriteAddrText(e.target.value)} className={inputCls} />
            </Labeled>
          )}
          {fields.includes("coil") && (
            <div className="col-span-2">
              <Segmented label="값" value={coilOn ? "on" : "off"} options={[{ id: "on", label: "ON (FF00)" }, { id: "off", label: "OFF (0000)" }]} onChange={(v) => setCoilOn(v === "on")} />
            </div>
          )}
          {fields.includes("coils") && (
            <div className="col-span-2">
              <Labeled label="코일 값" hint="1/0 또는 ON/OFF를 공백·쉼표로 구분. 첫 값이 시작 주소입니다.">
                <input value={coilsText} onChange={(e) => setCoilsText(e.target.value)} className={`${inputCls} font-mono`} />
              </Labeled>
            </div>
          )}
          {(fields.includes("registers") || fields.includes("register")) && (
            <div className="col-span-2 space-y-2">
              <Labeled label={fields.includes("register") ? "쓸 값 (0~65535, 0x..)" : "쓸 값 (공백·쉼표로 구분)"}>
                <input value={valuesText} onChange={(e) => setValuesText(e.target.value)} className={`${inputCls} font-mono`} />
              </Labeled>
              {fields.includes("registers") && (
                <div className="flex flex-wrap items-center gap-3">
                  <select value={valueType} onChange={(e) => setValueType(e.target.value as ValueType)} className={`${inputCls} w-auto py-1 text-xs`} aria-label="값 형식">
                    {ENCODE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  <Segmented value={order} options={BYTE_ORDERS.map((o) => ({ id: o.id, label: o.id }))} onChange={setOrder} />
                </div>
              )}
              {registers.length > 0 && (
                <p className="text-[11px] text-gray-500 font-mono break-all">레지스터 {registers.length}개: {registers.map(hex4).join(" ")}</p>
              )}
            </div>
          )}
          {fields.includes("masks") && (
            <>
              <Labeled label="AND 마스크"><input value={andText} onChange={(e) => setAndText(e.target.value)} className={`${inputCls} font-mono`} /></Labeled>
              <Labeled label="OR 마스크"><input value={orText} onChange={(e) => setOrText(e.target.value)} className={`${inputCls} font-mono`} /></Labeled>
              <p className="col-span-2 text-[11px] text-gray-400">결과 = (현재값 AND 마스크) OR (OR 마스크 AND (NOT AND 마스크))</p>
            </>
          )}
          {fields.includes("sub") && (
            <>
              <Labeled label="하위 기능">
                <select value={sub} onChange={(e) => setSub(Number(e.target.value))} className={inputCls}>
                  {Object.entries(DIAG_SUBFUNCTIONS).map(([k, v]) => <option key={k} value={k}>{hex2(Number(k))} · {v}</option>)}
                </select>
              </Labeled>
              <Labeled label="데이터"><input value={diagData} onChange={(e) => setDiagData(e.target.value)} className={`${inputCls} font-mono`} /></Labeled>
            </>
          )}
          {fields.includes("deviceId") && (
            <>
              <Labeled label="읽기 코드">
                <select value={devCode} onChange={(e) => setDevCode(Number(e.target.value))} className={inputCls}>
                  <option value={1}>01 · 기본 정보</option>
                  <option value={2}>02 · 일반 정보</option>
                  <option value={3}>03 · 확장 정보</option>
                  <option value={4}>04 · 개별 객체</option>
                </select>
              </Labeled>
              <Labeled label="객체 ID"><input value={objText} onChange={(e) => setObjText(e.target.value)} className={inputCls} /></Labeled>
            </>
          )}
        </div>
      </Card>

      <Card
        title={pdu ? functionLabel(fc) : "결과"}
        right={pdu && out ? (
          <button onClick={() => onAnalyze(out.rtu)} className="text-xs font-medium text-blue-600 hover:text-blue-800 px-2 py-1 rounded-md hover:bg-blue-50" style={{ minHeight: 0 }}>
            해석 보기 →
          </button>
        ) : undefined}
      >
        {error ? (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
        ) : out && pdu ? (
          <>
            <OutputRow label="RTU" value={out.rtu} />
            <OutputRow label="ASCII" value={out.ascii} />
            <OutputRow label="TCP" value={out.tcp} />
            <OutputRow label="PDU" value={toHex(pdu)} />
            <OutputRow label="C 배열" value={`{${[...(out.rtu.split(" "))].map((h) => "0x" + h).join(", ")}}`} />
            <label className="mt-3 flex items-center gap-2 text-xs text-gray-500">
              TCP 트랜잭션 ID
              <input value={tidText} onChange={(e) => setTidText(e.target.value)} className={`${inputCls} w-24 py-1`} />
            </label>
            {unit === 0 && <p className="mt-2 text-[11px] text-amber-700">브로드캐스트(0)는 쓰기 기능에만 쓰며 슬레이브가 응답하지 않습니다.</p>}
          </>
        ) : null}
      </Card>
    </div>
  );
}
