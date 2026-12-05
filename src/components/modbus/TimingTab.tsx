"use client";

import { useState } from "react";
import { serialTiming, transmitMs, readCycleMs, COMMON_BAUDS, type Parity } from "@/lib/modbus/timing";
import { Card, Labeled, OutputRow, Segmented, inputCls } from "./ui";

const ms = (x: number) => (x >= 100 ? x.toFixed(1) : x >= 1 ? x.toFixed(2) : x.toFixed(3)) + " ms";

export function TimingTab() {
  const [baud, setBaud] = useState(9600);
  const [dataBits, setDataBits] = useState<7 | 8>(8);
  const [parity, setParity] = useState<Parity>("none");
  const [stopBits, setStopBits] = useState<1 | 2>(1);
  const [regsText, setRegsText] = useState("10");
  const [delayText, setDelayText] = useState("5");
  const [slavesText, setSlavesText] = useState("1");

  const t = serialTiming({ baud, dataBits, parity, stopBits });
  const regs = Math.min(125, Math.max(1, parseInt(regsText) || 1));
  const delay = Math.max(0, parseFloat(delayText) || 0);
  const slaves = Math.max(1, parseInt(slavesText) || 1);
  const cycle = readCycleMs(regs, t, delay);
  const resp = 5 + regs * 2;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="시리얼 설정 (RS-485 / RS-232)">
        <div className="space-y-3">
          <Labeled label="통신 속도 (bps)">
            <div className="flex flex-wrap gap-1.5">
              {COMMON_BAUDS.map((b) => (
                <button key={b} onClick={() => setBaud(b)} style={{ minHeight: 0 }}
                  className={`px-2 py-1 text-xs rounded-md border ${baud === b ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`}>
                  {b}
                </button>
              ))}
              <input type="number" min={50} value={baud} onChange={(e) => setBaud(Math.max(50, Number(e.target.value) || 50))} className={`${inputCls} w-28 py-1`} aria-label="직접 입력" />
            </div>
          </Labeled>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Segmented label="데이터" value={String(dataBits)} options={[{ id: "8", label: "8" }, { id: "7", label: "7" }]} onChange={(v) => setDataBits(Number(v) as 7 | 8)} />
            <Segmented label="패리티" value={parity} options={[{ id: "none", label: "N" }, { id: "even", label: "E" }, { id: "odd", label: "O" }]} onChange={setParity} />
            <Segmented label="정지" value={String(stopBits)} options={[{ id: "1", label: "1" }, { id: "2", label: "2" }]} onChange={(v) => setStopBits(Number(v) as 1 | 2)} />
          </div>
          {t.warnings.map((w, i) => <p key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">{w}</p>)}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <Labeled label="읽을 레지스터"><input value={regsText} onChange={(e) => setRegsText(e.target.value)} className={inputCls} inputMode="numeric" /></Labeled>
            <Labeled label="슬레이브 처리(ms)"><input value={delayText} onChange={(e) => setDelayText(e.target.value)} className={inputCls} inputMode="decimal" /></Labeled>
            <Labeled label="슬레이브 수"><input value={slavesText} onChange={(e) => setSlavesText(e.target.value)} className={inputCls} inputMode="numeric" /></Labeled>
          </div>
        </div>
      </Card>

      <Card title={`${baud} ${dataBits}${parity[0].toUpperCase()}${stopBits} 계산 결과`}>
        <OutputRow mono={false} label="문자 비트" value={`${t.bitsPerChar}비트 (시작1 + 데이터${dataBits}${parity === "none" ? "" : " + 패리티1"} + 정지${stopBits})`} />
        <OutputRow mono={false} label="문자 시간" value={ms(t.charTimeMs)} />
        <OutputRow mono={false} label="t1.5" value={`${ms(t.t15Ms)}${t.fixed ? " (19200bps 초과 고정값)" : ""} — 프레임 안 문자 간 최대 공백`} />
        <OutputRow mono={false} label="t3.5" value={`${ms(t.t35Ms)}${t.fixed ? " (고정값)" : ""} — 프레임 사이 최소 무통신`} />
        <OutputRow mono={false} label="요청 전송" value={`${ms(transmitMs(8, t))} (8바이트)`} />
        <OutputRow mono={false} label="응답 전송" value={`${ms(transmitMs(resp, t))} (${resp}바이트)`} />
        <OutputRow mono={false} label="1회 왕복" value={ms(cycle)} />
        <OutputRow mono={false} label="폴링 주기" value={`${ms(cycle * slaves)} · 초당 약 ${(1000 / (cycle * slaves)).toFixed(1)}회 (슬레이브 ${slaves}대 순회)`} />
        <p className="mt-3 text-[11px] text-gray-400">
          ASCII 모드는 바이트마다 문자 2개를 쓰므로 전송 시간이 약 2배이며, 프레임 사이 대기 대신 &apos;:&apos;와 CRLF로 구분합니다(문자 간 최대 1초).
          응답 대기 시간(timeout)은 보통 왕복 시간의 2~3배 이상으로 잡습니다.
        </p>
      </Card>
    </div>
  );
}
