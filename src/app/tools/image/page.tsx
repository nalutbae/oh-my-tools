"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { imagePresets, type ImagePreset } from "@/lib/image-presets";

interface UploadImage { file: File; url: string; img: HTMLImageElement; originalW: number; originalH: number; name: string; }
interface ResultImage { url: string; size: number; w: number; h: number; ext: string; }

type OutputFormat = "original" | "image/png" | "image/jpeg" | "image/webp";

const FORMATS: { id: OutputFormat; label: string }[] = [
  { id: "original", label: "원본 유지" },
  { id: "image/png", label: "PNG" },
  { id: "image/jpeg", label: "JPG" },
  { id: "image/webp", label: "WebP" },
];
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const LOSSY = new Set(["image/jpeg", "image/webp"]);

function resolveFormat(fmt: OutputFormat, file: File): string {
  if (fmt !== "original") return fmt;
  // 캔버스로 다시 만들 수 있는 포맷만 유지하고, 나머지(GIF, SVG 등)는 PNG로 저장
  return EXT[file.type] ? file.type : "image/png";
}

/** 대상 크기를 가득 채우도록 확대·축소한 뒤 가운데를 잘라냅니다. */
function coverRect(srcW: number, srcH: number, targetW: number, targetH: number) {
  const scale = Math.max(targetW / srcW, targetH / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return { x: (targetW - w) / 2, y: (targetH - h) / 2, w, h };
}

/** 크게 줄일 때는 절반씩 단계적으로 줄여 계단 현상을 줄입니다. */
function drawScaled(img: HTMLImageElement, targetW: number, targetH: number, mime: string): HTMLCanvasElement {
  const r = coverRect(img.naturalWidth, img.naturalHeight, targetW, targetH);
  let source: CanvasImageSource = img;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  while (sw / 2 >= r.w && sh / 2 >= r.h) {
    const step = document.createElement("canvas");
    step.width = Math.round(sw / 2);
    step.height = Math.round(sh / 2);
    const sctx = step.getContext("2d")!;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(source, 0, 0, step.width, step.height);
    source = step; sw = step.width; sh = step.height;
  }
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d")!;
  if (mime === "image/jpeg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, targetW, targetH); } // 투명 영역이 검게 나오지 않도록
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, r.x, r.y, r.w, r.h);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("이미지 생성 실패"))), mime, quality),
  );
}

