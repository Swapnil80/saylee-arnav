import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { ArrowLeft, Copy, Download, Printer } from 'lucide-react';
import { BRANDING } from '../lib/branding';

interface QrPageProps {
  onBack: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

const DEFAULT_WEDDING_DATE = '26th & 27th December 2026';

export function QrPage({ onBack, onNotify }: QrPageProps) {
  const defaultUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://saylee-arnav-wedding.netlify.app';
  const [url, setUrl] = useState(defaultUrl);
  const [eventDate, setEventDate] = useState(DEFAULT_WEDDING_DATE);
  const [headline, setHeadline] = useState('Scan to share your photos with us!');
  const [note, setNote] = useState(
    'Capture every laugh, dance & candid moment — no app or login needed.'
  );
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

  const handleDownloadCard = async () => {
    const qrCanvas = qrCanvasRef.current;
    if (!qrCanvas) return;

    // Render high-res 1500x2000 (3:4) printable PNG matching /qr-template.jpg
    const W = 1500;
    const H = 2000;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Draw floral watercolor template background
    try {
      const templateImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = '/qr-template.jpg';
      });
      ctx.drawImage(templateImg, 0, 0, W, H);
    } catch {
      ctx.fillStyle = '#FBF1E3';
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Soft feathered warm-parchment overlay over the center text/QR region (covers static text & URL cleanly)
    ctx.save();
    const grad = ctx.createRadialGradient(W / 2, H * 0.50, 290, W / 2, H * 0.50, 790);
    grad.addColorStop(0, 'rgba(251, 241, 227, 0.99)');
    grad.addColorStop(0.78, 'rgba(251, 241, 227, 0.98)');
    grad.addColorStop(1, 'rgba(251, 241, 227, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(W * 0.12, H * 0.11, W * 0.76, H * 0.82);

    // Extra clean solid-soft rectangle directly behind static text, note & URL
    ctx.fillStyle = 'rgba(251, 241, 227, 0.98)';
    ctx.beginPath();
    ctx.roundRect(W * 0.16, H * 0.125, W * 0.68, H * 0.785, 44);
    ctx.fill();
    ctx.restore();

    // 3. Event Date
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6E563B';
    ctx.font = '500 32px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(eventDate.toUpperCase(), W / 2, 415);

    // 4. Couple Names in golden calligraphy script
    ctx.fillStyle = '#B3843E';
    ctx.font = '400 132px "Great Vibes", "Cormorant Garamond", Georgia, cursive';
    ctx.fillText(BRANDING.coupleNames, W / 2, 555);

    // 5. Headline
    ctx.fillStyle = '#3E3024';
    ctx.font = 'italic 500 46px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(headline, W / 2, 650);

    // 6. Crisp white square QR card with subtle shadow
    const qrSize = 660;
    const pad = 44;
    const qrX = (W - qrSize) / 2;
    const qrY = 720;

    ctx.save();
    ctx.shadowColor = 'rgba(62, 48, 36, 0.14)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qrX - pad, qrY - pad, qrSize + pad * 2, qrSize + pad * 2);
    ctx.restore();

    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // 7. Helper Note
    ctx.fillStyle = '#4D3E30';
    ctx.font = '400 34px "DM Sans", sans-serif';
    const words = note.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const test = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(test).width > 940) {
        lines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = test;
      }
    }
    if (currentLine) lines.push(currentLine);
    lines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, W / 2, 1525 + idx * 46);
    });

    // 8. Live URL
    ctx.fillStyle = '#4D3E30';
    ctx.font = '500 28px "DM Sans", sans-serif';
    ctx.fillText(validUrl.replace(/^https?:\/\//, ''), W / 2, 1695);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${BRANDING.coupleNames.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr-card.png`;
    link.click();
    onNotify('Printable floral QR table card downloaded!', 'success');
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
          {/* Printable Floral Watercolor Table Card Preview */}
          <div className="flex justify-center">
            <div className="print-card relative aspect-[3/4] w-full max-w-[460px] overflow-hidden rounded-2xl bg-[#FBF1E3] shadow-editorial">
              <img
                src="/qr-template.jpg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />

              {/* Soft parchment mask covering static sample center (including note & bottom URL) while preserving border & floral corners */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[14%] top-[11.5%] bottom-[7.5%] rounded-3xl bg-[#FBF1E3]/95 blur-[6px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[16%] top-[12.5%] bottom-[8.5%] rounded-3xl bg-[#FBF1E3]/98"
              />

              {/* Live Editable Content */}
              <div className="relative z-10 flex h-full flex-col items-center justify-center px-[18%] pt-[16%] pb-[13%] text-center">
                <p className="font-editorial text-[11px] font-medium uppercase tracking-[0.2em] text-[#6E563B] sm:text-xs">
                  {eventDate}
                </p>

                <h1 className="font-script mt-1.5 text-[2.45rem] leading-tight text-[#B3843E] sm:text-[2.85rem]">
                  {BRANDING.coupleNames}
                </h1>

                <p className="mt-1 font-editorial text-base italic text-[#3E3024] sm:text-lg">
                  {headline}
                </p>

                <div className="mt-4 inline-flex items-center justify-center bg-white p-3 shadow-[0_8px_24px_rgba(62,48,36,0.14)] sm:p-3.5">
                  <QRCodeCanvas
                    ref={qrCanvasRef}
                    value={validUrl}
                    size={196}
                    level="H"
                    fgColor="#111111"
                    bgColor="#FFFFFF"
                    includeMargin={false}
                  />
                </div>

                <p className="mt-4 max-w-[240px] text-[11px] leading-relaxed text-[#4D3E30] sm:text-xs">
                  {note}
                </p>

                <p className="mt-2.5 max-w-full truncate text-[10px] font-medium tracking-wide text-[#4D3E30] sm:text-[11px]">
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
                    placeholder="https://saylee-arnav-wedding.netlify.app"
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
                  htmlFor="qr-date-input"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-[0.14em] text-taupe"
                >
                  Wedding Date
                </label>
                <input
                  id="qr-date-input"
                  type="text"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="h-11 w-full rounded-xl border border-sand bg-ivory px-3.5 text-sm text-charcoal focus:border-champagne focus:outline-none"
                />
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
                onClick={() => void handleDownloadCard()}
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
