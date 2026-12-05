"use client";

import { useMemo, useState } from "react";
import type { ParsedFrame } from "@/lib/modbus/frame";
import { convertFrame } from "@/lib/modbus/frame";
import { hex2, toHex } from "@/lib/modbus/codec";
import { KIND_STYLE, OutputRow, inputCls, parseNumber } from "./ui";
import { RegisterTable, CoilGrid } from "./RegisterTable";

const FORMAT_LABEL = { rtu: "RTU", ascii: "ASCII", tcp: "TCP" } as const;
const DIR_LABEL = { request: "요청", response: "응답", echo: "요청/응답(에코)", unknown: "알 수 없음" } as const;

export function FrameView({ frame, index }: { frame: ParsedFrame; index: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [unitText, setUnitText] = useState("");
  const [tidText, setTidText] = useState("");

  // 바이트 → 필드 번호
  const owner = useMemo(() => {
    const map = new Array<number>(frame.bytes.length).fill(-1);
    frame.fields.forEach((f, fi) => { for (let i = f.start; i < f.start + f.length && i < map.length; i++) map[i] = fi; });
    return map;
  }, [frame]);

  const unit = Number.isNaN(parseNumber(unitText)) ? frame.unitId : parseNumber(unitText) & 0xff;
  const tid = Number.isNaN(parseNumber(tidText)) ? (frame.tcp?.transactionId ?? 1) : parseNumber(tidText) & 0xffff;
  const conv = convertFrame(unit, frame.pdu, tid);
  const { info } = frame;
  const ok = frame.issues.length === 0;

  return (
    <article className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* 요약 */}
      <header className="px-3 sm:px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-gray-400">#{index + 1}</span>
        <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-gray-800 text-white">{FORMAT_LABEL[frame.format]}</span>
        <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${info.direction === "response" ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800"}`}>
          {DIR_LABEL[info.direction]}{info.ambiguous ? " ?" : ""}
        </span>
        <span className="text-xs text-gray-500">슬레이브 {frame.unitId}</span>
        {frame.check && (
          <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${frame.check.ok ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"}`}>
            {frame.check.kind.toUpperCase()} {frame.check.ok ? "정상" : "오류"}
          </span>
        )}
        {frame.pairedWith !== undefined && <span className="text-[11px] text-gray-500">↩ #{frame.pairedWith + 1}의 응답</span>}
        <span className="text-[11px] text-gray-400 ml-auto">{frame.bytes.length}바이트</span>
        <p className={`w-full text-sm font-medium ${info.exception !== undefined ? "text-red-700" : "text-gray-800"}`}>{info.summary}</p>
      </header>

      <div className="p-3 sm:p-4 space-y-4">
        {/* 바이트 맵 */}
        <div>
          {frame.text && <p className="mb-2 text-xs font-mono text-gray-500 break-all">ASCII 원문: {frame.text.replace("\r\n", "␍␊")}</p>}
          <div className="flex flex-wrap gap-1 font-mono text-xs" onMouseLeave={() => setHover(null)}>
            {frame.bytes.map((b, i) => {
              const fi = owner[i];
              const f = frame.fields[fi];
              const style = f ? KIND_STYLE[f.kind].chip : KIND_STYLE.unknown.chip;
              const active = hover !== null && hover === fi;
              return (
                <span
                  key={i}
                  onMouseEnter={() => setHover(fi)}
                  title={f ? `${f.name}: ${f.value}` : undefined}
                  className={`px-1.5 py-1 rounded border cursor-default transition-shadow ${style} ${f?.bad ? "ring-2 ring-red-400" : ""} ${active ? "ring-2 ring-blue-500 shadow" : ""}`}
                >
                  {hex2(b)}
                </span>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500">
            {[...new Set(frame.fields.map((f) => f.kind))].map((k) => (
              <span key={k} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-sm border ${KIND_STYLE[k].chip}`} />{KIND_STYLE[k].label}</span>
            ))}
          </div>
        </div>

        {/* 문제점 */}
        {!ok && (
          <ul className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2 space-y-0.5 list-disc list-inside">
            {frame.issues.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        )}

        {/* 구간별 해석 */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-1.5 pr-2 font-medium">위치</th>
                <th className="py-1.5 pr-2 font-medium">바이트</th>
                <th className="py-1.5 pr-2 font-medium">항목</th>
                <th className="py-1.5 font-medium">해석</th>
              </tr>
            </thead>
            <tbody>
              {frame.fields.map((f, fi) => (
                <tr
                  key={fi}
                  onMouseEnter={() => setHover(fi)}
                  onMouseLeave={() => setHover(null)}
                  className={`border-b border-gray-100 last:border-b-0 align-top ${hover === fi ? "bg-blue-50" : ""}`}
                >
                  <td className="py-1.5 pr-2 font-mono text-gray-400 whitespace-nowrap">{f.length > 1 ? `${f.start}–${f.start + f.length - 1}` : f.start}</td>
                  <td className="py-1.5 pr-2">
                    <span className={`inline-block font-mono px-1 rounded border max-w-[14rem] truncate align-top ${KIND_STYLE[f.kind].chip}`}>
                      {toHex(frame.bytes.slice(f.start, f.start + Math.min(f.length, 12)))}{f.length > 12 ? " …" : ""}
                    </span>
                  </td>
                  <td className="py-1.5 pr-2 font-medium text-gray-700 whitespace-nowrap">{f.name}</td>
                  <td className={`py-1.5 ${f.bad ? "text-red-700" : "text-gray-800"}`}>
                    <span className="break-all">{f.value}</span>
                    {f.note && <span className="block text-[11px] text-gray-400 mt-0.5">{f.note}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 값 */}
        {info.registers && info.registers.length > 0 && (
          <details open className="group">
            <summary className="cursor-pointer text-xs font-semibold text-gray-700 mb-2">📊 레지스터 값 ({info.registers.length}개)</summary>
            <RegisterTable registers={info.registers} table={info.table} startAddress={info.startAddress} />
          </details>
        )}
        {info.coils && info.coils.length > 0 && (
          <details open>
            <summary className="cursor-pointer text-xs font-semibold text-gray-700 mb-2">🔘 비트 상태 ({info.coils.length}개)</summary>
            <CoilGrid coils={info.coils} table={info.table} startAddress={info.startAddress} />
          </details>
        )}

        {/* 형식 변환 */}
        <details className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2" open>
          <summary className="cursor-pointer text-xs font-semibold text-gray-700">🔄 다른 형식으로 변환 (체크섬·길이 자동 계산)</summary>
          <div className="mt-2 flex flex-wrap gap-3">
            <label className="flex items-center gap-1.5 text-xs text-gray-500">
              슬레이브/유닛 ID
              <input value={unitText} onChange={(e) => setUnitText(e.target.value)} placeholder={String(frame.unitId)} className={`${inputCls} w-20 py-1`} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-gray-500">
              TCP 트랜잭션 ID
              <input value={tidText} onChange={(e) => setTidText(e.target.value)} placeholder={String(frame.tcp?.transactionId ?? 1)} className={`${inputCls} w-20 py-1`} />
            </label>
          </div>
          <div className="mt-1">
            <OutputRow label="RTU" value={conv.rtu} />
            <OutputRow label="ASCII" value={conv.ascii} />
            <OutputRow label="TCP" value={conv.tcp} />
            <OutputRow label="PDU" value={toHex(frame.pdu)} />
          </div>
          {frame.check && !frame.check.ok && <p className="mt-1 text-[11px] text-gray-500">변환 결과에는 올바른 {frame.check.kind.toUpperCase()}가 들어 있습니다.</p>}
        </details>
      </div>
    </article>
  );
}
