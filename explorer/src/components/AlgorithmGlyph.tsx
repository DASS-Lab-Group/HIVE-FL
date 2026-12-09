import type { AlgorithmInfo } from '@/types';

interface Props {
  shape: AlgorithmInfo['shape'];
  color: string;
  size?: number;
  filled?: boolean;
}

/** Renders the shape encoding as inline SVG so it can be reused both in React
 * markup and stamped into D3-driven <svg> scenes with identical geometry. */
export default function AlgorithmGlyph({ shape, color, size = 14, filled = true }: Props) {
  const s = size;
  const half = s / 2;
  const fill = filled ? color : 'none';
  const stroke = color;

  switch (shape) {
    case 'circle':
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <circle cx={half} cy={half} r={half - 1.2} fill={fill} stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'square':
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <rect x={1.4} y={1.4} width={s - 2.8} height={s - 2.8} fill={fill} stroke={stroke} strokeWidth="1.4" rx="1.5" />
        </svg>
      );
    case 'triangle':
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <polygon points={`${half},1.5 ${s - 1.5},${s - 1.5} 1.5,${s - 1.5}`} fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'diamond':
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <polygon points={`${half},1.5 ${s - 1.5},${half} ${half},${s - 1.5} 1.5,${half}`} fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'cross':
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <line x1={half} y1={1.5} x2={half} y2={s - 1.5} stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <line x1={1.5} y1={half} x2={s - 1.5} y2={half} stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'pentagram': {
      const pts = pentagramPoints(half, half, half - 1.5, (half - 1.5) * 0.45, 5);
      return (
        <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true">
          <polygon points={pts} fill={fill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    }
    default:
      return null;
  }
}

function pentagramPoints(cx: number, cy: number, rOuter: number, rInner: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const angle = (Math.PI / n) * i - Math.PI / 2;
    pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
  }
  return pts.join(' ');
}
