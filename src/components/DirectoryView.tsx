import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  PlusCircle,
  ChevronRight,
  ChevronDown,
  UserCheck,
  Baby,
  Scale,
  Ruler,
  Dna,
} from 'lucide-react';
import { AnimalProfile, LoadedOntologyMeta } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';
import { AnteaterHeroSvg } from './AnteaterHeroSvg';

interface Props {
  ontologies: LoadedOntologyMeta[];
  animals: AnimalProfile[];
  totalInferred: number;
  scientificMode: boolean;
  onSelectAnimal: (animal: AnimalProfile) => void;
  onGoUpload: () => void;
  onGoMapWithSource: (sourceId: string) => void;
}

const ORGANISM_ICONS: Record<string, string> = {
  Mamífero: '🐾',
  Ave: '🦅',
  Anfibio: '🐸',
  Reptil: '🦎',
  Pez: '🐟',
  Invertebrado: '🦋',
  Vertebrado: '🦴',
  Animal: '🌿',
};

export const DirectoryView: React.FC<Props> = ({
  ontologies,
  animals,
  totalInferred,
  scientificMode,
  onSelectAnimal,
  onGoUpload,
  onGoMapWithSource,
}) => {
  const [organismFilter, setOrganismFilter] = useState<string>('all');
  const [collapsedOnts, setCollapsedOnts] = useState<Record<string, boolean>>({});
  const [expandedAuthorId, setExpandedAuthorId] = useState<string | null>(null);

  const memberOntologies = ontologies.filter((o) => !o.isCore);
  const totalClasses = ontologies.reduce((acc, o) => acc + o.classCount, 0);

  // Dynamic organism groups present across loaded ontologies
  const organismGroups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of animals) {
      counts.set(a.organismGroup, (counts.get(a.organismGroup) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [animals]);

  const statusBadge = (o: LoadedOntologyMeta) => {
    if (o.validation.status === 'consistent') {
      return (
        <span className="badge badge-green">
          <CheckCircle2 size={12} /> OWL {o.validation.score}%
        </span>
      );
    }
    if (o.validation.status === 'warnings') {
      return (
        <span className="badge badge-amber">
          <AlertTriangle size={12} /> Avisos {o.validation.score}%
        </span>
      );
    }
    return (
      <span className="badge badge-red">
        <XCircle size={12} /> Revisar ({o.validation.score}%)
      </span>
    );
  };

  const toggleGroup = (id: string) => {
    setCollapsedOnts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div>
      {/* Kid-Friendly Hero Banner */}
      <div className="hero-card">
        <AnteaterHeroSvg size={90} />
        <div className="hero-text">
          <h2>¡Hola, Explorador!</h2>
          <p>
            Explora los <strong>organismos animales</strong> y las <strong>especies</strong> de tu equipo con fotos reales, datos de crías e inferencias OWL.
          </p>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={onGoUpload}>
              <PlusCircle size={14} /> Subir .OWL + Fotos
            </button>
          </div>
        </div>
      </div>

      {/* Live Knowledge Base Counters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7, marginBottom: 14 }}>
        <div className="stat-pill" style={{ padding: '8px 4px' }}>
          <div className="stat-value" style={{ fontSize: '1.15rem' }}>{memberOntologies.length}</div>
          <div className="stat-label" style={{ fontSize: '0.64rem' }}>Grupos</div>
        </div>
        <div className="stat-pill" style={{ padding: '8px 4px' }}>
          <div className="stat-value" style={{ fontSize: '1.15rem', color: '#0d9488' }}>{animals.length}</div>
          <div className="stat-label" style={{ fontSize: '0.64rem' }}>Especies</div>
        </div>
        <div className="stat-pill" style={{ padding: '8px 4px' }}>
          <div className="stat-value" style={{ fontSize: '1.15rem', color: '#0284c7' }}>{totalClasses}</div>
          <div className="stat-label" style={{ fontSize: '0.64rem' }}>Clases</div>
        </div>
        <div className="stat-pill" style={{ padding: '8px 4px' }}>
          <div className="stat-value" style={{ fontSize: '1.15rem', color: '#7c3aed' }}>✨{totalInferred}</div>
          <div className="stat-label" style={{ fontSize: '0.64rem' }}>Inferidas</div>
        </div>
      </div>

      {/* Main Organism Classification Filter Bar */}
      <div className="card" style={{ padding: 11, marginBottom: 14 }}>
        <div style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 7, display: 'flex', alignItems: 'center', gap: 5 }}>
          <Dna size={14} color="#0284c7" /> CLASIFICACIÓN PRINCIPAL DE ORGANISMOS
        </div>
        <div className="chip-group">
          <button
            className={`chip ${organismFilter === 'all' ? 'selected' : ''}`}
            onClick={() => setOrganismFilter('all')}
          >
            🌍 Todos ({animals.length})
          </button>
          {organismGroups.map(([grp, cnt]) => (
            <button
              key={grp}
              className={`chip ${organismFilter === grp ? 'selected' : ''}`}
              onClick={() => setOrganismFilter(grp)}
            >
              {ORGANISM_ICONS[grp] || '🐾'} {grp} ({cnt})
            </button>
          ))}
        </div>
      </div>

      {/* Structured Sections: Ontology Group -> Its Specific Species */}
      <div className="section-header" style={{ marginTop: 6 }}>
        <h3 className="section-title">🦁 Catálogo Estructurado por Animal y Especies</h3>
      </div>

      {memberOntologies.map((ont) => {
        const ontAnimals = animals.filter(
          (a) => a.sourceId === ont.id && (organismFilter === 'all' || a.organismGroup === organismFilter)
        );
        if (organismFilter !== 'all' && ontAnimals.length === 0) return null;

        const isCollapsed = Boolean(collapsedOnts[ont.id]);
        const isAuthorExpanded = expandedAuthorId === ont.id;
        const mainOrganismLabel = ontAnimals[0]
          ? ontAnimals[0].organismPath.slice(0, 4).join(' › ')
          : 'Organismo › Animal';

        return (
          <section
            key={ont.id}
            style={{
              background: '#ffffff',
              border: `2px solid ${ont.accentColor}44`,
              borderRadius: 22,
              marginBottom: 16,
              overflow: 'hidden',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {/* Group Header Banner */}
            <div
              style={{
                background: `linear-gradient(135deg, ${ont.accentColor}16 0%, #f8fdf9 100%)`,
                padding: '13px 14px',
                borderBottom: isCollapsed ? 'none' : '1.5px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <AnimalAvatar
                  imageUrl={ont.imageUrl || ontAnimals[0]?.imageUrl}
                  label={ont.animalName}
                  fallbackEmoji={ont.emoji}
                  size={56}
                  borderColor={ont.accentColor}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <h3 style={{ fontSize: '1.08rem', color: 'var(--ink)' }}>{ont.animalName}</h3>
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ padding: '4px 7px' }}
                      onClick={() => toggleGroup(ont.id)}
                      aria-label={isCollapsed ? 'Expandir especies' : 'Contraer especies'}
                    >
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>

                  {/* Main Organism Classification Path */}
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', marginTop: 2 }}>
                    🧬 {mainOrganismLabel}
                  </div>

                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 700, marginTop: 2 }}>
                    👤 {ont.author} · <strong>{ontAnimals.length} {ontAnimals.length === 1 ? 'especie' : 'especies'}</strong>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                    {statusBadge(ont)}
                    <span className="badge badge-purple">✨ {ont.inferredCount} inferidas</span>
                  </div>
                </div>
              </div>

              {/* Group Action Buttons */}
              <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn btn-soft btn-sm" onClick={() => onGoMapWithSource(ont.id)}>
                  🗺️ Ver Grafo WebVOWL
                </button>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setExpandedAuthorId(isAuthorExpanded ? null : ont.id)}
                >
                  <UserCheck size={14} /> Ficha autoría
                </button>
              </div>

              {isAuthorExpanded && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 10,
                    background: '#ffffff',
                    borderRadius: 12,
                    border: '1.5px solid #e2e8f0',
                    fontSize: '0.77rem',
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>📋 {ont.title}</div>
                  <p style={{ margin: '0 0 8px', color: '#475569' }}>{ont.comment || 'Ontología de integrante.'}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 6 }}>
                    <div>• Archivo: <strong>{ont.fileName}</strong></div>
                    <div>• Clases OWL: <strong>{ont.classCount}</strong></div>
                    <div>• Axiomas OWL: <strong>{ont.axiomCount}</strong></div>
                    <div>• Formato: <strong>{ont.format.toUpperCase()}</strong></div>
                  </div>
                  {scientificMode && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                      {ont.validation.checks.map((ck) => (
                        <div key={ck.id}>
                          <span>{ck.passed ? '✅' : '⚠️'}</span> <strong>{ck.label}:</strong> {ck.detail}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Nested Specific Species List */}
            {!isCollapsed && (
              <div style={{ padding: '10px 12px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {ontAnimals.length === 0 ? (
                  <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: 4 }}>
                    No se detectaron ejemplares de <code>core:Animal</code> en este archivo.
                  </p>
                ) : (
                  ontAnimals.map((animal) => (
                    <div
                      key={animal.uri}
                      onClick={() => onSelectAnimal(animal)}
                      style={{
                        background: '#f8fdf9',
                        border: '1.5px solid var(--border)',
                        borderRadius: 16,
                        padding: 11,
                        cursor: 'pointer',
                        transition: 'transform 0.14s ease, border-color 0.14s ease',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                        {/* Specific Species Photo */}
                        <AnimalAvatar
                          imageUrl={animal.imageUrl}
                          label={animal.label}
                          fallbackEmoji={animal.emoji}
                          size={62}
                          borderColor="#86efac"
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <div>
                              <h4 style={{ fontSize: '0.96rem', color: 'var(--ink)', lineHeight: 1.2 }}>
                                {animal.label}
                              </h4>
                              {animal.scientificName && (
                                <div className="sci-name">{animal.scientificName}</div>
                              )}
                            </div>
                            <ChevronRight size={17} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
                          </div>

                          {/* Important Biological Data Pills (Weight, Height, Offspring, Conservation) */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
                            {animal.weightKg !== undefined && (
                              <span className="badge badge-gray">
                                <Scale size={11} /> {animal.weightKg} kg
                              </span>
                            )}
                            {animal.heightCm !== undefined && (
                              <span className="badge badge-gray">
                                <Ruler size={11} /> {animal.heightCm} cm
                              </span>
                            )}
                            {animal.offspringCount !== undefined && (
                              <span className="badge badge-sky">
                                <Baby size={11} /> {animal.offspringCount} {animal.offspringCount === 1 ? 'cría' : 'crías'}
                              </span>
                            )}
                            {animal.conservation && (
                              <span
                                className={`badge ${
                                  animal.conservation.level === 'least'
                                    ? 'badge-green'
                                    : animal.conservation.level === 'vulnerable'
                                    ? 'badge-amber'
                                    : 'badge-red'
                                }`}
                              >
                                {animal.conservation.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Inferred Classes Preview */}
                      {animal.inferredClasses.length > 0 && (
                        <div className="inference-ribbon" style={{ marginTop: 8, padding: '5px 9px' }}>
                          <Sparkles size={13} color="#7c3aed" />
                          <span>Inferido:</span>
                          {animal.inferredClasses.slice(0, 2).map((inf) => (
                            <span key={inf.classUri} className="badge badge-purple" style={{ padding: '2px 8px', fontSize: '0.68rem' }}>
                              {inf.classLabel}
                            </span>
                          ))}
                          {animal.inferredClasses.length > 2 && (
                            <span style={{ fontSize: '0.69rem' }}>+{animal.inferredClasses.length - 2}</span>
                          )}
                        </div>
                      )}

                      {scientificMode && (
                        <div style={{ marginTop: 6 }}>
                          <span className="uri-tag">:{animal.shortName}</span>{' '}
                          <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                            ({animal.organismPath.join(' › ')})
                          </span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        );
      })}

      {/* Ready-for-teammates placeholder card */}
      {memberOntologies.length === 1 && (
        <div
          className="card"
          style={{
            borderStyle: 'dashed',
            borderColor: '#86efac',
            background: '#f8fdf9',
            textAlign: 'center',
            padding: 14,
          }}
        >
          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#166534' }}>
            🧩 Espacio listo para los animales de tus compañeros
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '4px 0 10px' }}>
            Al subir un archivo <code>.owl</code> en la pestaña <strong>.OWL</strong>, ZooTec detecta sus especies automáticamente y permite asignar una foto a cada una.
          </p>
          <button className="btn btn-soft btn-sm" onClick={onGoUpload}>
            <PlusCircle size={14} /> Subir archivo .OWL y fotos
          </button>
        </div>
      )}
    </div>
  );
};
