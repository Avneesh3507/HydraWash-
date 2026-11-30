import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Upload, QrCode, X, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function QrScannerPanel({ onDetected, onClose, scanningBusy = false, scanResult = null, scanError = null }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [manualCode, setManualCode] = useState('');
  const [localError, setLocalError] = useState(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setLocalError(null);
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Upload the QR image or enter the code below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            stopCamera();
            onDetected?.(decoded.data);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopCamera();
      setCameraError(err?.message || 'Camera permission denied. Upload a QR image or enter code manually.');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          stopCamera();
          onDetected?.(decoded.data);
        } else {
          setLocalError('No valid QR code found in the selected image.');
        }
      };
      img.onerror = () => setLocalError('Could not read the uploaded image.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) {
      setLocalError('Enter a QR payload or 6-digit Order Code.');
      return;
    }
    setLocalError(null);
    onDetected?.(cleaned);
  };

  const activeError = scanError || localError || cameraError;

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-[#09090B] border border-[#FF7A1A]/40 shadow-2xl space-y-4">
      <div className="flex items-center justify-between gap-3 border-b border-[#F4F1EA]/10 pb-3">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-[#FF7A1A]" />
          <div>
            <h3 className="text-base font-display font-bold text-[#F4F1EA]">Scan Customer QR Code</h3>
            <p className="text-[11px] font-mono text-[#A89F91]">
              Successful scan automatically updates the order status to Delivered.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose?.();
          }}
          className="p-2 rounded-full border border-[#F4F1EA]/15 text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 transition cursor-pointer"
          aria-label="Close QR scanner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {activeError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{activeError}</span>
        </div>
      )}

      {scanResult && (
        <div className="p-3.5 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/40 text-xs space-y-1.5">
          <div className="flex items-center gap-2 text-[#22C55E] font-bold">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{scanResult.message}</span>
          </div>
          <p className="font-mono text-[#DCD2C4]">
            Order #{scanResult.order_code} · Reg ID #{scanResult.registered_id} · {scanResult.bag_id} · Status:{' '}
            <strong className="text-[#22C55E]">{scanResult.status}</strong>
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {!cameraActive ? (
          <button
            type="button"
            onClick={startCamera}
            disabled={scanningBusy}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF7A1A] text-black text-xs font-display font-bold hover:bg-[#ff8c38] transition cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-4 h-4" />
            <span>Start Camera Scanner</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-mono font-bold hover:bg-red-500/20 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Stop Camera</span>
          </button>
        )}

        <label className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-medium hover:border-[#FF7A1A]/60 hover:text-[#FF7A1A] transition cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>Upload QR PNG / Photo</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            disabled={scanningBusy}
            className="hidden"
          />
        </label>
      </div>

      {cameraActive && (
        <div className="relative rounded-2xl overflow-hidden border border-[#FF7A1A]/40 bg-black flex items-center justify-center max-h-72">
          <video ref={videoRef} playsInline muted className="w-full max-h-72 object-cover" />
          <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-[#FF7A1A]/70 rounded-xl" />
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#F4F1EA]/10">
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Or paste QR payload / 6-digit Order Code (e.g. HYDRAWASH|123456|BAG-1001)"
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/70 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs font-mono placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A]"
        />
        <button
          type="submit"
          disabled={scanningBusy}
          className="px-4 py-2.5 rounded-xl bg-[#F4F1EA] text-black text-xs font-display font-bold hover:bg-[#FF7A1A] transition cursor-pointer disabled:opacity-50"
        >
          {scanningBusy ? 'Verifying...' : 'Verify & Deliver'}
        </button>
      </form>
    </div>
  );
}
