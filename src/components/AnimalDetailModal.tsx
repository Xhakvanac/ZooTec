import React, { useState } from 'react';
import { Sparkles, X, ShieldAlert, Scale, Heart, Ruler, MapPin, Link2, Code2, Lightbulb } from 'lucide-react';
import { getShortName, TripleStore } from '../semantic/tripleStore';
import { AnimalProfile } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';

interface Props {
  animal: AnimalProfile;
  store: TripleStore;
  scientificMode: boolean;
  onClose: () => void;
}

function weightComparison(kg?: number): string {
  if (kg === undefined) return '';
  if (kg >= 30) return '¡Como una bicicleta eléctrica o un perro grande!';
  if (kg >= 10) return '¡Como una mochila escolar muy llena!';
  if (kg >= 3) return '¡Como un gatito doméstico!';
  return '¡Menos que una botella de agua de 500 ml!';
}

export const AnimalDetailModal: React.FC<Props> = ({ animal, store, scientificMode, onClose }) => {
  const [selectedNodeUri, setSelectedNodeUri] = useState<string | null>(null);
  const [showTriples, setShowTriples] = useState(false);

  const conservationBadge = () => {
    if (!animal.conservation) return null;
    const map = {
      critical: { cls: 'badge-red', icon: '🔴' },
      endangered: { cls: 'badge-red', icon: '🟠' },
      vulnerable: { cls: 'badge-amber', icon: '🟡' },
      least: { cls: 'badge-green', icon: '🟢' },
      other: { cls: 'badge-gray', icon: '⚪' },
    }[animal.conservation.level];
    return (
      <span className={`badge ${map.cls}`}>
        {map.icon} {animal.conservation.label}
      </span>
    );
  };

  const subjTriples = store.getBySubject(animal.uri, true);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <AnimalAvatar
              imageUrl={animal.imageUrl}
              label={animal.label}
              fallbackEmoji={animal.emoji}
              size={68}
            />
            <div>
              <h2 style={{ fontSize: '1.25rem' }}>{animal.label}</h2>
              {animal.scientificName && <div className="sci-name">{animal.scientificName}</div>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {conservationBadge()}
                <span className="badge badge-sky">👤 {animal.author}</span>
              </div>
            </div>
          </div>
          <button
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Cerrar ficha"
            style={{ borderRadius: '50%', width: 34, height: 34, padding: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {scientificMode && (
          <div style={{ marginTop: 10 }}>
            <span className="uri-tag">URI: {animal.uri}</span>
          </div>
        )}

        {/* Main Organism Classification Breadcrumb */}
        <div
          style={{
            marginTop: 10,
            padding: '7px 10px',
            background: '#ecfdf5',
            border: '1.5px solid #bbf7d0',
            borderRadius: 12,
            fontSize: '0.75rem',
            fontWeight: 800,
            color: '#166534',
          }}
        >
          🧬 Clasificación de Organismo: {animal.organismPath.join(' › ')}
        </div>

        {/* Description */}
        {animal.comment && (
          <p style={{ fontSize: '0.9rem', lineHeight: 1.5, color: '#244032', margin: '12px 0' }}>
            {animal.comment}
          </p>
        )}

        {/* Fun Fact Box */}
        {animal.funFact && (
          <div
            style={{
              background: 'linear-gradient(135deg, #fef9c3, #ffedd5)',
              border: '2px solid #fde68a',
              borderRadius: 16,
              padding: 12,
              marginBottom: 14,
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
            }}
          >
            <Lightbulb size={20} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: '0.82rem', color: '#92400e', display: 'block', marginBottom: 2 }}>
                ¿Sabías qué?
              </strong>
              <span style={{ fontSize: '0.84rem', color: '#78350f', lineHeight: 1.4 }}>{animal.funFact}</span>
            </div>
          </div>
        )}

        {/* Numeric Data Properties (XSD) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
          {animal.weightKg !== undefined && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#0284c7', fontSize: '0.72rem', fontWeight: 800 }}>
                <Scale size={14} /> PESO PROMEDIO
              </div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: 3 }}>
                {animal.weightKg} kg
              </div>
              <div style={{ fontSize: '0.69rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                {weightComparison(animal.weightKg)}
              </div>
            </div>
          )}
          {animal.lifespanYears !== undefined && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#e11d48', fontSize: '0.72rem', fontWeight: 800 }}>
                <Heart size={14} /> ESPERANZA DE VIDA
              </div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: 3 }}>
                {animal.lifespanYears} años
              </div>
              <div style={{ fontSize: '0.69rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                En estado silvestre
              </div>
            </div>
          )}
          {animal.heightCm !== undefined && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#0d9488', fontSize: '0.72rem', fontWeight: 800 }}>
                <Ruler size={14} /> ALTURA PROMEDIO
              </div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: 3 }}>
                {animal.heightCm} cm
              </div>
              <div style={{ fontSize: '0.69rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                Hasta el hombro / lomo
              </div>
            </div>
          )}
          {animal.lengthCm !== undefined && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#16a34a', fontSize: '0.72rem', fontWeight: 800 }}>
                <Ruler size={14} /> LONGITUD
              </div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: 3 }}>
                {animal.lengthCm} cm
              </div>
              <div style={{ fontSize: '0.69rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                Del hocico a la cola
              </div>
            </div>
          )}
          {animal.sex && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#7c3aed', fontSize: '0.72rem', fontWeight: 800 }}>
                ⚥ SEXO
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.82rem', marginTop: 4, color: 'var(--ink)' }}>
                {animal.sex}
              </div>
            </div>
          )}
          {animal.region && (
            <div className="stat-pill" style={{ textAlign: 'left', padding: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#d97706', fontSize: '0.72rem', fontWeight: 800 }}>
                <MapPin size={14} /> REGIÓN
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.82rem', marginTop: 4, color: 'var(--ink)' }}>
                {animal.region}
              </div>
            </div>
          )}
        </div>

        {/* Reproduction & Offspring Card */}
        {(animal.reproduction ||
          animal.gestationDays !== undefined ||
          animal.offspringCount !== undefined ||
          animal.offspringCare) && (
          <div
            style={{
              background: '#f0f9ff',
              border: '2px solid #bae6fd',
              borderRadius: 16,
              padding: 12,
              marginBottom: 14,
            }}
          >
            <strong style={{ fontSize: '0.88rem', color: '#0369a1', display: 'block', marginBottom: 6 }}>
              🐣 Reproducción y Crías
            </strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 7 }}>
              {animal.offspringCount !== undefined && (
                <span className="badge badge-green" style={{ fontSize: '0.78rem', padding: '5px 10px' }}>
                  👶 Número de crías: {animal.offspringCount} por {animal.reproduction?.classUris.some((c) => c.endsWith('#Oviparo')) ? 'puesta' : 'camada'}
                </span>
              )}
              {animal.gestationDays !== undefined && (
                <span className="badge badge-sky" style={{ fontSize: '0.78rem', padding: '5px 10px' }}>
                  📅 Gestación/incubación: {animal.gestationDays} días
                </span>
              )}
            </div>
            {animal.reproduction && (
              <div style={{ fontSize: '0.81rem', color: '#0c4a6e', marginBottom: 5 }}>
                <strong>{animal.reproduction.label}:</strong> {animal.reproduction.comment}
              </div>
            )}
            {animal.offspringCare && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #bae6fd',
                  borderRadius: 11,
                  padding: '8px 10px',
                  fontSize: '0.8rem',
                  color: '#0c4a6e',
                  lineHeight: 1.38,
                }}
              >
                <strong>💛 Cuidado de las crías:</strong> {animal.offspringCare}
              </div>
            )}
          </div>
        )}

        {/* Automatic OWL Inferences */}
        <div
          style={{
            background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
            border: '2px solid #c4b5fd',
            borderRadius: 18,
            padding: 13,
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <Sparkles size={18} color="#7c3aed" />
            <h3 style={{ fontSize: '0.96rem', color: '#4c1d95' }}>
              Descubrimientos del Cerebro Lógico ({animal.inferredClasses.length})
            </h3>
          </div>
          {animal.inferredClasses.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#5b21b6' }}>
              No se dispararon clases equivalentes adicionales para este individuo.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {animal.inferredClasses.map((inf) => (
                <div
                  key={inf.classUri}
                  style={{
                    background: '#ffffff',
                    borderRadius: 13,
                    padding: '9px 11px',
                    border: '1.5px solid #ddd6fe',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <strong style={{ fontSize: '0.85rem', color: '#5b21b6' }}>✨ {inf.classLabel}</strong>
                    <span className="badge badge-purple">{inf.rule}</span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '0.79rem', color: '#3b0764', lineHeight: 1.38 }}>
                    {inf.explanationKid}
                  </p>
                  {scientificMode && (
                    <div className="uri-tag" style={{ marginTop: 5 }}>
                      {inf.explanationTech}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Physical Superpowers */}
        {animal.features.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: 8 }}>⚡ Superpoderes Físicos</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {animal.features.map((f) => (
                <div
                  key={f.uri}
                  style={{
                    background: '#f8fdf9',
                    border: '1.5px solid var(--border)',
                    borderRadius: 13,
                    padding: '8px 11px',
                  }}
                >
                  <strong style={{ fontSize: '0.84rem', color: '#14532d' }}>{f.label}</strong>
                  {f.comment && (
                    <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{f.comment}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Semantic Relationships */}
        <div style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Link2 size={16} color="#16a34a" /> Relaciones Semánticas (Toca para ver detalles)
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {animal.relations.map((r, idx) => (
              <div
                key={`${r.predicateUri}_${r.objectUri}_${idx}`}
                onClick={() => setSelectedNodeUri(selectedNodeUri === r.objectUri ? null : r.objectUri)}
                style={{
                  background: selectedNodeUri === r.objectUri ? '#ecfdf5' : '#ffffff',
                  border: '1.5px solid var(--border)',
                  borderRadius: 12,
                  padding: '8px 10px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
                    {r.predicateLabel} →
                  </span>
                  <strong style={{ fontSize: '0.84rem', color: '#075985' }}>{r.objectLabel}</strong>
                  {r.inferred && <span className="badge badge-purple">Inferida</span>}
                </div>
                {selectedNodeUri === r.objectUri && (
                  <div style={{ marginTop: 6, fontSize: '0.77rem', color: '#1e462f' }}>
                    {r.objectComment || 'Recurso semántico de la ontología.'}
                    {scientificMode && (
                      <div style={{ marginTop: 4 }}>
                        <span className="uri-tag">
                          :{getShortName(r.predicateUri)} → :{getShortName(r.objectUri)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Full Hierarchy Classes */}
        <div style={{ marginBottom: 12 }}>
          <h3 style={{ fontSize: '0.9rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={15} color="#0284c7" /> Clasificación Ontológica (TBox)
          </h3>
          <div className="chip-group">
            {animal.allClasses.map((c) => (
              <span key={c.uri} className={`badge ${c.inferred ? 'badge-purple' : 'badge-green'}`}>
                {c.inferred ? '✨ ' : ''}
                {c.label}
              </span>
            ))}
          </div>
        </div>

        {/* Scientific Triple Inspector */}
        {scientificMode && (
          <div style={{ marginTop: 12 }}>
            <button
              className="btn btn-outline btn-sm"
              style={{ width: '100%' }}
              onClick={() => setShowTriples(!showTriples)}
            >
              <Code2 size={15} /> {showTriples ? 'Ocultar' : 'Ver'} Tripletas RDF del Individuo ({subjTriples.length})
            </button>
            {showTriples && (
              <div className="code-box" style={{ marginTop: 8 }}>
                {subjTriples.map((t, i) => (
                  <div key={i} style={{ marginBottom: 4 }}>
                    <span style={{ color: '#93c5fd' }}>:{getShortName(t.subject)}</span>{' '}
                    <span style={{ color: '#fde047' }}>:{getShortName(t.predicate)}</span>{' '}
                    <span style={{ color: t.isLiteral ? '#86efac' : '#f9a8d4' }}>
                      {t.isLiteral ? `"${t.object}"` : `:${getShortName(t.object)}`}
                    </span>
                    {t.inferred && <span style={{ color: '#c4b5fd' }}> [INFERIDA: {t.rule}]</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