function formatBytes(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`;
}

export default function ImageResizePage() {
  const [uploaded, setUploaded] = useState<UploadImage | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<ImagePreset | null>(null);
  const [customW, setCustomW] = useState("");
  const [customH, setCustomH] = useState("");
  const [format, setFormat] = useState<OutputFormat>("original");
  const [quality, setQuality] = useState(90);
  const [result, setResult] = useState<ResultImage | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // 사용이 끝난 Blob URL 해제 (메모리 누수 방지)
  useEffect(() => () => { if (uploaded) URL.revokeObjectURL(uploaded.url); }, [uploaded]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const reset = () => {
    setUploaded(null); setResult(null); setSelectedPreset(null); setCustomW(""); setCustomH(""); setError("");
  };

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) { setError("이미지 파일만 업로드할 수 있습니다."); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setUploaded({ file, url, img, originalW: img.naturalWidth, originalH: img.naturalHeight, name: file.name || "image" });
      setResult(null); setSelectedPreset(null); setCustomW(""); setCustomH(""); setError("");
    };
    img.onerror = () => { URL.revokeObjectURL(url); setError("이미지를 읽을 수 없습니다."); };
    img.src = url;
  }, []);

  // 클립보드 붙여넣기(Ctrl/Cmd+V)로 업로드
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (file) handleFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFile]);

  const processResize = async (src: UploadImage, w: number, h: number) => {
    setProcessing(true); setError("");
    try {
      const mime = resolveFormat(format, src.file);
      const canvas = drawScaled(src.img, w, h, mime);
      const blob = await toBlob(canvas, mime, quality / 100);
      // 브라우저가 해당 포맷을 지원하지 않으면 PNG로 대체됩니다
      setResult({ url: URL.createObjectURL(blob), size: blob.size, w, h, ext: EXT[blob.type] ?? "png" });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProcessing(false);
    }
  };

  /** 한쪽만 입력하면 원본 비율로 나머지를 계산합니다. */
  const customSize = (): { w: number; h: number } | null => {
    if (!uploaded) return null;
    let w = parseInt(customW, 10);
    let h = parseInt(customH, 10);
    if (w > 0 && !(h > 0)) h = Math.round((w * uploaded.originalH) / uploaded.originalW);
    else if (h > 0 && !(w > 0)) w = Math.round((h * uploaded.originalW) / uploaded.originalH);
    if (!(w > 0 && h > 0)) return null;
    if (w > 16384 || h > 16384) return null;
    return { w, h };
  };
  const custom = customSize();

  const download = () => {
    if (!result || !uploaded) return;
    const a = document.createElement("a");
    const base = uploaded.name.replace(/\.[^.]+$/, "");
    a.href = result.url;
    a.download = `${base}_${result.w}x${result.h}.${result.ext}`;
    a.click();
  };

  const inputCls = "w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400";

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="mb-4 lg:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">🖼️ 이미지 리사이즈</h1>
        <p className="text-xs sm:text-sm text-gray-500">이미지를 원하는 크기와 포맷으로 변환합니다. 모든 처리는 브라우저 안에서만 이루어집니다.</p>
      </div>

      {error && <div className="mb-4 text-sm text-red-600 bg-red-50 border border-red-100 px-3 py-2.5 rounded-lg">{error}</div>}

      {!uploaded && (
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
          onClick={() => fileRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
            dragOver ? "border-blue-400 bg-blue-50" : "border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100 active:bg-gray-200"}`}>
          <div className="text-3xl sm:text-4xl mb-2 sm:mb-3">📤</div>
          <p className="text-sm sm:text-base text-gray-600 font-medium mb-1">이미지를 드래그하거나 클릭하여 업로드</p>
          <p className="text-xs text-gray-400">PNG, JPG, WEBP, GIF 지원 · 클립보드 이미지는 Ctrl/⌘+V로 붙여넣기</p>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
        </div>
      )}

      {uploaded && (<>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 sm:p-4 mb-4 lg:mb-6">
          <div className="flex items-center gap-3 sm:gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 Blob 미리보기 */}
            <img src={uploaded.url} alt="원본 미리보기" className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-lg border border-gray-100" />
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-gray-800 truncate">{uploaded.name}</p>
              <p className="text-xs text-gray-500">원본: {uploaded.originalW} × {uploaded.originalH} px · {formatBytes(uploaded.file.size)}</p>
            </div>
            <button onClick={reset}
              className="text-xs text-gray-400 hover:text-red-600 px-2 py-1.5 rounded-lg hover:bg-red-50 active:bg-red-100 transition-colors">🗑️ 삭제</button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 sm:p-5 mb-4 lg:mb-6">
          <h2 className="text-xs sm:text-sm font-semibold text-gray-700 mb-2 sm:mb-3">💾 출력 포맷</h2>
          <div className="flex flex-wrap items-center gap-2">
            {FORMATS.map((f) => (
              <button key={f.id} onClick={() => setFormat(f.id)}
                className={`px-3 py-2 rounded-lg border text-xs sm:text-sm transition-colors ${
                  format === f.id ? "border-blue-400 bg-blue-50 text-blue-700 font-semibold" : "border-gray-200 hover:bg-gray-50 text-gray-700"}`}>
                {f.label}
              </button>
            ))}
            {LOSSY.has(resolveFormat(format, uploaded.file)) && (
              <label className="flex items-center gap-2 text-xs text-gray-600 ml-auto">
                품질
                <input type="range" min={40} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-28 accent-blue-600" />
                <span className="tabular-nums w-8">{quality}%</span>
              </label>
            )}
          </div>
          {format === "original" && !EXT[uploaded.file.type] && (
            <p className="mt-2 text-xs text-gray-400">이 포맷은 그대로 저장할 수 없어 PNG로 저장됩니다. (GIF는 첫 프레임만 저장됩니다)</p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 sm:p-5 mb-4 lg:mb-6">
          <h2 className="text-xs sm:text-sm font-semibold text-gray-700 mb-2 sm:mb-3">📐 크기 선택</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 sm:gap-2 mb-3 sm:mb-4">
            {imagePresets.map((preset) => (
              <button key={preset.label} disabled={processing}
                onClick={() => { setSelectedPreset(preset); setCustomW(String(preset.w)); setCustomH(String(preset.h)); processResize(uploaded, preset.w, preset.h); }}
                className={`text-left px-2 sm:px-3 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors disabled:opacity-60 ${
                  selectedPreset?.label === preset.label ? "border-blue-400 bg-blue-50 text-blue-700" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50 active:bg-gray-100 text-gray-700"}`}>
                <div className="font-semibold">{preset.label}</div>
                <div className="text-gray-400 mt-0.5">{preset.w} × {preset.h} {preset.desc && `· ${preset.desc}`}</div>
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2 sm:gap-3 pt-2 sm:pt-3 border-t border-gray-100">
            <div className="flex-1">
              <label htmlFor="img-w" className="block text-xs text-gray-500 mb-1">가로 (px)</label>
              <input id="img-w" type="number" min={1} max={16384} inputMode="numeric" value={customW}
                onChange={(e) => { setCustomW(e.target.value); setSelectedPreset(null); }}
                placeholder={customH && custom ? String(custom.w) : "가로"} className={inputCls} />
            </div>
            <div className="flex-1">
              <label htmlFor="img-h" className="block text-xs text-gray-500 mb-1">세로 (px)</label>
              <input id="img-h" type="number" min={1} max={16384} inputMode="numeric" value={customH}
                onChange={(e) => { setCustomH(e.target.value); setSelectedPreset(null); }}
                placeholder={customW && custom ? String(custom.h) : "세로"} className={inputCls} />
            </div>
            <button onClick={() => { if (custom) { setSelectedPreset(null); processResize(uploaded, custom.w, custom.h); } }}
              disabled={!custom || processing}
              className="px-3 sm:px-5 py-2.5 bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 transition-colors">
              {processing ? "처리 중..." : "리사이즈"}
            </button>
          </div>
          <p className="mt-2 text-xs text-gray-400">한쪽만 입력하면 원본 비율을 유지합니다. 비율이 다르면 가운데를 기준으로 잘라냅니다. (최대 16384px)</p>
        </div>

        {result && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-3 sm:px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold text-gray-700">
                ✅ 결과 <span className="font-normal text-gray-500">· {result.w} × {result.h} · {result.ext.toUpperCase()} · {formatBytes(result.size)}</span>
              </span>
              <button onClick={download}
                className="shrink-0 text-xs text-blue-600 hover:text-blue-700 px-2 sm:px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 active:bg-blue-200 transition-colors font-medium">💾 다운로드</button>
            </div>
            <div className="p-3 sm:p-4 flex justify-center bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 Blob 결과 */}
              <img src={result.url} alt="리사이즈 결과" className="max-w-full max-h-[300px] rounded-lg border border-gray-200 shadow-sm" />
            </div>
          </div>
        )}
      </>)}
    </div>
  );
}
