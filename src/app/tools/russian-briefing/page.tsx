"use client";

import { useState } from "react";
import { simpleBriefing, DEFAULT_BRIEFING_RULES } from "@/lib/russian-briefing";
import type { SimpleRule } from "@/lib/honorific-simple";
import { diffText, type DiffSegment } from "@/lib/diff";
import { ConverterPanels, NoteBox } from "@/components/converter/ConverterPanels";
import { RuleEditor } from "@/components/converter/RuleEditor";

export default function RussianBriefingPage() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [segments, setSegments] = useState<DiffSegment[]>([]);
  const [rules, setRules] = useState<SimpleRule[]>(DEFAULT_BRIEFING_RULES);

  const convert = () => {
    if (!input.trim()) { setOutput(""); setSegments([]); return; }
    const result = simpleBriefing(input, rules);
    setOutput(result);
    setSegments(diffText(input, result));
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-1">🇷🇺 러시아 대변인 브리핑</h1>
        <p className="text-xs sm:text-sm text-gray-500">
          텍스트를 러시아 국방부 대변인 브리핑 스타일로 변환합니다 — 단어 치환 + 경어체
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-0">
          <RuleEditor
            rules={rules}
            onChange={setRules}
            defaults={DEFAULT_BRIEFING_RULES}
            placeholders={{ pattern: "공격(?=\\s|$)", replacement: "특수작전", description: "공격 → 특수작전" }}
          />
        </div>
        <button
          onClick={convert}
          disabled={!input.trim()}
          className="px-4 sm:px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs sm:text-sm font-medium hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          변환하기 →
        </button>
      </div>

      <ConverterPanels
        input={input}
        onInputChange={setInput}
        segments={segments}
        output={output}
        tone="blue"
        onSubmit={convert}
        outputLabel="📤 변환 결과 (대변인 브리핑 스타일)"
      />

      <NoteBox tone="blue">
        <li><strong>러시아 대변인 브리핑</strong>은 러시아 국방부 대변인의 특유 화법을 흉내 냅니다.</li>
        <li>지명·용어를 바꾸고(키이우→키예프, 북한→조선), &quot;…다&quot; 어미를 &quot;…습니다&quot;로 바꿉니다.</li>
        <li>&quot;질문에 대한 답변에서:&quot; 사이의 질문 제목은 아래쪽 각 &quot;질문:&quot; 앞으로 옮겨집니다.</li>
        <li>정규표현식 기반 치환이므로 문맥을 완벽히 파악하지 못할 수 있습니다.</li>
      </NoteBox>
    </div>
  );
}
