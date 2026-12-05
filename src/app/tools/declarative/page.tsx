"use client";

import { useState, useEffect, useRef } from "react";
import { simpleDeclarative, DEFAULT_DECLARATIVE_RULES, type DeclarativeRule } from "@/lib/declarative-simple";
import { toPlainSpoken } from "@/lib/plain";
import { diffText, type DiffSegment } from "@/lib/diff";
import { ConverterPanels, NoteBox } from "@/components/converter/ConverterPanels";
import { RuleEditor } from "@/components/converter/RuleEditor";

type ConvertMode = "simple" | "garu";

const MODES: { id: ConvertMode; label: string; active: string }[] = [
  { id: "simple", label: "⚡ 단순변환", active: "bg-emerald-600 text-white" },
  { id: "garu", label: "🔬 형태소 분석", active: "bg-blue-600 text-white" },
];

export default function DeclarativePage() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [segments, setSegments] = useState<DiffSegment[]>([]);
  const [mode, setMode] = useState<ConvertMode>("simple");
  const [rules, setRules] = useState<DeclarativeRule[]>(DEFAULT_DECLARATIVE_RULES);
  const [analyzer, setAnalyzer] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  // 형태소 분석기(Garu)를 미리 불러옵니다
  useEffect(() => {
    toPlainSpoken("안녕하세요").then(() => setAnalyzer("ready"), () => setAnalyzer("error"));
  }, []);

  const convert = async (m: ConvertMode = mode) => {
    if (!input.trim()) { setOutput(""); setSegments([]); return; }
    const id = ++requestId.current;
    try {
      let result: string;
      if (m === "simple") {
        result = simpleDeclarative(input, rules);
      } else {
        setBusy(true);
        result = await toPlainSpoken(input);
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
    if (output) convert(m);
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1">📝 평서문 변환</h1>
        <p className="text-xs sm:text-sm text-gray-500">존댓말 텍스트를 평어체(~는다/~다)로 변환합니다</p>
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
        {mode === "garu" && analyzer !== "ready" && (
          <span className="text-xs text-gray-400">
            {analyzer === "error" ? "⚠️ 형태소 분석기를 불러오지 못했습니다" : "형태소 분석기 불러오는 중…"}
          </span>
        )}
        <button
          onClick={() => convert()}
          disabled={!input.trim() || busy || (mode === "garu" && analyzer === "error")}
          className="ml-auto px-4 sm:px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs sm:text-sm font-medium hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          변환하기 →
        </button>
      </div>

      {mode === "simple" && (
        <RuleEditor
          rules={rules}
          onChange={setRules}
          defaults={DEFAULT_DECLARATIVE_RULES}
          placeholders={{ pattern: "입니다(?=\\s|$)", replacement: "이다", description: "입니다 → 이다" }}
        />
      )}

      <ConverterPanels
        input={input}
        onInputChange={setInput}
        segments={segments}
        output={output}
        tone="emerald"
        onSubmit={() => convert()}
        busy={busy}
        inputLabel="📥 입력 텍스트 (존댓말)"
        outputLabel="📤 변환 결과 (평어체)"
        placeholder="존댓말 텍스트를 입력하세요."
      />

      <NoteBox tone="emerald">
        {mode === "simple" ? (
          <>
            <li><strong>단순변환</strong>은 정규표현식 기반 치환으로, 빠르고 오프라인에서 동작합니다.</li>
            <li>경어체 어미(습니다, 입니다, ㅂ니다 등)를 평서문 어미로 바꾸고, 대명사(저→나, 저희→우리)도 변환합니다.</li>
            <li>문맥을 분석하지 않으므로 완벽하지 않을 수 있습니다. 규칙 편집으로 직접 수정·추가할 수 있습니다.</li>
          </>
        ) : (
          <>
            <li>형태소 분석 모드는 Garu 엔진을 사용하여 더 정교한 변환을 제공합니다.</li>
            <li>대명사도 함께 바뀝니다: 저→나, 저희→우리.</li>
            <li>AI 기반이 아닌 규칙 기반 변환이므로 100% 완벽하지 않을 수 있습니다.</li>
          </>
        )}
      </NoteBox>
    </div>
  );
}
