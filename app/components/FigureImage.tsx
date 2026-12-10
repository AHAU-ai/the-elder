'use client';

import { useEffect, useState } from 'react';
import type { LineageKey } from '../../lib/lineages';

/*
  FigureImage
  ───────────
  The face of the figure that spoke. A finished myth-first Reading names
  its figure; once the reveal has completed (`start`), this quietly asks
  /api/figure-image for that figure's portrait and fades it in over long
  seconds, beneath the telling.

  Every failure mode -- flag off, not signed in, free tier, generation
  failed, slow network -- resolves to rendering nothing at all. The
  reading is whole without the image; the image is never allowed to break,
  shift or delay the ceremony around it.
*/

interface FigureImageProps {
  figure: string;
  lineageKey: LineageKey;
  /** Begin the fetch. Wire to the moment the reveal finishes (the witness
   *  glyph), so generation overlaps the silence instead of following it. */
  start: boolean;
  /** Hold the portrait back until the vessel's closing is showing. */
  show: boolean;
}

export default function FigureImage({ figure, lineageKey, start, show }: FigureImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    if (!start || !figure) return;
    let live = true;
    fetch(`/api/figure-image?lineageKey=${encodeURIComponent(lineageKey)}&figure=${encodeURIComponent(figure)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d?.ok && typeof d.image === 'string') setSrc(d.image);
      })
      .catch(() => {
        /* no image -- the reading stands alone */
      });
    return () => {
      live = false;
    };
  }, [start, figure, lineageKey]);

  useEffect(() => {
    if (!src || !show) return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setArrived(true)));
    return () => cancelAnimationFrame(raf);
  }, [src, show]);

  if (!src || !show) return null;

  return (
    <div
      style={{
        marginTop: 26,
        opacity: arrived ? 1 : 0,
        transition: 'opacity 2.8s ease',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={figure}
        style={{
          display: 'block',
          width: 'min(240px, 60vw)',
          height: 'auto',
          borderRadius: 6,
          boxShadow: '0 0 60px rgba(212, 168, 67, 0.15)',
        }}
      />
    </div>
  );
}
