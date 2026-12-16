import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Compass,
  Heart,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Share2,
  Star,
  ZoomIn,
} from 'lucide-react';
import { FacilityPin, Listing } from '../types/marketplace';

interface Panorama360ReelPlayerProps {
  listing: Listing;
  activePinNumber: number | null;
  onSelectPin: (pin: FacilityPin) => void;
  isLiked: boolean;
  isSaved: boolean;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onJumpToComments: () => void;
  onOpenRating: () => void;
  externalSeekSec: number | null;
  externalCameraTarget: { yaw: number; pitch: number; nonce: number } | null;
}

export function formatTimecode(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const Panorama360ReelPlayer: React.FC<Panorama360ReelPlayerProps> = ({
  listing,
  activePinNumber,
  onSelectPin,
  isLiked,
  isSaved,
  onToggleLike,
  onToggleSave,
  onJumpToComments,
  onOpenRating,
  externalSeekSec,
  externalCameraTarget,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tiledBufferRef = useRef<HTMLCanvasElement | null>(null);
  const imageLoadedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [autoPan, setAutoPan] = useState(true);
  const [currentSec, setCurrentSec] = useState(18);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [fovDeg, setFovDeg] = useState<95 | 75 | 55>(75);
  const [yaw, setYaw] = useState(listing.facilities[0]?.yaw ?? 35);
  const [pitch, setPitch] = useState(listing.facilities[0]?.pitch ?? 2);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [mediaError, setMediaError] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const yawRef = useRef(yaw);
  const pitchRef = useRef(pitch);
  const targetCameraRef = useRef<{ yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    yawRef.current = yaw;
  }, [yaw]);

  useEffect(() => {
    pitchRef.current = pitch;
  }, [pitch]);

  // Reset timeline when switching listings
  useEffect(() => {
    setCurrentSec(12);
    const firstYaw = listing.facilities[0]?.yaw ?? 35;
    const firstPitch = listing.facilities[0]?.pitch ?? 2;
    setYaw(firstYaw);
    setPitch(firstPitch);
    targetCameraRef.current = null;
    setIsPlaying(true);
  }, [listing.id]);

  // Handle external facility jump
  useEffect(() => {
    if (externalSeekSec !== null) {
      setCurrentSec(Math.min(listing.reelDurationSeconds, Math.max(0, externalSeekSec)));
      if (videoRef.current && listing.reelVideoUrl) {
        videoRef.current.currentTime = externalSeekSec % Math.max(1, videoRef.current.duration || 60);
      }
    }
  }, [externalSeekSec, listing.reelDurationSeconds, listing.reelVideoUrl]);

  useEffect(() => {
    if (externalCameraTarget) {
      targetCameraRef.current = {
        yaw: externalCameraTarget.yaw,
        pitch: externalCameraTarget.pitch,
      };
    }
  }, [externalCameraTarget]);

  // Build seamless 360 mirrored panorama buffer when image changes
  useEffect(() => {
    imageLoadedRef.current = false;
    setMediaError(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = listing.panoramaImage;
    img.onload = () => {
      const offscreen = document.createElement('canvas');
      const w = img.naturalWidth || 1600;
      const h = img.naturalHeight || 900;
      // Mirror horizontally to guarantee zero seam across 0°/360° boundary
      offscreen.width = w * 2;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        ctx.save();
        ctx.translate(w * 2, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, w, h);
        ctx.restore();
      }
      tiledBufferRef.current = offscreen;
      imageLoadedRef.current = true;
    };
    img.onerror = () => {
      setMediaError(true);
    };
  }, [listing.panoramaImage]);

  // Playback timer for 5-15 min reel
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = prev + 0.25 * playbackSpeed;
        return next >= listing.reelDurationSeconds ? 0 : next;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [isPlaying, playbackSpeed, listing.reelDurationSeconds]);

  // Render loop on <canvas>
  useEffect(() => {
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(320, Math.floor(rect.width * dpr));
        const targetH = Math.max(240, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Smoothly pan toward external target OR gentle auto-pan when playing
          if (targetCameraRef.current) {
            const diffYaw = ((targetCameraRef.current.yaw - yawRef.current + 540) % 360) - 180;
            const diffPitch = targetCameraRef.current.pitch - pitchRef.current;
            if (Math.abs(diffYaw) < 0.4 && Math.abs(diffPitch) < 0.4) {
              targetCameraRef.current = null;
            } else {
              const nextYaw = (yawRef.current + diffYaw * 0.12 + 360) % 360;
              const nextPitch = pitchRef.current + diffPitch * 0.12;
              yawRef.current = nextYaw;
              pitchRef.current = nextPitch;
              setYaw(nextYaw);
              setPitch(nextPitch);
            }
          } else if (isPlaying && autoPan && !isDragging) {
            const nextYaw = (yawRef.current + 0.08 * playbackSpeed) % 360;
            yawRef.current = nextYaw;
            setYaw(nextYaw);
          }

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const hasVideo = videoRef.current && listing.reelVideoUrl && videoRef.current.readyState >= 2;
          const source: CanvasImageSource | null = hasVideo
            ? videoRef.current
            : imageLoadedRef.current && tiledBufferRef.current
            ? tiledBufferRef.current
            : null;

          if (source) {
            const srcW =
              source instanceof HTMLVideoElement ? source.videoWidth || 1600 : (source as HTMLCanvasElement).width;
            const srcH =
              source instanceof HTMLVideoElement ? source.videoHeight || 900 : (source as HTMLCanvasElement).height;

            const fovFraction = fovDeg / 360;
            const viewSrcW = srcW * fovFraction;
            const aspect = canvas.width / canvas.height;
            const verticalScale = Math.min(0.95, (viewSrcW / aspect) / srcH);
            const viewSrcH = srcH * verticalScale;

            const normYaw = ((yawRef.current % 360) + 360) % 360;
            const startX = (normYaw / 360) * srcW;
            const pitchNorm = (pitchRef.current + 30) / 60; // 0..1
            const maxOffsetY = Math.max(0, srcH - viewSrcH);
            const startY = Math.min(maxOffsetY, Math.max(0, (1 - pitchNorm) * maxOffsetY));

            if (startX + viewSrcW <= srcW) {
              ctx.drawImage(source, startX, startY, viewSrcW, viewSrcH, 0, 0, canvas.width, canvas.height);
            } else {
              const firstW = srcW - startX;
              const secondW = viewSrcW - firstW;
              const firstDestW = (firstW / viewSrcW) * canvas.width;
              ctx.drawImage(source, startX, startY, firstW, viewSrcH, 0, 0, firstDestW, canvas.height);
              ctx.drawImage(
                source,
                0,
                startY,
                secondW,
                viewSrcH,
                firstDestW,
                0,
                canvas.width - firstDestW,
                canvas.height
              );
            }
          } else {
            // Architectural gradient fallback while loading
            const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            grad.addColorStop(0, '#0f172a');
            grad.addColorStop(1, '#1e293b');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, autoPan, isDragging, fovDeg, playbackSpeed, listing.reelVideoUrl]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    targetCameraRef.current = null;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, yaw: yawRef.current, pitch: pitchRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = fovDeg / 420;
    const nextYaw = (dragStartRef.current.yaw - dx * sensitivity + 360) % 360;
    const nextPitch = Math.max(-28, Math.min(28, dragStartRef.current.pitch + dy * (sensitivity * 0.55)));
    yawRef.current = nextYaw;
    pitchRef.current = nextPitch;
    setYaw(nextYaw);
    setPitch(nextPitch);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}?listing=${listing.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2000);
  };

  const cycleFov = () => {
    setFovDeg((prev) => (prev === 75 ? 55 : prev === 55 ? 95 : 75));
  };

  const cycleSpeed = () => {
    setPlaybackSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  // Compute screen positions for pinned accommodation facilities
  const projectedPins = listing.facilities
    .map((pin) => {
      const centerYaw = ((yaw % 360) + 360) % 360;
      const halfFov = fovDeg / 2;
      const deltaYaw = ((pin.yaw - centerYaw + 540) % 360) - 180;
      const visible = Math.abs(deltaYaw) <= halfFov + 10;
      const xPct = 50 + (deltaYaw / fovDeg) * 100;
      const deltaPitch = pin.pitch - pitch;
      const yPct = 50 - (deltaPitch / (fovDeg * 0.52)) * 100;
      return {
        pin,
        visible,
        xPct: Math.max(6, Math.min(92, xPct)),
        yPct: Math.max(14, Math.min(78, yPct)),
      };
    })
    .filter((p) => p.visible);

  const selectedPin = listing.facilities.find((f) => f.pinNumber === activePinNumber) || null;
  const progressPct = (currentSec / Math.max(1, listing.reelDurationSeconds)) * 100;

  return (
    <div
      ref={containerRef}
      className="relative w-full bg-slate-950 rounded-xl overflow-hidden border border-slate-800 select-none"
    >
      {/* Hidden video element if developer provided a real 360 video URL */}
      {listing.reelVideoUrl && (
        <video
          ref={videoRef}
          src={listing.reelVideoUrl}
          crossOrigin="anonymous"
          loop
          muted
          playsInline
          autoPlay={isPlaying}
          className="hidden"
        />
      )}

      {/* 360 Panorama Canvas Viewport */}
      <div className="relative w-full h-[460px] sm:h-[520px] lg:h-[580px]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        />

        {mediaError && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 text-slate-300 text-sm">
            Unable to render panorama stream for {listing.title}.
          </div>
        )}

        {/* Top Contrast Scrim & Compass Bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />
        <div className="absolute top-4 left-4 right-16 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 bg-black/65 backdrop-blur-md text-white px-3.5 py-2 rounded-lg border border-white/15">
            <Compass className="w-4 h-4 text-teal-400 shrink-0" />
            <div className="text-xs leading-tight">
              <div className="font-semibold tracking-tight">360° Interactive Panorama Reel</div>
              <div className="text-slate-300 font-mono tabular-nums">
                Drag to look · Heading {Math.round(yaw)}° · FOV {fovDeg}°
              </div>
            </div>
          </div>

          <div className="pointer-events-auto hidden sm:flex items-center gap-2 bg-black/65 backdrop-blur-md text-white px-3 py-1.5 rounded-lg border border-white/15 text-xs font-mono tabular-nums">
            <span>{listing.developerName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimecode(listing.reelDurationSeconds)} Reel</span>
          </div>
        </div>

        {/* Projected Numbered Accommodation Facility Pins */}
        {projectedPins.map(({ pin, xPct, yPct }) => {
          const isSelected = activePinNumber === pin.pinNumber;
          return (
            <button
              key={pin.pinNumber}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin(pin);
              }}
              style={{ left: `${xPct}%`, top: `${yPct}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-transform duration-150 shadow-lg ${
                isSelected
                  ? 'bg-teal-700 text-white border-white scale-105'
                  : 'bg-slate-950/85 text-white border-white/30 hover:bg-teal-700 hover:border-white'
              }`}
              title={`Pin #${pin.pinNumber}: ${pin.title}`}
            >
              <span className="w-5 h-5 rounded-md bg-white text-slate-950 font-mono font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                {pin.pinNumber}
              </span>
              <span className="max-w-[160px] truncate whitespace-nowrap">{pin.title}</span>
            </button>
          );
        })}

        {/* Active Facility Callout Overlay inside 360 Viewport */}
        {selectedPin && (
          <div className="absolute left-4 bottom-24 z-20 max-w-sm bg-slate-950/90 backdrop-blur-md text-white p-4 rounded-xl border border-white/20 shadow-xl">
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <div className="text-xs font-mono text-teal-300 tabular-nums">
                Pin #{selectedPin.pinNumber} · {selectedPin.category} · {formatTimecode(selectedPin.timestampSec)}
              </div>
              <button
                type="button"
                onClick={() => onSelectPin(selectedPin)}
                className="text-xs text-slate-300 hover:text-white underline"
              >
                Focus
              </button>
            </div>
            <h4 className="text-sm font-semibold text-white">{selectedPin.title}</h4>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{selectedPin.description}</p>
          </div>
        )}

        {/* YouTube-Reel Right Vertical Action Rail */}
        <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleLike}
            className="flex flex-col items-center gap-1 group"
            aria-label="Like 360 reel"
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                isLiked
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-black/65 border-white/20 text-white group-hover:bg-black/85'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
            </span>
            <span className="text-[11px] font-mono text-white tabular-nums drop-shadow">
              {listing.likesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onJumpToComments}
            className="flex flex-col items-center gap-1 group"
            aria-label="View reel comments"
          >
            <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 text-white group-hover:bg-black/85 flex items-center justify-center transition-colors">
              <MessageSquare className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-mono text-white tabular-nums drop-shadow">
              {listing.commentsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRating}
            className="flex flex-col items-center gap-1 group"
            aria-label="Rate property"
          >
            <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 text-amber-300 group-hover:bg-black/85 flex items-center justify-center transition-colors">
              <Star className="w-5 h-5 fill-current" />
            </span>
            <span className="text-[11px] font-mono text-white tabular-nums drop-shadow">
              {listing.ratingAvg.toFixed(1)}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSave}
            className="flex flex-col items-center gap-1 group"
            aria-label="Save apartment"
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                isSaved
                  ? 'bg-teal-700 border-teal-500 text-white'
                  : 'bg-black/65 border-white/20 text-white group-hover:bg-black/85'
              }`}
            >
              <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
            </span>
            <span className="text-[11px] text-white drop-shadow">{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex flex-col items-center gap-1 group"
            aria-label="Share reel link"
          >
            <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 text-white group-hover:bg-black/85 flex items-center justify-center transition-colors">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] text-white drop-shadow">{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        {/* Bottom Scrubber & Playback Controls */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent pt-8 pb-3.5 px-4 z-20">
          {/* Timeline Scrubber with Facility Chapter Markers */}
          <div className="relative mb-3 flex items-center">
            <input
              type="range"
              min={0}
              max={listing.reelDurationSeconds}
              value={currentSec}
              onChange={(e) => setCurrentSec(Number(e.target.value))}
              aria-label="360 video reel timeline"
              className="w-full h-1.5 bg-white/25 rounded-lg appearance-none cursor-pointer accent-teal-500"
            />
            <div
              className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-teal-500 rounded-l-lg"
              style={{ width: `${Math.min(100, progressPct)}%` }}
            />
            {listing.facilities.map((pin) => {
              const leftPct = (pin.timestampSec / Math.max(1, listing.reelDurationSeconds)) * 100;
              return (
                <button
                  key={`chap-${pin.pinNumber}`}
                  type="button"
                  onClick={() => {
                    setCurrentSec(pin.timestampSec);
                    targetCameraRef.current = { yaw: pin.yaw, pitch: pin.pitch };
                    onSelectPin(pin);
                  }}
                  style={{ left: `${Math.min(98, Math.max(2, leftPct))}%` }}
                  title={`Jump to #${pin.pinNumber} ${pin.title} (${formatTimecode(pin.timestampSec)})`}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-teal-700 hover:scale-125 transition-transform"
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-white text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors font-medium whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <span className="font-mono tabular-nums text-slate-200">
                {formatTimecode(currentSec)} / {formatTimecode(listing.reelDurationSeconds)}
              </span>

              <button
                type="button"
                onClick={() => setAutoPan((a) => !a)}
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                  autoPan
                    ? 'bg-teal-700/80 border-teal-400 text-white'
                    : 'bg-white/10 border-white/20 text-slate-300'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Auto-360°</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cycleFov}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono tabular-nums transition-colors whitespace-nowrap"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>{fovDeg}°</span>
              </button>

              <button
                type="button"
                onClick={cycleSpeed}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono tabular-nums transition-colors whitespace-nowrap"
              >
                {playbackSpeed}x
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
