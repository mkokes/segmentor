import { Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { findSpecies } from '../data/species';
import { generateMultiRingPattern } from '../geometry/patternGenerator';
import type {
  MultiRingPatternOptions,
  PatternPreset,
  RingConfig,
  VesselProject,
} from '../types/vessel';

interface PatternDesignerPanelProps {
  project: VesselProject;
  selectedRing?: RingConfig;
  onPaintSegment: (ringId: string, segmentIndex: number, speciesId: string) => void;
  onApplyPattern: (updates: Record<string, string[]>) => void;
}

const PRESET_LABELS: { value: PatternPreset; label: string }[] = [
  { value: 'spiral', label: 'Spiral' },
  { value: 'chevron', label: 'Chevron' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'zigzag', label: 'Zig-Zag' },
];

const PAINTER_SIZE = 250;
const R_OUTER = 116;
const R_INNER = 44;

function polarXY(r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: PAINTER_SIZE / 2 + r * Math.cos(rad), y: PAINTER_SIZE / 2 - r * Math.sin(rad) };
}

function wedgePath(a0: number, a1: number): string {
  const o0 = polarXY(R_OUTER, a0);
  const o1 = polarXY(R_OUTER, a1);
  const i1 = polarXY(R_INNER, a1);
  const i0 = polarXY(R_INNER, a0);
  return [
    `M ${o0.x.toFixed(2)} ${o0.y.toFixed(2)}`,
    `A ${R_OUTER} ${R_OUTER} 0 0 0 ${o1.x.toFixed(2)} ${o1.y.toFixed(2)}`,
    `L ${i1.x.toFixed(2)} ${i1.y.toFixed(2)}`,
    `A ${R_INNER} ${R_INNER} 0 0 1 ${i0.x.toFixed(2)} ${i0.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function PatternDesignerPanel({
  project,
  selectedRing,
  onPaintSegment,
  onApplyPattern,
}: PatternDesignerPanelProps) {
  const segmentRings = useMemo(() => project.rings.filter((r) => !r.isBaseDisk), [project.rings]);

  const [brushId, setBrushId] = useState<string>(
    () => selectedRing?.speciesPattern[0] ?? project.speciesLibrary[0]?.id ?? 'walnut',
  );
  const [preset, setPreset] = useState<PatternPreset>('spiral');
  const [startRingIndex, setStartRingIndex] = useState<number>(() => segmentRings[0]?.index ?? 1);
  const [endRingIndex, setEndRingIndex] = useState<number>(
    () => segmentRings[segmentRings.length - 1]?.index ?? 1,
  );
  const [primarySpeciesId, setPrimarySpeciesId] = useState<string>(
    () => project.speciesLibrary[0]?.id ?? 'walnut',
  );
  const [accentSpeciesId, setAccentSpeciesId] = useState<string>(
    () => project.speciesLibrary[1]?.id ?? project.speciesLibrary[0]?.id ?? 'maple',
  );
  const [backgroundSpeciesId, setBackgroundSpeciesId] = useState<string>('');
  const [stepPerRing, setStepPerRing] = useState<number>(1);

  const canPaint = Boolean(selectedRing && !selectedRing.isBaseDisk);
  const segments = selectedRing ? Math.max(3, Math.round(selectedRing.segments)) : 0;
  const pitch = 360 / Math.max(3, segments);
  const pattern = selectedRing?.speciesPattern ?? [];

  const handleApply = () => {
    const options: MultiRingPatternOptions = {
      preset,
      startRingIndex,
      endRingIndex,
      primarySpeciesId,
      accentSpeciesId,
      stepPerRing,
    };
    if (backgroundSpeciesId) options.backgroundSpeciesId = backgroundSpeciesId;
    onApplyPattern(generateMultiRingPattern(project.rings, options));
  };

  return (
    <section className="panel">
      <div className="panel__header-row">
        <div>
          <h3 className="panel__subheading">Pattern Designer</h3>
          <p className="panel__sub">
            Paint individual wedges with the brush, or generate a multi-ring feature pattern.
          </p>
        </div>
      </div>

      {canPaint && selectedRing ? (
        <>
          <svg
            viewBox={`0 0 ${PAINTER_SIZE} ${PAINTER_SIZE}`}
            className="painter-svg"
            role="group"
            aria-label={`Top-down painter for ring ${selectedRing.index}`}
          >
            {Array.from({ length: segments }, (_, i) => {
              const speciesId = pattern[i % Math.max(1, pattern.length)] ?? 'maple';
              const species = findSpecies(project.speciesLibrary, speciesId);
              const a0 = selectedRing.rotationOffsetDeg + i * pitch;
              return (
                <path
                  key={i}
                  d={wedgePath(a0, a0 + pitch)}
                  fill={species.colorHex}
                  fillOpacity={0.85}
                  className="painter-wedge"
                  role="button"
                  aria-label={`Paint segment ${i + 1} ${species.name}`}
                  onClick={() => onPaintSegment(selectedRing.id, i, brushId)}
                />
              );
            })}
            <circle
              cx={PAINTER_SIZE / 2}
              cy={PAINTER_SIZE / 2}
              r={R_INNER - 4}
              className="painter-hub"
            />
            <text
              x={PAINTER_SIZE / 2}
              y={PAINTER_SIZE / 2 - 4}
              textAnchor="middle"
              className="painter-tag"
            >
              R{selectedRing.index}
            </text>
            <text
              x={PAINTER_SIZE / 2}
              y={PAINTER_SIZE / 2 + 12}
              textAnchor="middle"
              className="painter-tag"
            >
              {segments} segs
            </text>
          </svg>

          <h4 className="panel__subheading" style={{ marginTop: '0.7rem' }}>
            Brush Species
          </h4>
          <div className="species-picker">
            {project.speciesLibrary.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`species-pill ${brushId === sp.id ? 'is-active' : ''}`}
                aria-pressed={brushId === sp.id}
                onClick={() => setBrushId(sp.id)}
              >
                <span className="swatch" style={{ backgroundColor: sp.colorHex }} />
                <span>{sp.name}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="hint-text">Select a segmented ring above to paint its wedges.</p>
      )}

      <h4 className="panel__subheading" style={{ marginTop: '0.9rem' }}>
        Multi-Ring Pattern Generator
      </h4>
      <div className="chip-row">
        {PRESET_LABELS.map((p) => (
          <button
            key={p.value}
            type="button"
            className={`chip ${preset === p.value ? 'chip--active' : ''}`}
            aria-pressed={preset === p.value}
            onClick={() => setPreset(p.value)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="form-grid" style={{ marginTop: '0.7rem' }}>
        <label className="field">
          <span>From Ring</span>
          <select
            value={startRingIndex}
            onChange={(e) => setStartRingIndex(Number(e.target.value))}
          >
            {segmentRings.map((r) => (
              <option key={r.id} value={r.index}>
                Ring {r.index} ({r.segments} segs)
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>To Ring</span>
          <select value={endRingIndex} onChange={(e) => setEndRingIndex(Number(e.target.value))}>
            {segmentRings.map((r) => (
              <option key={r.id} value={r.index}>
                Ring {r.index} ({r.segments} segs)
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Primary Species</span>
          <select value={primarySpeciesId} onChange={(e) => setPrimarySpeciesId(e.target.value)}>
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Accent Species</span>
          <select value={accentSpeciesId} onChange={(e) => setAccentSpeciesId(e.target.value)}>
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Background (outside range)</span>
          <select
            value={backgroundSpeciesId}
            onChange={(e) => setBackgroundSpeciesId(e.target.value)}
          >
            <option value="">— Leave untouched —</option>
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Step / Pitch (segs per ring)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={stepPerRing}
            onChange={(e) => setStepPerRing(Math.max(0, Math.round(Number(e.target.value) || 0)))}
          />
        </label>
      </div>

      <div className="chip-row" style={{ marginTop: '0.8rem' }}>
        <button type="button" className="btn btn--primary" onClick={handleApply}>
          <Wand2 size={15} /> Apply Pattern
        </button>
      </div>
    </section>
  );
}
