import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Compass,
  Heart,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Share2,
  Star,
  ZoomIn,
  ZoomOut,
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

const MIN_FOV = 21; // ~4.5x crystal-clear detail zoom
const DEFAULT_FOV = 74; // 1.3x comfortable Google Street View feel
const MAX_FOV = 96; // 1.0x wide view

function fovToZoomFactor(fovDeg: number): number {
  return Number((MAX_FOV / Math.max(MIN_FOV, Math.min(MAX_FOV, fovDeg))).toFixed(1));
}

function zoomFactorToFov(zoom: number): number {
  return Math.max(MIN_FOV, Math.min(MAX_FOV, MAX_FOV / Math.max(1, Math.min(4.57, zoom))));
}

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform vec2 u_res;
  uniform float u_yaw;
  uniform float u_pitch;
  uniform float u_fov;
  uniform float u_zoom;

  const float PI = 3.14159265359;

  vec3 sampleEquirect(vec2 uv) {
    return texture2D(u_tex, vec2(fract(uv.x), clamp(uv.y, 0.002, 0.998))).rgb;
  }

  void main() {
    float aspect = u_res.x / max(1.0, u_res.y);
    float tanHalfFov = tan(radians(u_fov) * 0.5);
    vec2 ndc = v_uv * 2.0 - 1.0;

    // True Google Street View rectilinear perspective ray projection
    vec3 ray = normalize(vec3(ndc.x * aspect * tanHalfFov, ndc.y * tanHalfFov, 1.0));

    float cp = cos(u_pitch);
    float sp = sin(u_pitch);
    vec3 pitched = vec3(
      ray.x,
      ray.y * cp + ray.z * sp,
      -ray.y * sp + ray.z * cp
    );

    float cy = cos(u_yaw);
    float sy = sin(u_yaw);
    vec3 worldRay = vec3(
      pitched.x * cy + pitched.z * sy,
      pitched.y,
      -pitched.x * sy + pitched.z * cy
    );

    float lon = atan(worldRay.x, worldRay.z);
    float lat = asin(clamp(worldRay.y, -0.999, 0.999));

    float u = lon / (2.0 * PI) + 0.5;
    float v = 0.5 - (lat / PI);

    vec3 color = sampleEquirect(vec2(u, v));
    // Subtle optical unsharp clarity boost as zoom magnification increases
    if (u_zoom > 1.25) {
      vec2 eps = vec2(1.0 / 3200.0, 1.0 / 1600.0);
      vec3 blur = (
        sampleEquirect(vec2(u + eps.x, v)) +
        sampleEquirect(vec2(u - eps.x, v)) +
        sampleEquirect(vec2(u, v + eps.y)) +
        sampleEquirect(vec2(u, v - eps.y))
      ) * 0.25;
      float strength = min(0.55, (u_zoom - 1.25) * 0.17);
      color = clamp(color + (color - blur) * strength, 0.0, 1.0);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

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

  const glRef = useRef<WebGLRenderingContext | null>(null);
  const glProgramRef = useRef<WebGLProgram | null>(null);
  const glTexRef = useRef<WebGLTexture | null>(null);
  const glImageDirtyRef = useRef(false);
  const glUniformsRef = useRef<{
    res: WebGLUniformLocation | null;
    yaw: WebGLUniformLocation | null;
    pitch: WebGLUniformLocation | null;
    fov: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
  } | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [autoPan, setAutoPan] = useState(false);
  const [currentSec, setCurrentSec] = useState(18);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [fovDeg, setFovDeg] = useState<number>(DEFAULT_FOV);
  const [yaw, setYaw] = useState(listing.facilities[0]?.yaw ?? 35);
  const [pitch, setPitch] = useState(listing.facilities[0]?.pitch ?? 0);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [mediaError, setMediaError] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartFovRef = useRef<number>(DEFAULT_FOV);
  const dragStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const yawRef = useRef(yaw);
  const pitchRef = useRef(pitch);
  const fovRef = useRef(fovDeg);
  const targetCameraRef = useRef<{ yaw: number; pitch: number; fov?: number } | null>(null);

  useEffect(() => {
    yawRef.current = yaw;
  }, [yaw]);

  useEffect(() => {
    pitchRef.current = pitch;
  }, [pitch]);

  useEffect(() => {
    fovRef.current = fovDeg;
  }, [fovDeg]);

  // Reset view when switching listings
  useEffect(() => {
    setCurrentSec(12);
    const firstYaw = listing.facilities[0]?.yaw ?? 35;
    const firstPitch = Math.max(-28, Math.min(28, listing.facilities[0]?.pitch ?? 0));
    setYaw(firstYaw);
    setPitch(firstPitch);
    setFovDeg(DEFAULT_FOV);
    fovRef.current = DEFAULT_FOV;
    targetCameraRef.current = null;
    setIsPlaying(true);
  }, [listing.id]);

  // Handle external highlight seek & camera target
  useEffect(() => {
    if (externalSeekSec !== null) {
      setCurrentSec(Math.min(listing.reelDurationSeconds, Math.max(0, externalSeekSec)));
      if (videoRef.current && listing.reelVideoUrl) {
        videoRef.current.currentTime =
          externalSeekSec % Math.max(1, videoRef.current.duration || 60);
      }
    }
  }, [externalSeekSec, listing.reelDurationSeconds, listing.reelVideoUrl]);

  useEffect(() => {
    if (externalCameraTarget) {
      targetCameraRef.current = {
        yaw: externalCameraTarget.yaw,
        pitch: Math.max(-28, Math.min(28, externalCameraTarget.pitch)),
      };
    }
  }, [externalCameraTarget]);

  // Build proportion-true 360° spherical equirectangular buffer (never vertically stretched)
  useEffect(() => {
    imageLoadedRef.current = false;
    setMediaError(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = listing.panoramaImage;
    img.onload = () => {
      const natW = img.naturalWidth || 1920;
      const natH = img.naturalHeight || 1080;
      // Equirectangular 2:1 sphere buffer at high clarity (up to 4096x2048)
      const targetW = Math.min(4096, Math.max(2048, natW * 2));
      const targetH = Math.round(targetW / 2);
      const halfW = targetW / 2;

      // Preserve natural aspect ratio of photography across the equatorial band
      const naturalBandH = Math.min(targetH, Math.round(halfW * (natH / natW)));
      const bandTopY = Math.round((targetH - naturalBandH) / 2);

      const offscreen = document.createElement('canvas');
      offscreen.width = targetW;
      offscreen.height = targetH;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Soft top zenith & bottom nadir continuation if bandTopY > 0
        if (bandTopY > 0) {
          const zenithGrad = ctx.createLinearGradient(0, 0, 0, bandTopY);
          zenithGrad.addColorStop(0, '#1c1917');
          zenithGrad.addColorStop(1, '#292524');
          ctx.fillStyle = zenithGrad;
          ctx.fillRect(0, 0, targetW, bandTopY + 4);

          const nadirGrad = ctx.createLinearGradient(0, bandTopY + naturalBandH, 0, targetH);
          nadirGrad.addColorStop(0, '#292524');
          nadirGrad.addColorStop(1, '#141311');
          ctx.fillStyle = nadirGrad;
          ctx.fillRect(0, bandTopY + naturalBandH - 4, targetW, targetH - (bandTopY + naturalBandH) + 4);
        }

        // Draw primary half & seamless horizontal mirror across 0°/360° boundary
        ctx.drawImage(img, 0, bandTopY, halfW, naturalBandH);
        ctx.save();
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, bandTopY, halfW, naturalBandH);
        ctx.restore();
      }
      tiledBufferRef.current = offscreen;
      imageLoadedRef.current = true;
      glImageDirtyRef.current = true;
    };
    img.onerror = () => {
      setMediaError(true);
    };
  }, [listing.panoramaImage]);

  // Playback timer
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

  // Initialize WebGL rectilinear 360° sphere renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      glRef.current = null;
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      glRef.current = null;
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      glRef.current = null;
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      glRef.current = null;
      return;
    }

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    glRef.current = gl;
    glProgramRef.current = prog;
    glTexRef.current = tex;
    glUniformsRef.current = {
      res: gl.getUniformLocation(prog, 'u_res'),
      yaw: gl.getUniformLocation(prog, 'u_yaw'),
      pitch: gl.getUniformLocation(prog, 'u_pitch'),
      fov: gl.getUniformLocation(prog, 'u_fov'),
      zoom: gl.getUniformLocation(prog, 'u_zoom'),
    };
    glImageDirtyRef.current = true;
  }, []);

  // Main 60fps render loop
  useEffect(() => {
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const targetW = Math.max(320, Math.floor(rect.width * dpr));
        const targetH = Math.max(240, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        if (targetCameraRef.current) {
          const diffYaw = ((targetCameraRef.current.yaw - yawRef.current + 540) % 360) - 180;
          const diffPitch = targetCameraRef.current.pitch - pitchRef.current;
          const diffFov =
            typeof targetCameraRef.current.fov === 'number'
              ? targetCameraRef.current.fov - fovRef.current
              : 0;
          if (Math.abs(diffYaw) < 0.35 && Math.abs(diffPitch) < 0.35 && Math.abs(diffFov) < 0.35) {
            targetCameraRef.current = null;
          } else {
            const nextYaw = (yawRef.current + diffYaw * 0.14 + 360) % 360;
            const nextPitch = pitchRef.current + diffPitch * 0.14;
            yawRef.current = nextYaw;
            pitchRef.current = nextPitch;
            setYaw(nextYaw);
            setPitch(nextPitch);
            if (typeof targetCameraRef.current.fov === 'number') {
              const nextFov = fovRef.current + diffFov * 0.14;
              fovRef.current = nextFov;
              setFovDeg(nextFov);
            }
          }
        } else if (isPlaying && autoPan && !isDragging) {
          const nextYaw = (yawRef.current + 0.08 * playbackSpeed) % 360;
          yawRef.current = nextYaw;
          setYaw(nextYaw);
        }

        const hasVideo = Boolean(
          videoRef.current && listing.reelVideoUrl && videoRef.current.readyState >= 2
        );
        const activeSource: CanvasImageSource | null = hasVideo
          ? videoRef.current
          : imageLoadedRef.current && tiledBufferRef.current
          ? tiledBufferRef.current
          : null;

        const gl = glRef.current;
        if (gl && glProgramRef.current && glTexRef.current && glUniformsRef.current && activeSource) {
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.useProgram(glProgramRef.current);
          gl.bindTexture(gl.TEXTURE_2D, glTexRef.current);

          if (hasVideo || glImageDirtyRef.current) {
            try {
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, activeSource);
              glImageDirtyRef.current = false;
            } catch {
              // ignore transient cross-origin frame states
            }
          }

          gl.uniform2f(glUniformsRef.current.res, canvas.width, canvas.height);
          gl.uniform1f(glUniformsRef.current.yaw, (yawRef.current * Math.PI) / 180);
          gl.uniform1f(glUniformsRef.current.pitch, (pitchRef.current * Math.PI) / 180);
          gl.uniform1f(glUniformsRef.current.fov, fovRef.current);
          gl.uniform1f(glUniformsRef.current.zoom, fovToZoomFactor(fovRef.current));
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        } else {
          // Canvas 2D rectilinear fallback if WebGL is unavailable
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (activeSource) {
              const srcW =
                activeSource instanceof HTMLVideoElement
                  ? activeSource.videoWidth || 2048
                  : (activeSource as HTMLCanvasElement).width;
              const srcH =
                activeSource instanceof HTMLVideoElement
                  ? activeSource.videoHeight || 1024
                  : (activeSource as HTMLCanvasElement).height;

              const fovFraction = fovRef.current / 360;
              const viewSrcW = srcW * fovFraction;
              const aspect = canvas.width / canvas.height;
              const viewSrcH = Math.min(srcH, viewSrcW / aspect);

              const normYaw = ((yawRef.current % 360) + 360) % 360;
              const startX = (normYaw / 360) * srcW;
              const pitchNorm = (pitchRef.current + 36) / 72;
              const maxOffsetY = Math.max(0, srcH - viewSrcH);
              const startY = Math.min(maxOffsetY, Math.max(0, (1 - pitchNorm) * maxOffsetY));

              if (startX + viewSrcW <= srcW) {
                ctx.drawImage(
                  activeSource,
                  startX,
                  startY,
                  viewSrcW,
                  viewSrcH,
                  0,
                  0,
                  canvas.width,
                  canvas.height
                );
              } else {
                const firstW = srcW - startX;
                const secondW = viewSrcW - firstW;
                const firstDestW = (firstW / viewSrcW) * canvas.width;
                ctx.drawImage(
                  activeSource,
                  startX,
                  startY,
                  firstW,
                  viewSrcH,
                  0,
                  0,
                  firstDestW,
                  canvas.height
                );
                ctx.drawImage(
                  activeSource,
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
              const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
              grad.addColorStop(0, '#141311');
              grad.addColorStop(1, '#292524');
              ctx.fillStyle = grad;
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, autoPan, isDragging, playbackSpeed, listing.reelVideoUrl]);

  const applyFov = (nextFov: number) => {
    const clamped = Math.max(MIN_FOV, Math.min(MAX_FOV, nextFov));
    targetCameraRef.current = null;
    fovRef.current = clamped;
    setFovDeg(clamped);
  };

  const stepZoomIn = () => applyFov(fovRef.current - 12);
  const stepZoomOut = () => applyFov(fovRef.current + 12);
  const resetView = () => {
    const firstYaw = listing.facilities[0]?.yaw ?? 35;
    targetCameraRef.current = { yaw: firstYaw, pitch: 0, fov: DEFAULT_FOV };
  };

  const nudgeLook = (dYaw: number, dPitch: number) => {
    targetCameraRef.current = {
      yaw: (yawRef.current + dYaw + 360) % 360,
      pitch: Math.max(-34, Math.min(34, pitchRef.current + dPitch)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    targetCameraRef.current = null;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartFovRef.current = fovRef.current;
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
      // ignore if capture fails
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        const scale = pinchStartDistRef.current / dist;
        applyFov(pinchStartFovRef.current * scale);
      }
      return;
    }

    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = fovRef.current / 520;
    const nextYaw = (dragStartRef.current.yaw - dx * sensitivity + 360) % 360;
    const nextPitch = Math.max(-34, Math.min(34, dragStartRef.current.pitch + dy * (sensitivity * 0.65)));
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
    const delta = Math.sign(e.deltaY) * 6;
    applyFov(fovRef.current + delta);
  };

  const handleDoubleClickZoom = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const relY = 0.5 - (e.clientY - rect.top) / Math.max(1, rect.height);
    const targetYaw = (yawRef.current + relX * fovRef.current + 360) % 360;
    const targetPitch = Math.max(-34, Math.min(34, pitchRef.current + relY * fovRef.current * 0.6));
    const nextFov = fovRef.current > 36 ? Math.max(MIN_FOV, fovRef.current - 18) : DEFAULT_FOV;
    targetCameraRef.current = { yaw: targetYaw, pitch: targetPitch, fov: nextFov };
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

  // Compute screen positions for compact [Pin No + Title] markers ONLY (zero description box inside video)
  const projectedPins = listing.facilities
    .map((pin) => {
      const centerYaw = ((yaw % 360) + 360) % 360;
      const halfFov = fovDeg / 2;
      const deltaYaw = ((pin.yaw - centerYaw + 540) % 360) - 180;
      const visible = Math.abs(deltaYaw) <= halfFov + 8;
      const xPct = 50 + (deltaYaw / fovDeg) * 100;
      const clampedPinPitch = Math.max(-24, Math.min(24, pin.pitch));
      const deltaPitch = clampedPinPitch - pitch;
      const yPct = 50 - (deltaPitch / (fovDeg * 0.56)) * 100;
      return {
        pin,
        visible,
        xPct: Math.max(8, Math.min(88, xPct)),
        yPct: Math.max(18, Math.min(70, yPct)),
      };
    })
    .filter((p) => p.visible);

  const zoomFactor = fovToZoomFactor(fovDeg);
  const progressPct = (currentSec / Math.max(1, listing.reelDurationSeconds)) * 100;

  return (
    <div
      ref={containerRef}
      className="relative w-full bg-stone-950 rounded-xl overflow-hidden border border-stone-800 select-none"
    >
      {/* Hidden video element when developer supplied an equirectangular 360° video URL */}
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

      {/* Google-Maps-Style 360° View Viewport */}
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
            Unable to render 360° view stream for {listing.title}.
          </div>
        )}

        {/* Top Contrast Scrim & Google-Maps-style 360° HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
        <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 bg-stone-950/75 backdrop-blur-md text-white px-3.5 py-2 rounded-lg border border-white/15">
            <button
              type="button"
              onClick={resetView}
              title="Reset 360° heading & 1x zoom"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-emerald-700/80 flex items-center justify-center transition-colors shrink-0"
              aria-label="Reset 360 compass heading"
            >
              <Compass
                className="w-4 h-4 text-emerald-400 transition-transform duration-150"
                style={{ transform: `rotate(${-yaw}deg)` }}
              />
            </button>
            <div className="text-xs leading-tight">
              <div className="font-semibold tracking-tight flex items-center gap-2">
                <span>Google-Style 360° View</span>
                <span className="font-mono text-[11px] bg-emerald-700/85 px-1.5 py-0.5 rounded text-white tabular-nums">
                  {zoomFactor.toFixed(1)}x Zoom
                </span>
              </div>
              <div className="text-stone-300 font-mono tabular-nums text-[11px]">
                Drag to look 360° · Scroll, Pinch or +/− to Zoom clearly · {Math.round(yaw)}°
              </div>
            </div>
          </div>

          <div className="pointer-events-auto hidden sm:flex items-center gap-2 bg-stone-950/75 backdrop-blur-md text-white px-3 py-1.5 rounded-lg border border-white/15 text-xs font-mono tabular-nums">
            <span>{listing.streetAddress || listing.city}</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimecode(listing.reelDurationSeconds)}</span>
          </div>
        </div>

        {/* ONLY Pin Number + Title displayed in video — NO pin descriptions in video */}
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
              <span className="max-w-[150px] truncate whitespace-nowrap">{pin.title}</span>
            </button>
          );
        })}

        {/* Google-Maps-Style Directional Navigation Pad & Dedicated Clear Zoom Stack */}
        <div className="absolute left-4 bottom-24 z-20 flex flex-col gap-2.5">
          {/* Interactive Look-Around D-Pad */}
          <div className="bg-stone-950/80 backdrop-blur-md border border-white/20 rounded-xl p-1.5 grid grid-cols-3 gap-0.5 w-[108px] text-white shadow-lg">
            <div />
            <button
              type="button"
              onClick={() => nudgeLook(0, 14)}
              aria-label="Look up in 360 view"
              className="h-8 rounded-md hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => nudgeLook(-28, 0)}
              aria-label="Rotate left in 360 view"
              className="h-8 rounded-md hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset 360 view"
              title="Reset center & 1x zoom"
              className="h-8 rounded-md bg-emerald-700/85 hover:bg-emerald-600 flex items-center justify-center transition-colors text-[10px] font-mono font-bold"
            >
              360°
            </button>
            <button
              type="button"
              onClick={() => nudgeLook(28, 0)}
              aria-label="Rotate right in 360 view"
              className="h-8 rounded-md hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => nudgeLook(0, -14)}
              aria-label="Look down in 360 view"
              className="h-8 rounded-md hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <div />
          </div>

          {/* Crisp Google-Maps Zoom Bar (+ / Slider / - / 1x) */}
          <div className="bg-stone-950/85 backdrop-blur-md border border-white/20 rounded-xl px-2.5 py-2 flex items-center gap-2 text-white shadow-lg">
            <button
              type="button"
              onClick={stepZoomOut}
              disabled={fovDeg >= MAX_FOV - 1}
              aria-label="Zoom out"
              title="Zoom out (-)"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <div className="flex flex-col items-center gap-1 min-w-[84px]">
              <input
                type="range"
                min={1}
                max={4.5}
                step={0.1}
                value={zoomFactor}
                onChange={(e) => applyFov(zoomFactorToFov(Number(e.target.value)))}
                aria-label="360 view optical zoom slider"
                className="w-20 h-1.5 accent-emerald-500 cursor-pointer"
              />
              <span className="text-[10px] font-mono text-emerald-300 tabular-nums">
                {zoomFactor.toFixed(1)}x Clear Zoom
              </span>
            </div>
            <button
              type="button"
              onClick={stepZoomIn}
              disabled={fovDeg <= MIN_FOV + 1}
              aria-label="Zoom in clearly"
              title="Zoom in (+)"
              className="w-9 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 flex items-center justify-center transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {zoomFactor > 1.2 && (
              <button
                type="button"
                onClick={resetView}
                aria-label="Reset zoom to 1x"
                title="Reset 1x"
                className="h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>1x</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Vertical Action Rail */}
        <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onToggleLike}
            className="flex flex-col items-center gap-1 group"
            aria-label="Like 360 tour"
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
            aria-label="View tour comments"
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
            aria-label="Share 360 tour link"
          >
            <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 text-white group-hover:bg-black/85 flex items-center justify-center transition-colors">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] text-white drop-shadow">{copiedShare ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        {/* Clean Bottom Scrubber & Playback Controls */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent pt-8 pb-3.5 px-4 z-20">
          <div className="relative mb-3 flex items-center">
            <input
              type="range"
              min={0}
              max={listing.reelDurationSeconds}
              value={currentSec}
              onChange={(e) => setCurrentSec(Number(e.target.value))}
              aria-label="360 view timeline"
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
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors font-medium whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <span className="font-mono tabular-nums text-stone-200">
                {formatTimecode(currentSec)} / {formatTimecode(listing.reelDurationSeconds)}
              </span>

              <button
                type="button"
                onClick={() => setAutoPan((a) => !a)}
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                  autoPan
                    ? 'bg-emerald-700/80 border-emerald-400 text-white'
                    : 'bg-white/10 border-white/20 text-stone-300'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Auto-Rotate 360°</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cycleSpeed}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono tabular-nums transition-colors whitespace-nowrap"
              >
                {playbackSpeed}x Speed
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                aria-label="Toggle fullscreen 360 view"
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
