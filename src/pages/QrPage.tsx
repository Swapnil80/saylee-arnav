import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { ArrowLeft, Copy, Download, Printer } from 'lucide-react';
import { BRANDING } from '../lib/branding';

interface QrPageProps {
  onBack: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error' | 'warning') => void;
}

const DEFAULT_WEDDING_DATE = '26th & 27th December 2026';

/**
 * Draws a stylized 6-petal lily bloom with golden-amber stamens onto a 2D canvas context.
 */
function drawCanvasLily(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  rotationDeg: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  // 6 pointed lily petals
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-11, -18, -9, -38, 0, -48);
    ctx.bezierCurveTo(9, -38, 11, -18, 0, 0);
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#FBF4F2';
    ctx.fill();
    ctx.strokeStyle = '#DEC2BD';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Soft blush throat stripe
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -24);
    ctx.strokeStyle = '#DFAAA3';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // Delicate stamens
  for (let i = 0; i < 5; i += 1) {
    const angle = (-40 + i * 20) * (Math.PI / 180);
    const ex = Math.sin(angle) * 20;
    const ey = -Math.cos(angle) * 20;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = '#9EB298';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#C8A97E';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#E8D5B7';
  ctx.fill();
  ctx.restore();
}

/**
 * Draws eucalyptus sprig & blush blooms onto the 5x7" printable PNG canvas.
 */
