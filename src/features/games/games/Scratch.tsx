'use client';
import { useEffect, useRef, useState } from 'react';
import { play as sfx } from '@almash/kit/fx';
import type { GameProps } from '@almash/kit/games/theme';

// Wipe the window: a grimy film over the prize; wipe it clean with a finger or the mouse (just under half of it shows the
// prize), or press "Reveal it for me" (keyboard and screen readers). Strokes are joined lines, so a fast swipe leaves no gaps.
export default function Scratch({ prize, reduced, onReveal }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const down = useRef(false);
  const moves = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const shown = useRef(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const x = c.getContext('2d');
    if (!x) return;
    x.scale(dpr, dpr);
    // the film: dusty teal-grey with streaks and specks, like an unwashed window
    const g = x.createLinearGradient(0, 0, r.width, r.height);
    g.addColorStop(0, '#9fb3b0'); g.addColorStop(0.5, '#c4d2cf'); g.addColorStop(1, '#8da3a0');
    x.fillStyle = g; x.fillRect(0, 0, r.width, r.height);
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(60,70,60,${0.05 + (i % 5) * 0.02})`; x.fillRect((i * 97) % r.width, (i * 41) % r.height, 2 + (i % 4), 2 + (i % 3)); }
    for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect((i * 53) % r.width, 0, 4, r.height); }
    x.fillStyle = '#35504d'; x.font = '700 16px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('Wipe the window clean', r.width / 2, r.height / 2 + 6);
  }, []);

  function reveal() {
    if (shown.current) return;
    shown.current = true;
    setGone(true);
    setTimeout(onReveal, reduced ? 600 : 1400);
  }
  function scratch(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!down.current || shown.current) return;
    const c = canvas.current!, x = c.getContext('2d')!;
    const r = c.getBoundingClientRect();
    x.globalCompositeOperation = 'destination-out';
    x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 38;
    const px = e.clientX - r.left, py = e.clientY - r.top, from = last.current ?? { x: px, y: py };
    x.beginPath(); x.moveTo(from.x, from.y); x.lineTo(px, py); x.stroke();
    last.current = { x: px, y: py };
    if (moves.current % 6 === 0) sfx('tick');
    if (++moves.current % 8 === 0) {
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let clear = 0, n = 0;
      for (let i = 3; i < d.length; i += 4 * 32) { n++; if (d[i] === 0) clear++; }
      if (clear / n > 0.4) reveal();
    }
  }
  return (
    <div className="ccg-stage">
      <div className="ccg-scratch">
        <p className="ccg-scratch__prize" aria-hidden={!gone}>{prize.short}<small>{prize.replay ? 'one more game' : 'off your first clean'}</small></p>
        <canvas ref={canvas} className={gone ? 'is-gone' : ''} aria-hidden="true"
          onPointerDown={(e) => { down.current = true; last.current = null; e.currentTarget.setPointerCapture(e.pointerId); scratch(e); }}
          onPointerMove={scratch} onPointerUp={() => { down.current = false; last.current = null; }} onPointerCancel={() => { down.current = false; last.current = null; }} />
      </div>
      <p className="ccg-live" aria-live="polite">{gone ? <>You uncovered <b>{prize.label}</b></> : 'Wipe the dirty window to see your prize.'}</p>
      <button type="button" className="btn btn--ghost ccg-play" onClick={reveal} disabled={gone} data-testid="game-action">Reveal it for me</button>
    </div>
  );
}
