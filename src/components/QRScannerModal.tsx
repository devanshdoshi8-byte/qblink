import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ImagePlus, Loader2, QrCode, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface QRScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (rawValue: string) => void;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Extracts an in-app Qblink route from a scanned QR payload (URL, relative path, or queue UUID).
 * Returns null if the QR code does not point to a Qblink queue/pickup/display route.
 */
export function parseScannedQueueTarget(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (UUID_RE.test(trimmed)) {
    return `/join/${trimmed}`;
  }

  if (/^\/(join|pickup|display)\//i.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    if (/^\/(join|pickup|display)\//i.test(url.pathname)) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    // Not a full URL
  }

  return null;
}

export default function QRScannerModal({ open, onOpenChange, onDetected }: QRScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState("");
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleSuccess = useCallback(
    (value: string) => {
      stopCamera();
      onDetected(value);
      onOpenChange(false);
    },
    [onDetected, onOpenChange, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError(null);
      setDecodeError(null);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastScanAt = 0;

    const start = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access is unavailable in this browser. Upload a QR image or paste the link below.");
        return;
      }

      setStarting(true);
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setStarting(false);

        const tick = (now: number) => {
          if (cancelled) return;
          if (now - lastScanAt >= 120) {
            lastScanAt = now;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              const ctx = c.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: "dontInvert",
                });
                if (code?.data) {
                  handleSuccess(code.data);
                  return;
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setStarting(false);
          setCameraError("Camera permission was denied or no camera was found. You can upload a QR image or paste the link below.");
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [open, stopCamera, handleSuccess]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDecodeError(null);

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          setDecodeError("Could not read image.");
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height);
        if (code?.data) {
          handleSuccess(code.data);
        } else {
          setDecodeError("No QR code found in that image. Try a clearer photo.");
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setDecodeError("Could not load that image.");
    };
    img.src = url;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualValue.trim()) return;
    handleSuccess(manualValue.trim());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <QrCode className="w-4 h-4 text-primary" />
            Scan Queue QR Code
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-muted/60 flex items-center justify-center">
            {cameraError ? (
              <div className="p-5 text-center space-y-2">
                <Camera className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-xs text-muted-foreground leading-relaxed">{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                {starting && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/70 backdrop-blur-sm">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    <span className="text-xs font-medium text-muted-foreground">Starting camera…</span>
                  </div>
                )}
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {decodeError && (
            <p className="text-xs text-destructive font-medium text-center">{decodeError}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
            >
              <ImagePlus className="w-4 h-4 text-primary" />
              Upload QR Image
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1 border-t border-border">
            <input
              type="text"
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
              placeholder="Or paste queue link / ID…"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              type="submit"
              disabled={!manualValue.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              Open
            </button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
