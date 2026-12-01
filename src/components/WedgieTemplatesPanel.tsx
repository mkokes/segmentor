import { Printer, Ruler } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calculateWedgieTemplate, DEFAULT_WEDGIE_ARM_LENGTH_IN } from '../geometry/wedgie';
import { printIsolated } from '../lib/print';
import type { VesselProject } from '../types/vessel';

interface WedgieTemplatesPanelProps {
  project: VesselProject;
}

const PRESET_SEGMENT_COUNTS = [8, 12, 16, 18, 24, 36];

export function WedgieTemplatesPanel({ project }: WedgieTemplatesPanelProps) {
  const ringSegmentCounts = useMemo(() => {
    const fromRings = project.rings
      .filter((r) => !r.isBaseDisk && r.segments >= 3)
      .map((r) => Math.round(r.segments));
    return Array.from(new Set(fromRings)).toSorted((a, b) => a - b);
  }, [project.rings]);

  const presetCounts = useMemo(() => {
    const merged = new Set<number>([...PRESET_SEGMENT_COUNTS, ...ringSegmentCounts]);
    return Array.from(merged).toSorted((a, b) => a - b);
  }, [ringSegmentCounts]);

  const [segments, setSegments] = useState<number>(() => ringSegmentCounts[0] ?? 12);
  const [armLengthIn, setArmLengthIn] = useState<number>(DEFAULT_WEDGIE_ARM_LENGTH_IN);

  const spec = useMemo(
    () => calculateWedgieTemplate(segments, armLengthIn),
    [segments, armLengthIn],
  );

  // Render at true scale: 1 SVG user unit = 1 inch.
  const marginX = 1.55;
  const marginTop = 0.7;
  const marginBottom = 0.55;
  const svgW = Math.max(3.5, spec.boundingBox.width + marginX * 2);
  const svgH = spec.boundingBox.height + marginTop + marginBottom;
  const ax = svgW / 2; // apex x
  const ay = marginTop; // apex y

  const left = { x: ax + spec.vertices[0]!.x, y: ay + spec.vertices[0]!.y };
  const right = { x: ax + spec.vertices[1]!.x, y: ay + spec.vertices[1]!.y };
  const baseY = right.y;

  return (
    <section className="panel template-container print-block print-block--wedgie">
      <div className="panel__header-row no-print">
        <div>
          <h3 className="panel__subheading">
            <Ruler size={15} style={{ verticalAlign: -2, marginRight: 4 }} />
            1:1 Wedgie-Sled Templates
          </h3>
          <p className="panel__sub">
            Print at <strong>100% / Actual Size</strong>, verify the 1&Prime; × 1&Prime; calibration
            square, then use the sled edge as your band-saw fence stop: the segment lies flat on the
            base and the saw cuts exactly {spec.miterAngleDeg.toFixed(2)}° off perpendicular.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => printIsolated('wedgie')}>
          <Printer size={15} /> Print Wedgie Template
        </button>
      </div>

      <div className="chip-row no-print">
        {presetCounts.map((n) => (
          <button
            key={n}
            type="button"
            className={`chip ${segments === n ? 'chip--active' : ''}`}
            aria-pressed={segments === n}
            onClick={() => setSegments(n)}
          >
            {n}
          </button>
        ))}
        <label className="field" style={{ minWidth: 150, marginLeft: '0.4rem' }}>
          <span>Arm Length (in)</span>
          <input
            type="number"
            min={2}
            max={11}
            step={0.25}
            value={armLengthIn}
            onChange={(e) =>
              setArmLengthIn(
                Math.min(11, Math.max(2, Number(e.target.value) || DEFAULT_WEDGIE_ARM_LENGTH_IN)),
              )
            }
          />
        </label>
      </div>

      <div className="wedgie-stage">
        <svg
          className="template-svg wedgie-svg"
          width={`${svgW.toFixed(2)}in`}
          height={`${svgH.toFixed(2)}in`}
          viewBox={`0 0 ${svgW.toFixed(2)} ${svgH.toFixed(2)}`}
          role="img"
          aria-label={`Wedgie sled template for ${spec.segments} segments`}
          style={{ background: '#ffffff' }}
        >
          <text x={0.2} y={0.3} fontSize={0.14} fill="#111111" fontFamily="monospace">
            {project.name} — Wedgie Sled · {spec.segments} segments
          </text>

          {/* 1" × 1" calibration square */}
          <g>
            <rect
              x={svgW - 1.4}
              y={0.18}
              width={1}
              height={1}
              fill="none"
              stroke="#111111"
              strokeWidth={0.02}
            />
            <text
              x={svgW - 0.9}
              y={0.72}
              textAnchor="middle"
              fontSize={0.11}
              fill="#111111"
              fontFamily="monospace"
            >
              1&quot; × 1&quot;
            </text>
          </g>

          {/* Alignment centerline through the apex */}
          <line
            x1={ax}
            y1={ay - 0.35}
            x2={ax}
            y2={baseY + 0.3}
            stroke="#111111"
            strokeWidth={0.014}
            strokeDasharray="0.12 0.08"
          />

          {/* The sled triangle */}
          <polygon
            points={`${left.x.toFixed(3)},${left.y.toFixed(3)} ${right.x.toFixed(3)},${right.y.toFixed(3)} ${ax.toFixed(3)},${ay.toFixed(3)}`}
            fill="#f3e3c8"
            fillOpacity={0.8}
            stroke="#111111"
            strokeWidth={0.025}
          />
          <circle cx={ax} cy={ay} r={0.05} fill="#111111" />

          {/* Angle callouts */}
          <text
            x={ax}
            y={ay + 0.55}
            textAnchor="middle"
            fontSize={0.16}
            fill="#111111"
            fontFamily="monospace"
          >
            {spec.includedAngleDeg.toFixed(2)}° included
          </text>
          <text
            x={left.x - 0.08}
            y={baseY + 0.3}
            textAnchor="end"
            fontSize={0.14}
            fill="#222222"
            fontFamily="monospace"
          >
            {spec.miterAngleDeg.toFixed(2)}° miter
          </text>
          <text
            x={right.x + 0.08}
            y={baseY + 0.3}
            textAnchor="start"
            fontSize={0.14}
            fill="#222222"
            fontFamily="monospace"
          >
            {spec.miterAngleDeg.toFixed(2)}° miter
          </text>
          <text
            x={ax}
            y={baseY + 0.3}
            textAnchor="middle"
            fontSize={0.14}
            fill="#444444"
            fontFamily="monospace"
          >
            base {spec.boundingBox.width.toFixed(2)}&quot; · arms {spec.armLengthIn.toFixed(2)}
            &quot;
          </text>
        </svg>
      </div>
    </section>
  );
}
