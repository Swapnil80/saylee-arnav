import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { ArrowLeft, Copy, Download, Printer } from 'lucide-react';
import { BRANDING } from '../lib/branding';

interface QrPageProps {
  onBack: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

export function QrPage({ onBack, onNotify }: QrPageProps) {
  const defaultUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-site.netlify.app';
  const [url, setUrl] = useState(defaultUrl);
  const [headline, setHeadline] = useState('Scan to share your photos with us!');
  const [note, setNote] = useState('Capture every laugh, dance & candid moment — no app or login needed.');
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const validUrl = url.trim() || defaultUrl;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(validUrl);
      onNotify('Album URL copied to clipboard.', 'success');
    } catch {
      onNotify('Could not copy URL automatically.', 'warning');
    }
  };

  const handleDownloadCard = () => {
    const qrCanvas = qrCanvasRef.current;
    if (!qrCanvas) return;

    // Render a crisp 1500x2100 printable 5x7" wedding table card PNG
    const W = 1500;
    const H = 2100;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background ivory
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, W, H);

    // Outer delicate gold frame
    ctx.strokeStyle = '#C8A97E';
    ctx.lineWidth = 6;
    ctx.strokeRect(72, 72, W - 144, H - 144);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E8E1D6';
    ctx.strokeRect(96, 96, W - 192, H - 192);

    // Inner white panel
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(150, 180, W - 300, H - 360);

    // Couple date label
    ctx.textAlign = 'center';
    ctx.fillStyle = '#A68657';
    ctx.font = '500 32px "DM Sans", sans-serif';
    ctx.fillText(BRANDING.weddingDate.toUpperCase(), W / 2, 330);

    // Couple Names
    ctx.fillStyle = '#2C2A29';
    ctx.font = '600 112px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(BRANDING.coupleNames, W / 2, 470);

    // Decorative divider
    ctx.strokeStyle = '#C8A97E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 120, 520);
    ctx.lineTo(W / 2 + 120, 520);
    ctx.stroke();

    // Headline
    ctx.fillStyle = '#2C2A29';
    ctx.font = 'italic 500 54px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(headline, W / 2, 625);

    // QR Frame
    const qrSize = 760;
    const qrX = (W - qrSize) / 2;
    const qrY = 710;
    ctx.strokeStyle = '#E8E1D6';
    ctx.lineWidth = 4;
    ctx.strokeRect(qrX - 36, qrY - 36, qrSize + 72, qrSize + 72);
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // Helper instruction
    ctx.fillStyle = '#6F6862';
    ctx.font = '400 34px "DM Sans", sans-serif';
    const words = note.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const test = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(test).width > 980) {
        lines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = test;
      }
    }
    if (currentLine) lines.push(currentLine);
    lines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, W / 2, 1615 + idx * 50);
    });

    // Display URL at bottom
    ctx.fillStyle = '#A68657';
    ctx.font = '500 28px "DM Sans", sans-serif';
    ctx.fillText(validUrl.replace(/^https?:\/\//, ''), W / 2, 1835);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${BRANDING.coupleNames.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr-card.png`;
    link.click();
    onNotify('Printable high-res QR table card downloaded!', 'success');
  };

  return (
    <div className="safe-top safe-bottom min-h-[100svh] bg-ivory px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Top bar */}
        <div className="no-print mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-sand bg-white px-4 text-sm font-medium text-charcoal transition hover:border-champagne"
          >
            <ArrowLeft className="h-4 w-4 text-champagne-dark" />
            Back to Gallery
          </button>
          <span className="text-xs font-medium uppercase tracking-[0.18em] text-taupe">
            Host QR Studio
          </span>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
          {/* Printable Wedding Table Card Preview */}
          <div className="flex justify-center">
            <div className="print-card w-full max-w-[440px] rounded-2xl border-2 border-champagne/70 bg-ivory p-4 shadow-editorial sm:p-5">
              <div className="rounded-xl border border-sand bg-white px-6 py-10 text-center sm:px-8 sm:py-12">
                <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-champagne-dark">
                  {BRANDING.weddingDate}
                </p>
                <h1 className="mt-2 font-editorial text-4xl font-semibold tracking-tight text-charcoal sm:text-[2.75rem]">
                  {BRANDING.coupleNames}
                </h1>
                <div className="mx-auto my-4 h-px w-24 bg-champagne/70" />
                <p className="font-editorial text-xl italic text-charcoal/90">{headline}</p>

                <div className="mx-auto mt-7 inline-flex rounded-2xl border border-sand bg-white p-4 shadow-soft">
                  <QRCodeCanvas
                    ref={qrCanvasRef}
                    value={validUrl}
                    size={220}
                    level="H"
                    fgColor="#2C2A29"
                    bgColor="#FFFFFF"
                    includeMargin={false}
                  />
                </div>

                <p className="mx-auto mt-6 max-w-xs text-xs leading-relaxed text-taupe">{note}</p>
                <p className="mt-4 truncate text-[11px] font-medium tracking-wide text-champagne-dark">
                  {validUrl.replace(/^https?:\/\//, '')}
                </p>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="no-print space-y-5 rounded-3xl border border-sand bg-white p-6 shadow-soft">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-charcoal">
                Table Card Settings
              </h2>
              <p className="mt-1 text-xs text-taupe">
                Point this QR code to your live Netlify domain before printing cards for guest
                tables.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="qr-url-input"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-taupe"
                >
                  Live Album URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="qr-url-input"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://your-wedding.netlify.app"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-sand bg-ivory px-3.5 text-sm text-charcoal focus:border-champagne focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy URL"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sand bg-ivory text-charcoal transition hover:border-champagne"
                  >
                    <Copy className="h-4 w-4 text-champagne-dark" />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="qr-headline-input"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-taupe"
                >
                  Card Headline
                </label>
                <input
                  id="qr-headline-input"
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="h-11 w-full rounded-xl border border-sand bg-ivory px-3.5 text-sm text-charcoal focus:border-champagne focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="qr-note-input"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-taupe"
                >
                  Guest Note
                </label>
                <textarea
                  id="qr-note-input"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-sand bg-ivory px-3.5 py-2.5 text-sm text-charcoal focus:border-champagne focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleDownloadCard}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-charcoal text-sm font-medium text-ivory shadow-soft transition hover:bg-charcoal/90"
              >
                <Download className="h-4 w-4 text-champagne" />
                Download Printable PNG (5×7")
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-sand bg-ivory text-sm font-medium text-charcoal transition hover:border-champagne"
              >
                <Printer className="h-4 w-4 text-champagne-dark" />
                Print Table Card
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

