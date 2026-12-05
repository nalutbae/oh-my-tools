"use client";

import { useState, useEffect, useRef } from "react";
import { simpleHonorific, DEFAULT_SIMPLE_RULES, type SimpleRule } from "@/lib/honorific-simple";
import { toHonorific, type HonorificLevel } from "@/lib/honorific";
import { diffText, type DiffSegment } from "@/lib/diff";
import { ConverterPanels, NoteBox } from "@/components/converter/ConverterPanels";
import { RuleEditor } from "@/components/converter/RuleEditor";

type ConvertMode = "simple" | HonorificLevel;

const MODES: { id: ConvertMode; label: string; active: string }[] = [
  { id: "simple", label: "⚡ 단순변환", active: "bg-emerald-600 text-white" },
  { id: "haeyo", label: "🙇 해요체", active: "bg-blue-600 text-white" },
  { id: "hapsyo", label: "🎩 합쇼체", active: "bg-blue-600 text-white" },
];

export default function HonorificPage() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [segments, setSegments] = useState<DiffSegment[]>([]);
  const [mode, setMode] = useState<ConvertMode>("simple");
  const [rules, setRules] = useState<SimpleRule[]>(DEFAULT_SIMPLE_RULES);
  const [autoConvert, setAutoConvert] = useState(true);
  const [analyzer, setAnalyzer] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  // 형태소 분석기(Garu)를 미리 불러옵니다 (해요체/합쇼체용)
  useEffect(() => {
    toHonorific("안녕", "haeyo").then(() => setAnalyzer("ready"), () => setAnalyzer("error"));
  }, []);

  const convert = async (m: ConvertMode = mode) => {
    if (!input.trim()) { setOutput(""); setSegments([]); return; }
    const id = ++requestId.current; // 늦게 끝난 이전 요청이 결과를 덮어쓰지 않도록
    try {
      let result: string;
      if (m === "simple") {
        result = simpleHonorific(input, rules, { auto: autoConvert });
      } else {
        setBusy(true);
        result = await toHonorific(input, m);
      }
      if (id !== requestId.current) return;
      setOutput(result);
      setSegments(diffText(input, result));
    } catch (e) {
      if (id !== requestId.current) return;
      setOutput("");
      setSegments([{ text: "변환 오류: " + String(e), changed: true }]);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  };

  const selectMode = (m: ConvertMode) => {
    setMode(m);
    if (output) convert(m); // 결과가 있으면 새 모드로 바로 다시 변환
  };

  const needsAnalyzer = mode !== "simple";

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1">🙇 경어체 변환</h1>
        <p className="text-xs sm:text-sm text-gray-500">반말 또는 평문 한글 텍스트를 높임말로 변환합니다</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="변환 방식">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => selectMode(m.id)}
            className={`px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
              mode === m.id ? m.active : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 active:bg-gray-100"
            }`}
          >
            {m.label}
          </button>
        ))}
        {needsAnalyzer && analyzer !== "ready" && (
          <span className="text-xs text-gray-400">
            {analyzer === "error" ? "⚠️ 형태소 분석기를 불러오지 못했습니다" : "형태소 분석기 불러오는 중…"}
          </span>
        )}
        <button
          onClick={() => convert()}
          disabled={!input.trim() || busy || (needsAnalyzer && analyzer === "error")}
          className="ml-auto px-4 sm:px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs sm:text-sm font-medium hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          변환하기 →
        </button>
      </div>

      {mode === "simple" && (
        <RuleEditor
          rules={rules}
          onChange={setRules}
          defaults={DEFAULT_SIMPLE_RULES}
          placeholders={{ pattern: "이다(?=\\s|$)", replacement: "입니다", description: "이다 → 입니다" }}
        >
          <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 bg-white text-gray-600 cursor-pointer select-none">
            <input type="checkbox" checked={autoConvert} onChange={(e) => setAutoConvert(e.target.checked)} className="accent-emerald-600" />
            받침 분석 자동 변환
          </label>
        </RuleEditor>
      )}

      <ConverterPanels
        input={input}
        onInputChange={setInput}
        segments={segments}
        output={output}
        tone="amber"
        onSubmit={() => convert()}
        busy={busy}
      />

      <NoteBox tone="amber">
        {mode === "simple" ? (
          <>
            <li><strong>단순변환</strong>은 형태소 분석 없이 동작하며, 결과는 합쇼체(습니다/입니다)입니다.</li>
            <li><strong>받침 분석 자동 변환</strong>은 &quot;…다&quot;로 끝나는 어절의 받침을 보고 어미를 고릅니다(갔다→갔습니다, 간다→갑니다, 멀다→멉니다).</li>
            <li>받침 없는 &quot;…다&quot;(바다, 나보다 등)는 명사와 구분할 수 없어 일부 형용사만 바꿉니다. 필요한 표현은 규칙으로 추가하세요.</li>
            <li>사용자 규칙은 자동 변환보다 먼저 적용됩니다.</li>
          </>
        ) : (
          <>
            <li>해요체는 일상적인 높임말(해요, 했어요)로, 합쇼체는 격식 있는 높임말(합니다, 하십시오)로 변환합니다.</li>
            <li>형태소 분석기로 어미를 판별하며, 판단이 어려운 어절은 원문 그대로 둡니다.</li>
            <li>AI 기반이 아닌 규칙 기반 변환이므로 100% 완벽하지 않을 수 있습니다.</li>
          </>
        )}
      </NoteBox>
    </div>
  );
}
