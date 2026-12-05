import { headers } from 'next/headers';

// The CleanGuys house mark above the home hero's heading, drawn in (ported from CarmaCars release 48, LineDraw): the
// roof and walls trace themselves, then the two pillars, then the heart fills in. Once a session, decided by an inline
// script before the first paint; under reduced motion or the Pause animations control the mark shows at once. Same
// paths as public/icon.svg, so nothing shifts: the box is the mark's own size.
const KEY = 'cg-hero-draw';
const script = `try{var h=document.documentElement;if(!h.dataset.moDraw&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&h.dataset.motion!=='reduced'&&!sessionStorage.getItem('${KEY}')){h.dataset.moDraw='play';sessionStorage.setItem('${KEY}','1')}}catch(e){}`;
const HOUSE = 'M8 103 L8 50 L50 5 L92 50 L92 103';
const HEART = 'M50 96 C50 96 29 83 29 70 C29 61 37 56 44 61 C47 63 50 68 50 68 C50 68 53 63 56 61 C63 56 71 61 71 70 C71 83 50 96 50 96 Z';

export async function HeroMark({ className = '', stroke = '#FFFFFF' }: { className?: string; stroke?: string }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: script }} />
      <svg className={`mo-draw cg-mark ${className}`.trim()} viewBox="0 0 100 110" role="img" aria-label="CleanGuys" data-testid="hero-mark" style={{ ['--mo-draw-ms' as string]: '300ms' }}>
        <path className="cg-mark__line" d={HOUSE} fill="none" stroke={stroke} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
        <path className="cg-mark__line cg-mark__line--2" d="M30 103 L30 63" fill="none" stroke={stroke} strokeWidth={7} strokeLinecap="round" pathLength={1} />
        <path className="cg-mark__line cg-mark__line--2" d="M70 103 L70 63" fill="none" stroke={stroke} strokeWidth={7} strokeLinecap="round" pathLength={1} />
        <path className="mo-draw__fill" d={HEART} fill={stroke === '#FFFFFF' ? '#2BC4C4' : '#009B9B'} />
      </svg>
    </>
  );
}
