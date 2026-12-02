import { useMemo } from 'react';
import { encode } from 'uqr';

/** A QR code drawn as one SVG path (no injected markup). Quiet zone of 4 modules, as scanners expect. */
export function QrCode({ value, label, size = 240 }: { value: string; label: string; size?: number }) {
  const qr = useMemo(() => encode(value, { ecc: 'M', border: 4 }), [value]);
  const d = useMemo(() => {
    let path = '';
    qr.data.forEach((row, y) => row.forEach((dark, x) => { if (dark) path += `M${x} ${y}h1v1h-1z`; }));
    return path;
  }, [qr]);
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" style={{ display: 'block' }}>
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
