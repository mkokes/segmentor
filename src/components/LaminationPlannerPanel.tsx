import { Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { findSpecies } from '../data/species';
import { calculateLamination } from '../geometry/lamination';
import { formatAngle, formatDimension, fromInches, toInches } from '../geometry/units';
import type { EvaluatedVessel } from '../geometry/vesselMetrics';
import type { LaminationConfig, LaminationPreset, VesselProject } from '../types/vessel';

interface LaminationPlannerPanelProps {
  project: VesselProject;
  evaluated: EvaluatedVessel;
}

const PRESET_LABELS: { value: LaminationPreset; label: string }[] = [
  { value: 'chevron', label: 'Chevron / Herringbone' },
  { value: 'tumbling-block', label: 'Tumbling Block' },
  { value: 'celtic-knot', label: 'Woven / Celtic Knot' },
];

export function LaminationPlannerPanel({ project, evaluated }: LaminationPlannerPanelProps) {
  const { unit, displayMode, fractionPrecision } = project.settings;
  const fmt = (inches: number) => formatDimension(inches, unit, displayMode, fractionPrecision);

  const featureRings = useMemo(
    () => evaluated.ringMetrics.filter((m) => !m.isBaseDisk),
    [evaluated.ringMetrics],
  );

  const [config, setConfig] = useState<LaminationConfig>(() => {
    const first = featureRings[0];
    return {
      preset: 'tumbling-block',
      ringHeight: first?.height ?? 0.75,
      segments: first?.segments ?? 16,
      sliceAngleDeg: 45,
      stripThickness: 0.5,
      accentThickness: 0.125,
      primarySpeciesId: first?.stripCuts[0]?.speciesId ?? project.speciesLibrary[0]?.id ?? 'walnut',
      accentSpeciesId: project.speciesLibrary.find((s) => s.id === 'padauk')?.id ?? 'padauk',
      tertiarySpeciesId: project.speciesLibrary.find((s) => s.id === 'maple')?.id ?? 'maple',
    };
  });

  const patch = (next: Partial<LaminationConfig>) => setConfig((c) => ({ ...c, ...next }));

  const result = useMemo(
    () => calculateLamination(config, project.settings),
    [config, project.settings],
  );

  return (
    <section className="panel">
      <div className="panel__header-row">
        <div>
          <h3 className="panel__subheading">
            <Layers size={15} style={{ verticalAlign: -2, marginRight: 4 }} />
            Compound Lamination Planner
          </h3>
          <p className="panel__sub">
            Face-glue a strip stack, slice it at an angle, and get a kerf-compensated cut list for
            feature rings.
          </p>
        </div>
        <span className="mono hint-text">{fmt(result.slicePitch)} pitch</span>
      </div>

      <div className="segmented-control">
        {PRESET_LABELS.map((p) => (
          <button
            key={p.value}
            type="button"
            className={`segmented-control__btn ${config.preset === p.value ? 'is-active' : ''}`}
            onClick={() => patch({ preset: p.value })}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="form-grid" style={{ marginTop: '0.75rem' }}>
        <label className="field">
          <span>Target Ring Height ({unit})</span>
          <input
            type="number"
            min={0.25}
            step={unit === 'mm' ? 1 : 0.0625}
            value={Number(fromInches(config.ringHeight, unit).toFixed(3))}
            onChange={(e) => patch({ ringHeight: toInches(Number(e.target.value), unit) })}
          />
        </label>
        <label className="field">
          <span>Ring Segments</span>
          <input
            type="number"
            min={3}
            step={1}
            value={config.segments}
            onChange={(e) =>
              patch({ segments: Math.max(3, Math.round(Number(e.target.value) || 3)) })
            }
          />
        </label>
        <label className="field">
          <span>Slice Angle (°)</span>
          <input
            type="number"
            min={15}
            max={75}
            step={1}
            value={config.sliceAngleDeg}
            onChange={(e) => patch({ sliceAngleDeg: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>Strip Thickness ({unit})</span>
          <input
            type="number"
            min={0.03}
            step={unit === 'mm' ? 1 : 0.0625}
            value={Number(fromInches(config.stripThickness, unit).toFixed(3))}
            onChange={(e) => patch({ stripThickness: toInches(Number(e.target.value), unit) })}
          />
        </label>
        <label className="field">
          <span>Accent Thickness ({unit})</span>
          <input
            type="number"
            min={0.02}
            step={unit === 'mm' ? 1 : 0.0625}
            value={Number(fromInches(config.accentThickness, unit).toFixed(3))}
            onChange={(e) => patch({ accentThickness: toInches(Number(e.target.value), unit) })}
          />
        </label>
        <label className="field">
          <span>Quick-fill from Ring</span>
          <div className="chip-row">
            {featureRings.map((m) => (
              <button
                key={m.ringId}
                type="button"
                className={`chip ${config.segments === m.segments && Math.abs(config.ringHeight - m.height) < 0.005 ? 'chip--active' : ''}`}
                onClick={() => patch({ ringHeight: m.height, segments: m.segments })}
              >
                R{m.index} · {m.segments}
              </button>
            ))}
          </div>
        </label>
      </div>

      <div className="form-grid" style={{ marginTop: '0.75rem' }}>
        <label className="field">
          <span>Primary Species</span>
          <select
            value={config.primarySpeciesId}
            onChange={(e) => patch({ primarySpeciesId: e.target.value })}
          >
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Accent Species</span>
          <select
            value={config.accentSpeciesId}
            onChange={(e) => patch({ accentSpeciesId: e.target.value })}
          >
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--full">
          <span>Tertiary Species (knot / tumbling)</span>
          <select
            value={config.tertiarySpeciesId ?? ''}
            onChange={(e) => patch({ tertiarySpeciesId: e.target.value })}
          >
            <option value="">— Same as accent —</option>
            {project.speciesLibrary.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="lam-preview-grid">
        <div>
          <h4 className="panel__subheading" style={{ marginTop: '0.8rem' }}>
            Strip Stack (end-grain)
          </h4>
          <div className="lam-stack-bar" aria-label="Strip stack cross-section">
            {result.layers.map((layer, idx) => {
              const sp = findSpecies(project.speciesLibrary, layer.speciesId);
              return (
                <div
                  key={`${layer.speciesId}-${idx}`}
                  className="lam-stack-layer"
                  style={{
                    minHeight: `${Math.max(10, (layer.thickness / result.stackHeight) * 160)}px`,
                    backgroundColor: sp.colorHex,
                  }}
                  title={`${sp.name} · ${fmt(layer.thickness)}`}
                >
                  {sp.name} · {fmt(layer.thickness)}
                </div>
              );
            })}
          </div>
          <div className="hint-text mono" style={{ marginTop: '0.4rem' }}>
            Stack depth {fmt(result.stackHeight)} · slice at {formatAngle(config.sliceAngleDeg, 1)}
          </div>
        </div>

        <div>
          <h4 className="panel__subheading" style={{ marginTop: '0.8rem' }}>
            Sliced Face Preview
          </h4>
          <svg
            viewBox={`0 0 ${result.preview.width} ${result.preview.height}`}
            className="lam-preview-svg"
            role="img"
            aria-label={`${config.preset} lamination preview`}
          >
            {result.preview.cells.map((cell, idx) => {
              const sp = findSpecies(project.speciesLibrary, cell.speciesId);
              return (
                <polygon
                  key={idx}
                  points={cell.points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ')}
                  fill={sp.colorHex}
                  stroke={sp.secondaryHex}
                  strokeWidth={0.015}
                  className="lam-cell"
                />
              );
            })}
          </svg>
        </div>
      </div>

      <div className="stat-grid stat-grid--compact" style={{ marginTop: '0.9rem' }}>
        <div className="stat-card">
          <div className="stat-card__label">Slice Pitch</div>
          <div className="stat-card__value">{fmt(result.slicePitch)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Slices / Segments</div>
          <div className="stat-card__value">{result.sliceCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Block Length</div>
          <div className="stat-card__value">{fmt(result.blockLength)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Block Width</div>
          <div className="stat-card__value">{fmt(result.blockWidth)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Strip (kerf +)</div>
          <div className="stat-card__value">{fmt(result.totalStripLength)}</div>
        </div>
      </div>

      <div className="species-tags" style={{ marginTop: '0.7rem' }}>
        {Object.entries(result.lengthBySpecies).map(([speciesId, inches]) => {
          const sp = findSpecies(project.speciesLibrary, speciesId);
          return (
            <span key={speciesId} className="species-mini">
              <span className="swatch" style={{ backgroundColor: sp.colorHex }} />
              <span>
                {sp.name} · {fmt(inches)} linear
              </span>
            </span>
          );
        })}
      </div>
    </section>
  );
}
