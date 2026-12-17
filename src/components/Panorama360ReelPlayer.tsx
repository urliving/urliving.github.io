import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Compass,
  Hand,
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
  ZoomOut,
} from 'lucide-react';
import { FacilityPin, Listing } from '../types/marketplace';
import { resolveMediaAssetUrl } from '../data/marketplaceCatalog';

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

const BASE_FOV_DEG = 96; // 1x wide view -> up to 4x detail zoom

function zoomToFov(zoomLevel: number): number {
  const clampedZoom = Math.max(1, Math.min(4, zoomLevel));
  return BASE_FOV_DEG / clampedZoom;
}

function fovToZoom(fovDeg: number): number {
  return Math.max(1, Math.min(4, BASE_FOV_DEG / Math.max(20, fovDeg)));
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
  const sphereBufferRef = useRef<HTMLCanvasElement | null>(null);
  const imageLoadedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [currentSec, setCurrentSec] = useState(12);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [yaw, setYaw] = useState(listing.facilities[0]?.yaw ?? 35);
  const [pitch, setPitch] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [mediaError, setMediaError] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const dragStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const yawRef = useRef(yaw);
  const pitchRef = useRef(pitch);
  const zoomRef = useRef(zoomLevel);
  const isPlayingRef = useRef(isPlaying);
  const autoRotateRef = useRef(autoRotate);
  const isDraggingRef = useRef(isDragging);
  const speedRef = useRef(playbackSpeed);
  const targetCameraRef = useRef<{ yaw: number; pitch: number; zoom?: number } | null>(null);

  useEffect(() => {
    yawRef.current = yaw;
  }, [yaw]);

  useEffect(() => {
    pitchRef.current = pitch;
  }, [pitch]);

  useEffect(() => {
    zoomRef.current = zoomLevel;
  }, [zoomLevel]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    isDraggingRef.current = isDragging;
  }, [isDragging]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Reset timeline and camera when switching listings
  useEffect(() => {
    const firstYaw = listing.facilities[0]?.yaw ?? 35;
    setCurrentSec(0);
    setYaw(firstYaw);
    yawRef.current = firstYaw;
    setPitch(0);
    pitchRef.current = 0;
    setZoomLevel(1);
    zoomRef.current = 1;
    targetCameraRef.current = null;
    setIsPlaying(true);
    setAutoRotate(true);
  }, [listing.id]);

  // Keep real <video> element synchronized with play/pause/speed if provided
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !listing.reelVideoUrl) return;
    vid.playbackRate = playbackSpeed;
    if (isPlaying) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, playbackSpeed, listing.reelVideoUrl, listing.id]);

  // External timeline seek & camera focus (from tour stop cards below video)
  useEffect(() => {
    if (externalSeekSec !== null) {
      const clampedSec = Math.min(listing.reelDurationSeconds, Math.max(0, externalSeekSec));
      setCurrentSec(clampedSec);
      if (videoRef.current && listing.reelVideoUrl) {
        videoRef.current.currentTime =
          clampedSec % Math.max(1, videoRef.current.duration || 60);
      }
    }
  }, [externalSeekSec, listing.reelDurationSeconds, listing.reelVideoUrl]);

  useEffect(() => {
    if (externalCameraTarget) {
      targetCameraRef.current = {
        yaw: externalCameraTarget.yaw,
        pitch: Math.max(-24, Math.min(24, externalCameraTarget.pitch)),
      };
    }
  }, [externalCameraTarget]);

  // Load 360° photography cleanly (without crossOrigin issues on bundled local assets)
  useEffect(() => {
    let cancelled = false;
    imageLoadedRef.current = false;
    setMediaError(false);

    const resolvedSrc = resolveMediaAssetUrl(listing.panoramaImage);
    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      if (cancelled) return;
      const natW = img.naturalWidth || 1920;
      const natH = img.naturalHeight || 1080;

      // Seamless 360° horizontal wrap buffer keeping crisp natural architectural proportions
      const bufW = Math.min(4096, Math.max(2400, natW * 2));
      const halfW = bufW / 2;
      const bufH = Math.min(1600, Math.max(720, Math.round(halfW * (natH / natW))));

      const offscreen = document.createElement('canvas');
      offscreen.width = bufW;
      offscreen.height = bufH;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, halfW, bufH);
        ctx.save();
        ctx.translate(bufW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, halfW, bufH);
        ctx.restore();
      }
      sphereBufferRef.current = offscreen;
      imageLoadedRef.current = true;
    };

    img.onerror = () => {
      if (!cancelled) {
        setMediaError(true);
      }
    };

    img.src = resolvedSrc;

    return () => {
      cancelled = true;
    };
  }, [listing.panoramaImage]);

  // Active video playback timer (smoothly advances 360° walkthrough while playing)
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

  // High-reliability 60fps Canvas 2D Google-Style 360° Rectilinear Perspective Renderer
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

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

        // Smooth camera easing toward target or steady 360° video walkthrough glide
        if (targetCameraRef.current) {
          const diffYaw = ((targetCameraRef.current.yaw - yawRef.current + 540) % 360) - 180;
          const diffPitch = targetCameraRef.current.pitch - pitchRef.current;
          const diffZoom =
            typeof targetCameraRef.current.zoom === 'number'
              ? targetCameraRef.current.zoom - zoomRef.current
              : 0;
          if (Math.abs(diffYaw) < 0.25 && Math.abs(diffPitch) < 0.25 && Math.abs(diffZoom) < 0.02) {
            targetCameraRef.current = null;
          } else {
            const nextYaw = (yawRef.current + diffYaw * 0.14 + 360) % 360;
            const nextPitch = pitchRef.current + diffPitch * 0.14;
            yawRef.current = nextYaw;
            pitchRef.current = nextPitch;
            setYaw(nextYaw);
            setPitch(nextPitch);
            if (typeof targetCameraRef.current.zoom === 'number') {
              const nextZoom = zoomRef.current + diffZoom * 0.16;
              zoomRef.current = nextZoom;
              setZoomLevel(nextZoom);
            }
          }
        } else if (isPlayingRef.current && autoRotateRef.current && !isDraggingRef.current) {
          // Smooth active 360° video tour motion when playing
          const nextYaw = (yawRef.current + 12 * speedRef.current * dt) % 360;
          yawRef.current = nextYaw;
          setYaw(nextYaw);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const hasVideo = Boolean(
            videoRef.current &&
              listing.reelVideoUrl &&
              videoRef.current.readyState >= 2 &&
              videoRef.current.videoWidth > 0
          );
          const source: CanvasImageSource | null = hasVideo
            ? videoRef.current
            : imageLoadedRef.current && sphereBufferRef.current
            ? sphereBufferRef.current
            : null;

          if (source) {
            const srcW =
              source instanceof HTMLVideoElement
                ? source.videoWidth || 2400
                : (source as HTMLCanvasElement).width;
            const srcH =
              source instanceof HTMLVideoElement
                ? source.videoHeight || 1000
                : (source as HTMLCanvasElement).height;

            // Curved rectilinear Street-View column projection for authentic 360° spherical perspective
            const fovDeg = zoomToFov(zoomRef.current);
            const fovRad = (fovDeg * Math.PI) / 180;
            const tanHalfFov = Math.tan(fovRad * 0.5);
            const canvasAspect = canvas.width / Math.max(1, canvas.height);

            const numStrips = Math.min(200, Math.max(80, Math.floor(canvas.width / 5)));
            const destStripW = canvas.width / numStrips;

            const centerYaw = ((yawRef.current % 360) + 360) % 360;
            const pitchNorm = (pitchRef.current + 28) / 56; // 0..1 vertical look range

            for (let i = 0; i < numStrips; i++) {
              const ndcL = ((i / numStrips) * 2 - 1);
              const ndcR = (((i + 1) / numStrips) * 2 - 1);
              const ndcM = (ndcL + ndcR) * 0.5;

              const angL = Math.atan(ndcL * tanHalfFov);
              const angR = Math.atan(ndcR * tanHalfFov);
              const angM = (angL + angR) * 0.5;

              // Rectilinear foreshortening so vertical architectural lines stay true to Street View 3D optics
              const vFovScale = Math.min(
                0.98,
                (srcW * (fovDeg / 360) / canvasAspect / srcH) / Math.max(0.65, Math.cos(angM))
              );
              const sliceH = Math.max(8, srcH * vFovScale);
              const maxOffY = Math.max(0, srcH - sliceH);
              const sy = Math.min(maxOffY, Math.max(0, (1 - pitchNorm) * maxOffY));

              const yawL = (centerYaw + (angL * 180) / Math.PI + 360) % 360;
              const yawR = (centerYaw + (angR * 180) / Math.PI + 360) % 360;

              let sx = (yawL / 360) * srcW;
              let sw = ((yawR - yawL + 360) % 360) * (srcW / 360);
              if (sw <= 0.5) sw = 1;

              const dx = i * destStripW;
              const dw = destStripW + 0.85; // sub-pixel seam overlap

              if (sx + sw <= srcW) {
                ctx.drawImage(source, sx, sy, sw, sliceH, dx, 0, dw, canvas.height);
              } else {
                const firstW = srcW - sx;
                const firstRatio = firstW / sw;
                ctx.drawImage(source, sx, sy, firstW, sliceH, dx, 0, dw * firstRatio + 0.5, canvas.height);
                const remW = sw - firstW;
                ctx.drawImage(source, 0, sy, remW, sliceH, dx + dw * firstRatio, 0, dw * (1 - firstRatio) + 0.5, canvas.height);
              }
            }
          } else {
            const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            grad.addColorStop(0, '#141311');
            grad.addColorStop(1, '#292524');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [listing.reelVideoUrl]);

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
    targetCameraRef.current = null;
    zoomRef.current = clamped;
    setZoomLevel(clamped);
  };

  const stepZoomIn = () => applyZoom(zoomRef.current + 0.75);
  const stepZoomOut = () => applyZoom(zoomRef.current - 0.75);

  const handleDoubleClickZoom = () => {
    const nextZoom = zoomRef.current > 1.5 ? 1 : 2.5;
    targetCameraRef.current = { yaw: yawRef.current, pitch: pitchRef.current, zoom: nextZoom };
  };

  const handleScrub = (nextSec: number) => {
    setCurrentSec(nextSec);
    if (videoRef.current && listing.reelVideoUrl && videoRef.current.duration) {
      videoRef.current.currentTime =
        (nextSec / Math.max(1, listing.reelDurationSeconds)) * videoRef.current.duration;
    } else {
      // Smoothly map scrub position across full 360° room walkthrough when using dynamic 360° reel imagery
      const scrubYaw = ((nextSec / Math.max(1, listing.reelDurationSeconds)) * 360 + (listing.facilities[0]?.yaw ?? 35)) % 360;
      yawRef.current = scrubYaw;
      setYaw(scrubYaw);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    targetCameraRef.current = null;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartZoomRef.current = zoomRef.current;
      setIsDragging(false);
    } else if (activePointersRef.current.size === 1) {
      setIsDragging(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        yaw: yawRef.current,
        pitch: pitchRef.current,
      };
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        const scale = dist / pinchStartDistRef.current;
        applyZoom(pinchStartZoomRef.current * scale);
      }
      return;
    }

    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const fov = zoomToFov(zoomRef.current);
    const sensitivity = fov / 500;
    const nextYaw = (dragStartRef.current.yaw - dx * sensitivity + 360) % 360;
    const nextPitch = Math.max(-26, Math.min(26, dragStartRef.current.pitch + dy * (sensitivity * 0.6)));
    yawRef.current = nextYaw;
    pitchRef.current = nextPitch;
    setYaw(nextYaw);
    setPitch(nextPitch);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.35 : -0.35;
    applyZoom(fovToZoom(zoomToFov(zoomRef.current)) + step);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}?listing=${listing.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2000);
  };

  const cycleSpeed = () => {
    setPlaybackSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  // ONLY Pin Number + Title projected onto the 360° video (NO description text)
  const currentFov = zoomToFov(zoomLevel);
  const projectedPins = listing.facilities
    .map((pin) => {
      const centerYaw = ((yaw % 360) + 360) % 360;
      const halfFov = currentFov / 2;
      const deltaYaw = ((pin.yaw - centerYaw + 540) % 360) - 180;
      const visible = Math.abs(deltaYaw) <= halfFov + 8;
      const xPct = 50 + (deltaYaw / currentFov) * 100;
      const clampedPinPitch = Math.max(-22, Math.min(22, pin.pitch));
      const deltaPitch = clampedPinPitch - pitch;
      const yPct = 50 - (deltaPitch / (currentFov * 0.55)) * 100;
      return {
        pin,
        visible,
        xPct: Math.max(8, Math.min(88, xPct)),
        yPct: Math.max(18, Math.min(72, yPct)),
      };
    })
    .filter((p) => p.visible);

  const progressPct = (currentSec / Math.max(1, listing.reelDurationSeconds)) * 100;

  return (
    <div
      ref={containerRef}
      className="relative w-full bg-stone-950 rounded-xl overflow-hidden border border-stone-800 select-none"
    >
      {/* Hidden video element if developer supplied an equirectangular 360° MP4/WebM URL */}
      {listing.reelVideoUrl && (
        <video
          ref={videoRef}
          src={listing.reelVideoUrl}
          loop
          muted
          playsInline
          autoPlay={isPlaying}
          className="hidden"
        />
      )}

      {/* 360° Interactive Video Viewport */}
      <div className="relative w-full h-[460px] sm:h-[520px] lg:h-[580px]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheelZoom}
          onDoubleClick={handleDoubleClickZoom}
          className={`w-full h-full block touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        />

        {mediaError && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-900/90 text-stone-300 text-sm">
            Unable to load 360° stream.
          </div>
        )}

        {/* Icon-Only Top Drag & 360° Compass Badge (no instructional text) */}
        <div className="absolute top-4 left-4 flex items-center gap-2 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              targetCameraRef.current = { yaw: listing.facilities[0]?.yaw ?? 35, pitch: 0, zoom: 1 };
            }}
            aria-label="Reset 360 view"
            className="pointer-events-auto flex items-center gap-2 bg-stone-950/80 backdrop-blur-md text-white px-3 py-2 rounded-lg border border-white/20 hover:bg-emerald-800/80 transition-colors"
          >
            <Compass
              className="w-4 h-4 text-emerald-400 transition-transform duration-150"
              style={{ transform: `rotate(${-yaw}deg)` }}
            />
            <span className="font-mono text-xs font-bold tabular-nums">360°</span>
            <Hand className="w-4 h-4 text-stone-200" />
          </button>
        </div>

        {/* ONLY Pin Number + Title in Video — NO pin descriptions anywhere inside video */}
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
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-transform duration-150 shadow-lg ${
                isSelected
                  ? 'bg-emerald-700 text-white border-white scale-105'
                  : 'bg-stone-950/80 text-white border-white/30 hover:bg-emerald-700 hover:border-white'
              }`}
              aria-label={`Pin ${pin.pinNumber} ${pin.title}`}
            >
              <span className="w-5 h-5 rounded bg-white text-stone-950 font-mono font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                {pin.pinNumber}
              </span>
              <span className="max-w-[160px] truncate whitespace-nowrap">{pin.title}</span>
            </button>
          );
        })}

        {/* Right Vertical Social Action Rail */}
        <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleLike}
            className="flex flex-col items-center gap-1 group"
            aria-label="Like 360 video"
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
            aria-label="Comments"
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
            aria-label="Rating"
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
            aria-label="Save property"
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                isSaved
                  ? 'bg-emerald-700 border-emerald-500 text-white'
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
            aria-label="Share"
          >
            <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 text-white group-hover:bg-black/85 flex items-center justify-center transition-colors">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] text-white drop-shadow">{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        {/* Bottom Timeline & Playback Controls */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent pt-8 pb-3.5 px-4 z-20">
          <div className="relative mb-3 flex items-center">
            <input
              type="range"
              min={0}
              max={listing.reelDurationSeconds}
              value={currentSec}
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="360 video timeline"
              className="w-full h-1.5 bg-white/25 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div
              className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-emerald-500 rounded-l-lg"
              style={{ width: `${Math.min(100, progressPct)}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-white text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause 360 video' : 'Play 360 video'}
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              <span className="font-mono tabular-nums text-stone-200">
                {formatTimecode(currentSec)} / {formatTimecode(listing.reelDurationSeconds)}
              </span>

              <button
                type="button"
                onClick={() => setAutoRotate((a) => !a)}
                aria-label="Toggle auto 360 rotation"
                className={`flex items-center gap-1 px-2.5 h-9 rounded-lg border transition-colors ${
                  autoRotate
                    ? 'bg-emerald-700/85 border-emerald-400 text-white'
                    : 'bg-white/10 border-white/20 text-stone-300'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="font-mono text-xs">360°</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={stepZoomOut}
                disabled={zoomLevel <= 1}
                aria-label="Zoom out"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 transition-colors flex items-center justify-center"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={stepZoomIn}
                disabled={zoomLevel >= 4}
                aria-label="Zoom in"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 transition-colors flex items-center justify-center"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={cycleSpeed}
                aria-label="Playback speed"
                className="px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 font-mono tabular-nums transition-colors"
              >
                {playbackSpeed}x
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 transition-colors flex items-center justify-center"
                aria-label="Fullscreen"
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
