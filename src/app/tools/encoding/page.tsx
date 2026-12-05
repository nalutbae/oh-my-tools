"use client";

import { useMemo, useState } from "react";
import { encodingMethods, transform, ERROR_PREFIX, type Direction } from "@/lib/encodings";

export default function EncodingPage() {
  const [input, setInput] = useState("");
  const [methodId, setMethodId] = useState<string>("url");
  const [direction, setDirection] = useState<Direction>("encode");
  const [copied, setCopied] = useState(false);

  const selectedMethod = encodingMethods.find((m) => m.id === methodId)!;

  // 입력이 바뀌면 바로 변환 (버튼 없이 실시간)
  const result = useMemo(() => (input ? transform(methodId, direction, input) : ""), [input, methodId, direction]);
  const error = result.startsWith(ERROR_PREFIX) ? result : "";
  const output = error ? "" : result;

  const displayedValue = !input
    ? (direction === "encode" ? selectedMethod.encodeExample : selectedMethod.decodeExample)
    : (error || output);

  const copyOutput = async () => {
    if (!output) return;
    try { await navigator.clipboard.writeText(output); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { /* ignore */ }
  };

  // 방향을 바꾸면서 결과를 새 입력으로 넘깁니다 (오류일 때는 입력 유지)
  const swapDirection = () => {
    if (output) setInput(output);
    setDirection((prev) => (prev === "encode" ? "decode" : "encode"));
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">🔐 인코딩 / 디코딩</h1>
        <p className="text-xs sm:text-sm text-gray-500">다양한 인코딩 형식으로 텍스트를 변환합니다</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 sm:p-5 mb-4 sm:mb-5">
        <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-2 sm:mb-2.5">📋 인코딩 방식</label>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5 sm:gap-2">
          {encodingMethods.map((m) => (
            <button key={m.id} onClick={() => setMethodId(m.id)}
              className={`text-left px-2 sm:px-3 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors ${
                methodId === m.id ? "border-blue-400 bg-blue-50 text-blue-700 font-semibold"
                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50 active:bg-gray-100 text-gray-700"}`}>
              <div className="flex items-center gap-1"><span>{m.icon}</span><span className="truncate">{m.label}</span></div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 sm:gap-3 mb-4 sm:mb-5">
        <button onClick={() => setDirection("encode")}
          className={`px-3 sm:px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
            direction === "encode" ? "text-blue-600 bg-blue-50 border-blue-200" : "border-gray-200 text-gray-500 hover:bg-gray-50 active:bg-gray-100"}`}>
          🔒 인코딩
        </button>
        <button onClick={swapDirection} className="text-gray-400 hover:text-gray-600 p-1.5 sm:p-2 rounded-lg transition-colors" title="결과를 입력으로 옮기고 방향 바꾸기" aria-label="입출력 교환">↔️</button>
        <button onClick={() => setDirection("decode")}
          className={`px-3 sm:px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
            direction === "decode" ? "text-green-600 bg-green-50 border-green-200" : "border-gray-200 text-gray-500 hover:bg-gray-50 active:bg-gray-100"}`}>
          🔓 디코딩
        </button>
      </div>

      <div className="flex flex-col md:grid md:grid-cols-2 gap-3 md:gap-4">
        <div className="flex flex-col">
          <label className="text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 flex justify-between">
            <span>{direction === "encode" ? "📝 원본" : "🔒 인코딩된 텍스트"}</span>
            <span className="text-xs font-normal text-gray-400">{input.length} 자</span>
          </label>
          <textarea value={input} onChange={(e) => setInput(e.target.value)}
            placeholder={direction === "encode" ? selectedMethod.encodePlaceholder : selectedMethod.decodePlaceholder}
            className="w-full flex-1 min-h-[200px] sm:min-h-[260px] px-3 sm:px-4 py-2.5 sm:py-3 border border-gray-200 rounded-xl bg-white text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 resize-y" />
        </div>

        <div className="flex flex-col">
          <label className="text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 flex justify-between">
            <span>{!input ? (direction === "encode" ? "💡 예시" : "💡 예시 디코딩") : (direction === "encode" ? "🔒 결과" : "📝 디코딩 결과")}</span>
            <div className="flex items-center gap-1">
              {copied && <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded">✅ 복사됨</span>}
              <button onClick={copyOutput} disabled={!output}
                className="text-xs text-gray-400 hover:text-blue-600 px-2 py-1.5 rounded-lg hover:bg-blue-50 active:bg-blue-100 transition-colors disabled:opacity-40">📋 복사</button>
            </div>
          </label>
          <textarea value={displayedValue} readOnly placeholder="결과가 여기에 표시됩니다..."
            className={`w-full flex-1 min-h-[200px] sm:min-h-[260px] px-3 sm:px-4 py-2.5 sm:py-3 border rounded-xl text-sm resize-y ${
              error ? "border-red-200 bg-red-50 text-red-700" : !input ? "border-blue-200 bg-blue-50 text-blue-700" : "border-gray-200 bg-gray-50 text-gray-800"}`} />
          {!!input && !error && output && (
            <div className="mt-1.5 sm:mt-2 text-xs text-gray-400 text-right">
              {output.length} 자 · {new TextEncoder().encode(output).length} 바이트
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 lg:mt-6 bg-gray-50 rounded-xl border border-gray-200 p-3 sm:p-4">
        <h3 className="text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 sm:mb-2">
          ℹ️ {selectedMethod.label} — {direction === "encode" ? "인코딩" : "디코딩"}
        </h3>
        <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
          {selectedMethod.description}
        </p>
      </div>
    </div>
  );
}