function drawCanvasFloralCorner(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  flipped: boolean
) {
  ctx.save();
  if (flipped) {
    ctx.translate(W, H);
    ctx.rotate(Math.PI);
  }

  // Stem
  ctx.beginPath();
  ctx.moveTo(95, 430);
  ctx.quadraticCurveTo(190, 240, 405, 115);
  ctx.strokeStyle = '#6E7F6B';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Eucalyptus leaves
  const leaves: Array<[number, number, number, number, number, string]> = [
    [182, 300, 44, 21, -35, '#A8B8A2'],
    [275, 222, 48, 22, -24, '#8FA389'],
    [245, 322, 40, 19, 16, '#B9C7B4'],
    [340, 165, 38, 18, -14, '#A8B8A2'],
  ];
  for (const [lx, ly, rx, ry, deg, fill] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }

  // Dusty blush blooms
  ctx.beginPath();
  ctx.arc(165, 182, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#E8C6BF';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(165, 182, 20, 0, Math.PI * 2);
  ctx.fillStyle = '#D59A8F';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(325, 146, 32, 0, Math.PI * 2);
  ctx.fillStyle = '#F0D8D3';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(325, 146, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#C8A97E';
  ctx.fill();

  ctx.restore();
}

function FloralCornerSvg({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
      <path d="M18,178 Q56,92 152,32" stroke="#6E7F6B" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="52" cy="118" rx="20" ry="10" transform="rotate(-35 52 118)" fill="#A8B8A2" />
      <ellipse cx="94" cy="82" rx="22" ry="10" transform="rotate(-24 94 82)" fill="#8FA389" />
      <ellipse cx="82" cy="126" rx="18" ry="9" transform="rotate(16 82 126)" fill="#B9C7B4" />
      <ellipse cx="126" cy="54" rx="17" ry="8" transform="rotate(-14 126 54)" fill="#A8B8A2" />
      <circle cx="44" cy="64" r="20" fill="#E8C6BF" />
      <circle cx="44" cy="64" r="9" fill="#D59A8F" />
      <circle cx="114" cy="48" r="14" fill="#F0D8D3" />
      <circle cx="114" cy="48" r="6" fill="#C8A97E" />
    </svg>
  );
}

function LeftLiliesSvg({ className = '' }: { className?: string }) {
  const renderLily = (cx: number, cy: number, scale: number, rot: number) => (
    <g transform={`translate(${cx},${cy}) rotate(${rot}) scale(${scale})`}>
      {[0, 60, 120, 180, 240, 300].map((deg, idx) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <path
            d="M0,0 C-8,-14 -6,-28 0,-36 C6,-28 8,-14 0,0 Z"
            fill={idx % 2 === 0 ? '#FFFFFF' : '#FBF4F2'}
            stroke="#DEC2BD"
            strokeWidth="1.2"
          />
          <line x1="0" y1="-3" x2="0" y2="-18" stroke="#DFAAA3" strokeWidth="1.4" />
        </g>
      ))}
      {[-36, -18, 0, 18, 36].map((a) => {
        const rad = (a * Math.PI) / 180;
        const ex = Math.sin(rad) * 15;
        const ey = -Math.cos(rad) * 15;
        return (
          <g key={a}>
            <line x1="0" y1="0" x2={ex} y2={ey} stroke="#9EB298" strokeWidth="1.1" />
            <circle cx={ex} cy={ey} r="1.8" fill="#C8A97E" />
          </g>
        );
      })}
      <circle cx="0" cy="0" r="3.4" fill="#E8D5B7" />
    </g>
  );

  return (
    <svg viewBox="0 0 120 340" className={className} fill="none" aria-hidden="true">
      {/* Graceful sage stem & leaves */}
      <path d="M26,310 Q56,195 28,44" stroke="#6E7F6B" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="44" cy="242" rx="18" ry="8" transform="rotate(-32 44 242)" fill="#A8B8A2" />
      <ellipse cx="22" cy="186" rx="16" ry="7" transform="rotate(28 22 186)" fill="#8FA389" />
      <ellipse cx="48" cy="116" rx="17" ry="8" transform="rotate(-28 48 116)" fill="#B9C7B4" />
      {/* Three clustered lilies along the left side */}
      {renderLily(36, 78, 0.85, -18)}
      {renderLily(46, 154, 1.05, 16)}
      {renderLily(32, 234, 0.82, -12)}
    </svg>
  );
}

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

  const handleDownloadCard = () => {
    const qrCanvas = qrCanvasRef.current;
    if (!qrCanvas) return;

    // Render a crisp 1500x2100 printable 5x7" Pressed Floral & Sage Garden table card PNG
    const W = 1500;
    const H = 2100;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Soft warm-cream background
    ctx.fillStyle = '#FBF9F5';
    ctx.fillRect(0, 0, W, H);

    // Inner white panel with sage-tinted rounded border
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#DCE2D7';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(82, 82, W - 164, H - 164, 42);
    ctx.fill();
    ctx.stroke();

    // Botanical sage eucalyptus & blush blooms (top-left & bottom-right)
    drawCanvasFloralCorner(ctx, W, H, false);
    drawCanvasFloralCorner(ctx, W, H, true);

    // Left-side lily cluster along sage stem
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(132, 1460);
    ctx.quadraticCurveTo(205, 1180, 142, 760);
    ctx.strokeStyle = '#6E7F6B';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const lilyLeaves: Array<[number, number, number, number, number, string]> = [
      [176, 1290, 42, 19, -32, '#A8B8A2'],
      [126, 1140, 38, 17, 28, '#8FA389'],
      [182, 955, 40, 18, -28, '#B9C7B4'],
    ];
    for (const [lx, ly, rx, ry, deg, fill] of lilyLeaves) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }
    drawCanvasLily(ctx, 154, 835, 2.1, -18);
    drawCanvasLily(ctx, 184, 1045, 2.5, 16);
    drawCanvasLily(ctx, 148, 1260, 2.0, -12);
    ctx.restore();

    // Event Date
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6E7F6B';
    ctx.font = '500 30px "DM Sans", sans-serif';
    ctx.fillText(eventDate.toUpperCase(), W / 2, 335);

    // Couple Names
    ctx.fillStyle = '#2C2A29';
    ctx.font = 'italic 600 116px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(BRANDING.coupleNames, W / 2, 475);

    // Champagne divider
    ctx.strokeStyle = '#C8A97E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 140, 528);
    ctx.lineTo(W / 2 + 140, 528);
    ctx.stroke();

    // Headline
    ctx.fillStyle = '#5D5A56';
    ctx.font = 'italic 500 50px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(headline, W / 2, 626);

    // Sage-and-gold framed QR container
    const qrSize = 680;
    const qrX = (W - qrSize) / 2;
    const qrY = 740;
    ctx.fillStyle = '#FBF9F5';
    ctx.strokeStyle = '#8FA389';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(qrX - 52, qrY - 52, qrSize + 104, qrSize + 104, 48);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // Center heart medallion on QR (safe with H-level error correction)
    const cx = W / 2;
    const cy = qrY + qrSize / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#6E7F6B';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy + 4);
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.bezierCurveTo(-24, 2, -26, -20, -11, -20);
    ctx.bezierCurveTo(-4, -20, 0, -14, 0, -10);
    ctx.bezierCurveTo(0, -14, 4, -20, 11, -20);
    ctx.bezierCurveTo(26, -20, 24, 2, 0, 18);
    ctx.fillStyle = '#B76E64';
    ctx.fill();
    ctx.restore();

    // Helper instruction
    ctx.fillStyle = '#6F6862';
    ctx.font = '400 33px "DM Sans", sans-serif';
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
      ctx.fillText(line, W / 2, 1605 + idx * 48);
    });

    // Display URL at bottom
    ctx.fillStyle = '#6E7F6B';
    ctx.font = '500 28px "DM Sans", sans-serif';
    ctx.fillText(validUrl.replace(/^https?:\/\//, ''), W / 2, 1835);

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
          {/* Printable Pressed Floral & Sage Garden Table Card Preview */}
          <div className="flex justify-center">
            <div className="print-card relative w-full max-w-[440px] rounded-3xl bg-[#FBF9F5] p-4 shadow-editorial sm:p-5">
              <div className="relative overflow-hidden rounded-2xl border-2 border-[#DCE2D7] bg-white px-6 py-12 text-center sm:px-9 sm:py-14">
                {/* Top-left & Bottom-right Botanical Corners */}
                <FloralCornerSvg className="pointer-events-none absolute -top-2 -left-2 h-36 w-36 opacity-90 sm:h-40 sm:w-40" />
                <FloralCornerSvg className="pointer-events-none absolute -right-2 -bottom-2 h-36 w-36 rotate-180 opacity-90 sm:h-40 sm:w-40" />

                {/* Left-side Lilies */}
                <LeftLiliesSvg className="pointer-events-none absolute top-[35%] -left-1 h-56 w-20 opacity-95 sm:h-64 sm:w-24" />

                <p className="relative z-10 text-[11px] font-medium uppercase tracking-[0.22em] text-sage">
                  {eventDate}
                </p>
                <h1 className="relative z-10 mt-2 font-editorial text-4xl font-semibold italic tracking-tight text-charcoal sm:text-[2.75rem]">
                  {BRANDING.coupleNames}
                </h1>
                <div className="relative z-10 mx-auto my-4 h-px w-28 bg-champagne/80" />
                <p className="relative z-10 font-editorial text-xl italic text-[#5D5A56]">
                  {headline}
                </p>

                <div className="relative z-10 mx-auto mt-7 inline-flex items-center justify-center rounded-3xl border-2 border-[#8FA389] bg-[#FBF9F5] p-4 shadow-soft">
                  <QRCodeCanvas
                    ref={qrCanvasRef}
                    value={validUrl}
                    size={212}
                    level="H"
                    fgColor="#2C2A29"
                    bgColor="#FBF9F5"
                    includeMargin={false}
                  />
                  {/* Center heart medallion */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-full border-2 border-sage bg-white shadow-sm"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-roseclay">
                      <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.4 5 6.8 5c2 0 3.7 1.1 5.2 2.9C13.5 6.1 15.2 5 17.2 5c3.4 0 5.8 3.4 4.3 6.8C19.5 16.4 12 21 12 21z" />
                    </svg>
                  </div>
                </div>

                <p className="relative z-10 mx-auto mt-6 max-w-xs text-xs leading-relaxed text-taupe">
                  {note}
                </p>
                <p className="relative z-10 mt-4 truncate text-[11px] font-medium tracking-wide text-sage">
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
                Pressed Floral &amp; Sage Garden theme with left-side lilies.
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
