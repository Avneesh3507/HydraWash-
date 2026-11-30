import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode } from 'lucide-react';

export default function QrCodeCard({ payload, orderCode, bagId, compact = false }) {
  const [dataUrl, setDataUrl] = useState('');
  const [err, setErr] = useState(null);

  const value = payload || (orderCode ? `HYDRAWASH|${orderCode}${bagId ? `|${bagId}` : ''}` : '');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: compact ? 160 : 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setErr(null);
        }
      })
      .catch(() => {
        if (active) setErr('Could not generate QR code');
      });

    return () => {
      active = false;
    };
  }, [value, compact]);

  if (!value) return null;

  return (
    <div className="p-4 rounded-2xl bg-black/70 border border-[#FF7A1A]/35 flex flex-col items-center text-center gap-2.5 w-full">
      <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#FF7A1A]">
        <QrCode className="w-3.5 h-3.5" />
        <span>Pickup & Delivery QR Pass</span>
      </div>

      {err ? (
        <p className="text-xs text-red-400 font-mono py-4">{err}</p>
      ) : dataUrl ? (
        <div className="p-2.5 rounded-xl bg-white shadow-[0_0_24px_rgba(255,122,26,0.2)]">
          <img
            src={dataUrl}
            alt={`QR code for Order #${orderCode}`}
            className={compact ? 'w-32 h-32 block' : 'w-44 h-44 block'}
          />
        </div>
      ) : (
        <div className="w-36 h-36 rounded-xl bg-[#141416] animate-pulse" />
      )}

      <div className="space-y-0.5">
        <p className="text-xs font-mono font-bold text-[#F4F1EA]">
          Order #{orderCode}
          {bagId ? ` · ${bagId}` : ''}
        </p>
        <p className="text-[10px] font-mono text-[#A89F91]">
          Show this QR at the laundry counter or delivery handover.
        </p>
      </div>

      {dataUrl && (
        <a
          href={dataUrl}
          download={`hydrawash-order-${orderCode || 'qr'}.png`}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-[11px] font-mono hover:border-[#FF7A1A] hover:text-[#FF7A1A] transition"
        >
          <Download className="w-3 h-3" />
          <span>Save QR PNG</span>
        </a>
      )}
    </div>
  );
}
