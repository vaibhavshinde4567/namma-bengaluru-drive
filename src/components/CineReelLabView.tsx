import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  ImagePlus,
  Maximize2,
  Play,
  RectangleHorizontal,
  RectangleVertical,
  Sparkles,
  Upload,
} from 'lucide-react';

export interface CapturedPhotoItem {
  id: string;
  label: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: string;
}

type AspectRatio = '16:9' | '9:16';
type MotionPreset = 'dolly-in' | 'pan-sweep' | 'drift-zoom' | 'pullback';
type ColorGrade = 'clean' | 'monsoon' | 'golden';

interface CineReelLabViewProps {
  capturedPhotos: CapturedPhotoItem[];
  onCaptureCurrent3DScene: () => CapturedPhotoItem | null;
}

const PRESETS: Array<{ id: MotionPreset; name: string; desc: string }> = [
  { id: 'dolly-in', name: 'Slow Dolly Push', desc: 'Smooth forward camera glide into subject' },
  { id: 'pan-sweep', name: 'Bengaluru Pan Sweep', desc: 'Cinematic horizontal tracking pan' },
  { id: 'drift-zoom', name: 'Evening Drift Zoom', desc: 'Subtle rotation + dynamic zoom push' },
  { id: 'pullback', name: 'Aerial Pullback', desc: 'Wide reveal pulling back from focus point' },
];

const GRADES: Array<{ id: ColorGrade; name: string; filter: string }> = [
  { id: 'clean', name: 'Clean 3D', filter: 'none' },
  { id: 'monsoon', name: 'Monsoon Cool', filter: 'contrast(1.12) saturate(1.15) hue-rotate(-8deg)' },
  { id: 'golden', name: 'Golden Hour', filter: 'contrast(1.08) saturate(1.22) sepia(0.18)' },
];

function drawMotionFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  t: number,
  preset: MotionPreset,
  gradeFilter: string,
) {
  ctx.save();
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, width, height);

  const ease = 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
  const coverScale = Math.max(width / img.width, height / img.height);

  let zoom = 1.08;
  let offsetX = 0;
  let offsetY = 0;
  let rot = 0;

  if (preset === 'dolly-in') {
    zoom = 1.04 + ease * 0.18;
    offsetY = (0.5 - ease) * height * 0.02;
  } else if (preset === 'pan-sweep') {
    zoom = 1.16;
    offsetX = (0.5 - ease) * width * 0.12;
  } else if (preset === 'drift-zoom') {
    zoom = 1.08 + ease * 0.15;
    offsetX = Math.sin(ease * Math.PI) * width * 0.03;
    rot = (ease - 0.5) * 0.024;
  } else {
    zoom = 1.24 - ease * 0.18;
  }

  const drawW = img.width * coverScale * zoom;
  const drawH = img.height * coverScale * zoom;

  ctx.filter = gradeFilter;
  ctx.translate(width * 0.5 + offsetX, height * 0.5 + offsetY);
  ctx.rotate(rot);
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();

  // Subtle film vignette
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.35,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

