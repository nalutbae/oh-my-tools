"use client";

import { useState } from "react";
import { AnalyzerTab } from "@/components/modbus/AnalyzerTab";
import { BuilderTab } from "@/components/modbus/BuilderTab";
import { ValueTab } from "@/components/modbus/ValueTab";
import { ChecksumTab } from "@/components/modbus/ChecksumTab";
import { TimingTab } from "@/components/modbus/TimingTab";
import { ReferenceTab } from "@/components/modbus/ReferenceTab";

type Tab = "analyze" | "build" | "value" | "checksum" | "timing" | "reference";

const TABS: { id: Tab; label: string }[] = [
  { id: "analyze", label: "🔍 패킷 해석" },
  { id: "build", label: "🛠️ 요청 만들기" },
  { id: "value", label: "🔢 값 변환" },
  { id: "checksum", label: "✅ CRC·LRC" },
  { id: "timing", label: "⏱️ 통신 시간" },
  { id: "reference", label: "📖 참고" },
];

export default function ModbusPage() {
  const [tab, setTab] = useState<Tab>("analyze");
  const [input, setInput] = useState("");

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1">🔌 Modbus 해석</h1>
        <p className="text-xs sm:text-sm text-gray-500">RS-485·RS-232(RTU/ASCII)와 TCP 패킷을 구간별로 해석하고 형식끼리 변환합니다</p>
      </div>

      <div role="tablist" aria-label="Modbus 도구" className="mb-4 -mx-4 px-4 sm:mx-0 sm:px-0 flex gap-1 overflow-x-auto border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`modbus-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`modbus-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t.id ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 탭을 옮겨도 입력값이 남도록 숨기기만 합니다 */}
      {TABS.map((t) => (
        <div key={t.id} role="tabpanel" id={`modbus-panel-${t.id}`} aria-labelledby={`modbus-tab-${t.id}`} hidden={tab !== t.id}>
          {t.id === "analyze" && <AnalyzerTab input={input} onInput={setInput} />}
          {t.id === "build" && <BuilderTab onAnalyze={(text) => { setInput(text); setTab("analyze"); }} />}
          {t.id === "value" && <ValueTab />}
          {t.id === "checksum" && <ChecksumTab />}
          {t.id === "timing" && <TimingTab />}
          {t.id === "reference" && <ReferenceTab />}
        </div>
      ))}
    </div>
  );
}
