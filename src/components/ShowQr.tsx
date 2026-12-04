import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, QrCode } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface ShowQrProps {
  value: string;
  buttonLabel?: string;
  title?: string;
  subtitle?: string;
  size?: number;
  onCopy?: () => void;
  className?: string;
}

export function ShowQr({
  value,
  buttonLabel = "Show QR Code",
  title = "Scan to Join Queue",
  subtitle,
  size = 200,
  onCopy,
  className,
}: ShowQrProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopy?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-border bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors",
          className
        )}
      >
        <QrCode className="w-4 h-4 text-primary" />
        <span>{buttonLabel}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl border-border bg-card text-foreground p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-center gap-2 text-base font-bold text-foreground">
              <QrCode className="w-4 h-4 text-primary" />
              <span>{title}</span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4 pt-1">
            {subtitle && (
              <p className="text-sm text-muted-foreground text-center">{subtitle}</p>
            )}

            <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
              <QRCodeSVG
                value={value}
                size={size}
                bgColor="#ffffff"
                fgColor="#0f172a"
                level="M"
              />
            </div>

            <p className="w-full rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground break-all text-center">
              {value}
            </p>

            <button
              type="button"
              onClick={handleCopy}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default ShowQr;
