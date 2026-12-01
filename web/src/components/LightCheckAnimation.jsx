import { useEffect, useRef, useState } from 'react';

/**
 * Ilustrasi meja belajar + lampu + lux meter yang berganti kondisi
 * kurang -> cukup -> berlebih. Pure SVG + CSS transition.
 * prefers-reduced-motion: diam di kondisi "cukup".
 */
const STATES = [
  { key: 'kurang', text: 'Kurang', lux: 180, beam: 0.12, glow: 0.25, dim: 0.22, paper: '#D9D0BE', glare: 0 },
  { key: 'cukup', text: 'Cukup', lux: 380, beam: 0.42, glow: 0.6, dim: 0, paper: '#F7F2E7', glare: 0 },
  { key: 'berlebih', text: 'Berlebih', lux: 820, beam: 0.78, glow: 1, dim: 0, paper: '#FFFEF9', glare: 0.85 },
];
const STEP_MS = 3000;

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const fn = (e) => setReduced(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return reduced;
}

function useTweenedNumber(target, ms = 900) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = fromRef.current;
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - (1 - k) ** 3;
      const v = from + (target - from) * eased;
      setValue(v);
      fromRef.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return Math.round(value);
}

export default function LightCheckAnimation() {
  const reduced = useReducedMotion();
  const [i, setI] = useState(1);

  useEffect(() => {
    if (reduced) {
      setI(1);
      return undefined;
    }
    const id = setInterval(() => setI((v) => (v + 1) % STATES.length), STEP_MS);
    return () => clearInterval(id);
  }, [reduced]);

  const s = STATES[i];
  const lux = useTweenedNumber(s.lux);

  return (
    <figure className={`light-anim state-${s.key} ${reduced ? 'is-static' : ''}`}>
      <svg viewBox="0 0 520 460" role="img" aria-label={`Ilustrasi cek cahaya meja belajar: ${s.text}, sekitar ${s.lux} lux`}>
        <defs>
          <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE7A8" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FFE7A8" stopOpacity="0.05" />
          </linearGradient>
          <radialGradient id="glow">
            <stop offset="0%" stopColor="#FFF4CF" stopOpacity="1" />
            <stop offset="100%" stopColor="#FFF4CF" stopOpacity="0" />
          </radialGradient>
          <clipPath id="paperClip">
            <polygon points="222,296 362,296 384,326 204,326" />
          </clipPath>
        </defs>

        {/* latar bulat seperti referensi */}
        <circle cx="300" cy="215" r="172" fill="var(--cream-3)" />

        {/* cahaya lampu */}
        <polygon className="anim-fade" points="236,150 274,142 392,326 196,326" fill="url(#beam)" style={{ opacity: s.beam }} />
        <circle className="anim-fade" cx="256" cy="146" r="46" fill="url(#glow)" style={{ opacity: s.glow }} />

        {/* meja */}
        <polygon points="92,288 452,288 492,340 52,340" fill="var(--forest)" />
        <rect x="52" y="340" width="440" height="14" fill="var(--forest-deep)" />
        <rect x="78" y="354" width="16" height="86" fill="var(--forest-deep)" />
        <rect x="450" y="354" width="16" height="86" fill="var(--forest-deep)" />

        {/* lampu meja */}
        <ellipse cx="132" cy="300" rx="34" ry="8" fill="var(--forest-deep)" />
        <path d="M132 298 L160 190 L238 136" fill="none" stroke="var(--forest-deep)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="160" cy="190" r="7" fill="var(--forest-deep)" />
        <path d="M226 118 L288 136 L272 160 L222 146 Z" fill="var(--forest-deep)" />

        {/* kertas + buku */}
        <polygon className="anim-fill" points="222,296 362,296 384,326 204,326" style={{ fill: s.paper }} />
        <g stroke="var(--line)" strokeWidth="2" strokeLinecap="round">
          <line x1="236" y1="304" x2="330" y2="304" />
          <line x1="232" y1="311" x2="350" y2="311" />
          <line x1="228" y1="318" x2="310" y2="318" />
        </g>
        <polygon points="398,300 446,300 458,322 404,322" fill="var(--cream-2)" />
        <polygon points="400,296 444,296 456,318 406,318" fill="#C9B998" />

        {/* garis pemindai di kertas */}
        <g clipPath="url(#paperClip)">
          <rect className="scan" x="196" y="292" width="6" height="40" fill="var(--forest-light)" />
        </g>
        {/* silau */}
        <g className="anim-fade" style={{ opacity: s.glare }}>
          <ellipse cx="300" cy="308" rx="34" ry="7" fill="#fff" />
          <ellipse cx="262" cy="316" rx="14" ry="3" fill="#fff" />
        </g>

        {/* redup ruangan */}
        <rect className="anim-fade" x="0" y="0" width="520" height="460" fill="#1F2A23" style={{ opacity: s.dim }} pointerEvents="none" />

        {/* lux meter */}
        <g transform="translate(352 60)">
          <rect width="150" height="96" rx="14" fill="var(--cream)" stroke="var(--forest)" strokeWidth="2" />
          <text x="16" y="24" className="svg-eyebrow">LUX METER</text>
          <text x="16" y="66" className="svg-lux">{lux}</text>
          <text x="134" y="66" textAnchor="end" className="svg-unit">lx</text>
          <rect x="16" y="76" width="118" height="6" rx="3" fill="var(--cream-3)" />
          <rect className="anim-width" x="16" y="76" height="6" rx="3" width={Math.min(118, (lux / 1000) * 118)} fill={`var(--c-${s.key})`} />
        </g>
        <path d="M352 120 C 320 160, 330 240, 300 292" fill="none" stroke="var(--forest)" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.6" />

        {/* lencana status */}
        <g transform="translate(272 404)">
          <circle r="48" fill="var(--forest)" />
          <text y="-6" textAnchor="middle" className="svg-badge-sm">cahaya</text>
          <text y="16" textAnchor="middle" className="svg-badge">{s.text.toLowerCase()}</text>
        </g>
      </svg>
      <figcaption className="sr-only">
        Animasi memperlihatkan meja belajar pada tiga kondisi cahaya: kurang, cukup, dan berlebih.
      </figcaption>
    </figure>
  );
}