export const CineReelLabView: React.FC<CineReelLabViewProps> = ({
  capturedPhotos,
  onCaptureCurrent3DScene,
}) => {
  const [selectedSource, setSelectedSource] = useState<CapturedPhotoItem | null>(
    () => capturedPhotos[0] ?? null,
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [preset, setPreset] = useState<MotionPreset>('dolly-in');
  const [grade, setGrade] = useState<ColorGrade>('clean');
  const [durationSec, setDurationSec] = useState<3 | 5>(3);
  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoMime, setVideoMime] = useState<string>('video/webm');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedSource && capturedPhotos.length > 0) {
      setSelectedSource(capturedPhotos[0]);
    }
  }, [capturedPhotos, selectedSource]);

  // Animate live canvas preview whenever source/preset/aspect changes
  useEffect(() => {
    if (!selectedSource) return;
    let cancelled = false;
    let rafId = 0;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      const start = performance.now();
      const gradeFilter = GRADES.find((g) => g.id === grade)?.filter ?? 'none';

      const loop = (now: number) => {
        if (cancelled) return;
        const canvas = previewCanvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const elapsed = ((now - start) / 1000) % durationSec;
            drawMotionFrame(
              ctx,
              img,
              canvas.width,
              canvas.height,
              elapsed / durationSec,
              preset,
              gradeFilter,
            );
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    };
    img.src = selectedSource.dataUrl;

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [selectedSource, aspectRatio, preset, grade, durationSec]);

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPEG, or WebP image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const probe = new Image();
      probe.onload = () => {
        setErrorMsg(null);
        setVideoUrl(null);
        setSelectedSource({
          id: `upload-${Date.now()}`,
          label: file.name,
          dataUrl,
          width: probe.width,
          height: probe.height,
          createdAt: new Date().toLocaleTimeString(),
        });
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSnap3DFrame = () => {
    const snapped = onCaptureCurrent3DScene();
    if (snapped) {
      setErrorMsg(null);
      setVideoUrl(null);
      setSelectedSource(snapped);
    }
  };

  const handleRenderVideoReel = async () => {
    const img = loadedImageRef.current;
    if (!img || !selectedSource || rendering) return;

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('MediaRecorder video export is not supported in this browser.');
      return;
    }

    setErrorMsg(null);
    setRendering(true);
    setRenderProgress(0);

    try {
      const outW = aspectRatio === '16:9' ? 1280 : 720;
      const outH = aspectRatio === '16:9' ? 720 : 1280;
      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Could not acquire 2D canvas context.');

      const preferredTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType =
        preferredTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

      const stream = offscreen.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 2_500_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      const gradeFilter = GRADES.find((g) => g.id === grade)?.filter ?? 'none';
      const fps = 24;
      const totalFrames = durationSec * fps;
      recorder.start();

      for (let f = 0; f <= totalFrames; f++) {
        drawMotionFrame(ctx, img, outW, outH, f / totalFrames, preset, gradeFilter);
        setRenderProgress(Math.round((f / totalFrames) * 100));
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }

      recorder.stop();
      const blob = await finished;
      if (blob.size === 0) {
        throw new Error('Rendered video buffer was empty. Please try again.');
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Could not encode video stream.'));
        reader.onerror = () => reject(new Error('Failed reading video output.'));
        reader.readAsDataURL(blob);
      });

      setVideoMime(mimeType);
      setVideoUrl(dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to export animated reel.',
      );
    } finally {
      setRendering(false);
    }
  };

  const previewW = aspectRatio === '16:9' ? 800 : 405;
  const previewH = aspectRatio === '16:9' ? 450 : 720;

  return (
    <section
      data-testid="cinereel-lab-view"
      className="absolute inset-0 z-20 bg-stone-950 text-stone-100 pt-16 pb-4 px-3 sm:px-6 overflow-y-auto"
    >
      <div className="max-w-7xl mx-auto h-full flex flex-col gap-4">
        {/* Studio Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-800 bg-stone-900/90 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-yellow-400/15 border border-yellow-400/40 flex items-center justify-center text-yellow-300">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-stone-50">
                CineReel Studio — Animate Bengaluru Photos
              </h2>
              <p className="text-[11px] text-stone-400">
                Turn 3D Photo Mode shots or uploaded Bengaluru snapshots into 16:9 or 9:16 motion reels
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="snap-3d-frame-btn"
              onClick={handleSnap3DFrame}
              className="rounded-xl border border-emerald-500/60 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 px-3 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Snap 3D Scene</span>
            </button>

            <button
              type="button"
              data-testid="upload-photo-btn"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 px-3.5 py-2 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photo</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Main 3-Column Darkroom Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
          {/* Left: Source Frame Tray */}
          <div className="lg:col-span-3 rounded-2xl border border-stone-800 bg-stone-900/80 p-3.5 flex flex-col gap-3">
            <div className="text-xs font-black uppercase tracking-wider text-stone-300">
              Source Frames ({capturedPhotos.length})
            </div>

            {capturedPhotos.length === 0 && !selectedSource ? (
              <div className="flex-1 rounded-xl border border-dashed border-stone-700 bg-stone-950/60 p-4 flex flex-col items-center justify-center text-center gap-2">
                <Sparkles className="w-6 h-6 text-yellow-400" />
                <p className="text-xs text-stone-300 font-semibold">
                  No frames yet. Snap the live 3D Bengaluru scene or upload any photo.
                </p>
                <button
                  type="button"
                  onClick={handleSnap3DFrame}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Capture 3D Frame Now
                </button>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[420px] pr-0.5">
                {selectedSource &&
                  !capturedPhotos.some((c) => c.id === selectedSource.id) && (
                    <button
                      type="button"
                      onClick={() => setSelectedSource(selectedSource)}
                      className="w-full text-left rounded-xl border border-yellow-400 bg-stone-950 p-2 space-y-1.5 cursor-pointer"
                    >
                      <img
                        src={selectedSource.dataUrl}
                        alt={selectedSource.label}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <div className="text-[11px] font-bold text-yellow-300 truncate">
                        {selectedSource.label}
                      </div>
                    </button>
                  )}

                {capturedPhotos.map((item) => {
                  const active = selectedSource?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedSource(item);
                        setVideoUrl(null);
                      }}
                      className={`w-full text-left rounded-xl border p-2 space-y-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-yellow-400 bg-emerald-950/50'
                          : 'border-stone-800 bg-stone-950/70 hover:border-stone-600'
                      }`}
                    >
                      <img
                        src={item.dataUrl}
                        alt={item.label}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-stone-100 truncate">
                          {item.label}
                        </span>
                        <span className="text-stone-400 tabular-nums shrink-0 ml-1">
                          {item.width}×{item.height}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Center: Framing Preview Stage / Output Player */}
          <div className="lg:col-span-6 rounded-2xl border border-stone-800 bg-stone-900/80 p-4 flex flex-col items-center justify-center gap-3 min-h-[360px]">
            {videoUrl ? (
              <div className="w-full flex flex-col items-center gap-3">
                <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                  Rendered Video Reel ({aspectRatio} · {durationSec}s)
                </div>
                <video
                  data-testid="cinereel-video-player"
                  src={videoUrl}
                  poster={selectedSource?.dataUrl}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  className={`rounded-xl border border-stone-700 shadow-2xl bg-black ${
                    aspectRatio === '16:9'
                      ? 'w-full max-w-[680px] aspect-video'
                      : 'h-[420px] aspect-[9/16]'
                  }`}
                />
                <div className="flex items-center gap-2">
                  <a
                    href={videoUrl}
                    download={`namma-bengaluru-reel-${aspectRatio.replace(':', 'x')}.webm`}
                    className="rounded-xl bg-yellow-400 hover:bg-yellow-300 text-stone-950 px-4 py-2 text-xs font-black flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Video ({videoMime.includes('webm') ? 'WebM' : 'Video'})</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setVideoUrl(null)}
                    className="rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    Back to Motion Preview
                  </button>
                </div>
              </div>
            ) : selectedSource ? (
              <div className="flex flex-col items-center gap-2 w-full">
                <div className="flex items-center gap-2 text-[11px] font-bold text-stone-400 uppercase tracking-wider">
                  <Maximize2 className="w-3.5 h-3.5 text-yellow-400" />
                  <span>Live {aspectRatio} Motion Framing Preview</span>
                </div>
                <div className="relative flex items-center justify-center w-full">
                  <canvas
                    ref={previewCanvasRef}
                    width={previewW}
                    height={previewH}
                    data-testid="cinereel-preview-canvas"
                    className={`rounded-xl border border-stone-700 shadow-2xl bg-black ${
                      aspectRatio === '16:9'
                        ? 'w-full max-w-[640px] aspect-video'
                        : 'h-[400px] aspect-[9/16]'
                    }`}
                  />
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2 max-w-sm">
                <Film className="w-10 h-10 text-stone-600 mx-auto" />
                <p className="text-sm font-bold text-stone-300">
                  Select a 3D capture or upload an image to preview {aspectRatio} framing
                </p>
              </div>
            )}
          </div>

          {/* Right: Aspect Ratio, Motion Controls & Export */}
          <div className="lg:col-span-3 rounded-2xl border border-stone-800 bg-stone-900/80 p-3.5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              {/* Aspect Ratio Selector */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                  Aspect Ratio
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="aspect-16-9-btn"
                    onClick={() => {
                      setAspectRatio('16:9');
                      setVideoUrl(null);
                    }}
                    className={`rounded-xl border py-2 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                      aspectRatio === '16:9'
                        ? 'border-yellow-400 bg-emerald-950/70 text-yellow-300'
                        : 'border-stone-700 bg-stone-950 text-stone-300'
                    }`}
                  >
                    <RectangleHorizontal className="w-4 h-4" />
                    <span>16:9</span>
                  </button>
                  <button
                    type="button"
                    data-testid="aspect-9-16-btn"
                    onClick={() => {
                      setAspectRatio('9:16');
                      setVideoUrl(null);
                    }}
                    className={`rounded-xl border py-2 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                      aspectRatio === '9:16'
                        ? 'border-yellow-400 bg-emerald-950/70 text-yellow-300'
                        : 'border-stone-700 bg-stone-950 text-stone-300'
                    }`}
                  >
                    <RectangleVertical className="w-4 h-4" />
                    <span>9:16</span>
                  </button>
                </div>
              </div>

              {/* Motion Preset */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                  Camera Motion
                </div>
                <div className="space-y-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPreset(p.id)}
                      className={`w-full text-left rounded-xl border px-2.5 py-2 cursor-pointer ${
                        preset === p.id
                          ? 'border-yellow-400 bg-emerald-950/60'
                          : 'border-stone-800 bg-stone-950/70 hover:border-stone-600'
                      }`}
                    >
                      <div className="text-xs font-bold text-stone-100">{p.name}</div>
                      <div className="text-[10px] text-stone-400">{p.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration & Color Grade */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-stone-400">
                    Duration
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {([3, 5] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSec(sec)}
                        className={`py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          durationSec === sec
                            ? 'border-yellow-400 bg-stone-800 text-yellow-300'
                            : 'border-stone-800 bg-stone-950 text-stone-400'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-stone-400">
                    Color Grade
                  </span>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value as ColorGrade)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2 py-1.5 text-xs text-stone-100"
                  >
                    {GRADES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-stone-800">
              {errorMsg && (
                <div className="rounded-lg border border-red-700/70 bg-red-950/70 px-2.5 py-2 text-[11px] text-red-200">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                data-testid="render-reel-btn"
                disabled={!selectedSource || rendering}
                onClick={handleRenderVideoReel}
                className="w-full rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-stone-950 font-black text-xs uppercase tracking-wider py-3 flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {rendering
                    ? `Rendering Reel (${renderProgress}%)`
                    : 'Render & Export Video'}
                </span>
              </button>

              <p className="text-[10px] text-stone-400 leading-snug">
                Local browser motion renderer active (Gemini Omni cloud video synthesis requires a paid API key).
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
