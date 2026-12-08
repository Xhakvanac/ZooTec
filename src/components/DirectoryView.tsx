import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Sparkles, PlusCircle, ChevronRight, UserCheck } from 'lucide-react';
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

export const DirectoryView: React.FC<Props> = ({
  ontologies,
  animals,
  totalInferred,
  scientificMode,
  onSelectAnimal,
  onGoUpload,
  onGoMapWithSource,
}) => {
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [expandedAuthorId, setExpandedAuthorId] = useState<string | null>(null);

  const memberOntologies = ontologies.filter((o) => !o.isCore);
  const totalClasses = ontologies.reduce((acc, o) => acc + o.classCount, 0);

  const filteredAnimals =
    selectedSource === 'all' ? animals : animals.filter((a) => a.sourceId === selectedSource);

  const statusBadge = (o: LoadedOntologyMeta) => {
    if (o.validation.status === 'consistent') {
      return (
        <span className="badge badge-green">
          <CheckCircle2 size={13} /> OWL Consistente ({o.validation.score}%)
        </span>
      );
    }
    if (o.validation.status === 'warnings') {
      return (
        <span className="badge badge-amber">
          <AlertTriangle size={13} /> Con avisos ({o.validation.score}%)
        </span>
      );
    }
    return (
      <span className="badge badge-red">
        <XCircle size={13} /> Revisar consistencia
      </span>
    );
  };

  return (
    <div>
      {/* Kid-Friendly Hero Banner */}
      <div className="hero-card">
        <AnteaterHeroSvg size={94} />
        <div className="hero-text">
          <h2>¡Hola, Explorador!</h2>
          <p>
            Descubre los secretos del <strong>Oso Hormiguero</strong> y los animales de tus compañeros usando{' '}
            <strong>ontologías inteligentes</strong>.
          </p>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={onGoUpload}>
              <PlusCircle size={14} /> Agregar .OWL de compañero
            </button>
          </div>
        </div>
      </div>

      {/* Live Knowledge Base Counters */}
      <div className="stats-row">
        <div className="stat-pill">
          <div className="stat-value">{animals.length}</div>
          <div className="stat-label">Ejemplares</div>
        </div>
        <div className="stat-pill">
          <div className="stat-value" style={{ color: '#0284c7' }}>
            {totalClasses}
          </div>
          <div className="stat-label">Clases OWL</div>
        </div>
        <div className="stat-pill">
          <div className="stat-value" style={{ color: '#7c3aed' }}>
            ✨ {totalInferred}
          </div>
          <div className="stat-label">Inferencias</div>
        </div>
      </div>

      {/* Directory of Group Members / Ontologies (UC-01 & UC-07) */}
      <div className="section-header">
        <h3 className="section-title">👥 Directorio de Integrantes ({memberOntologies.length})</h3>
        {selectedSource !== 'all' && (
          <button className="btn btn-soft btn-sm" onClick={() => setSelectedSource('all')}>
            Ver todos
          </button>
        )}
      </div>

      {memberOntologies.map((ont) => {
        const isSelected = selectedSource === ont.id;
        const isAuthorExpanded = expandedAuthorId === ont.id;
        const countAnimals = animals.filter((a) => a.sourceId === ont.id).length;
        return (
          <div
            key={ont.id}
            className="card"
            style={{
              borderColor: isSelected ? ont.accentColor : undefined,
              background: isSelected ? '#f0fdf4' : '#ffffff',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AnimalAvatar
                imageUrl={ont.imageUrl}
                label={ont.animalName}
                fallbackEmoji={ont.emoji}
                size={58}
                borderColor={ont.accentColor}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <h3 style={{ fontSize: '1.02rem' }}>{ont.animalName}</h3>
                  <span className="badge badge-sky">{ont.format.toUpperCase()}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 700, marginTop: 2 }}>
                  👤 {ont.author} · <span style={{ fontWeight: 600 }}>{ont.fileName}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
                  {statusBadge(ont)}
                  <span className="badge badge-gray">{ont.classCount} clases</span>
                  <span className="badge badge-gray">{countAnimals} animales</span>
                  <span className="badge badge-purple">✨ {ont.inferredCount} inferidas</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 7, marginTop: 11, flexWrap: 'wrap' }}>
              <button
                className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-soft'}`}
                onClick={() => setSelectedSource(isSelected ? 'all' : ont.id)}
              >
                {isSelected ? '✓ Filtrando' : 'Ver ejemplares'}
              </button>
              <button className="btn btn-outline btn-sm" onClick={() => onGoMapWithSource(ont.id)}>
                🗺️ Ver Grafo / Árbol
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
                  background: '#f8fafc',
                  borderRadius: 12,
                  border: '1.5px solid #e2e8f0',
                  fontSize: '0.78rem',
                }}
              >
                <div style={{ fontWeight: 800, marginBottom: 4 }}>📋 {ont.title}</div>
                <p style={{ margin: '0 0 8px', color: '#475569' }}>{ont.comment || 'Ontología de integrante.'}</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                  <div>• Clases declaradas: <strong>{ont.classCount}</strong></div>
                  <div>• Individuos totales: <strong>{ont.individualCount}</strong></div>
                  <div>• Axiomas OWL: <strong>{ont.axiomCount}</strong></div>
                  <div>• Rol: <strong>{ont.role}</strong></div>
                </div>
                {scientificMode && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {ont.validation.checks.map((ck) => (
                      <div key={ck.id} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span>{ck.passed ? '✅' : '⚠️'}</span>
                        <span>
                          <strong>{ck.label}:</strong> {ck.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Ready-for-teammates placeholder card if only 1 member loaded */}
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
            🧩 Plantilla lista para el resto del equipo
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '4px 0 10px' }}>
            Cada compañero solo necesita subir su archivo <code>animal_apellido.owl</code> para que aparezca aquí, en el grafo, en SPARQL y en la Trivia.
          </p>
          <button className="btn btn-soft btn-sm" onClick={onGoUpload}>
            <PlusCircle size={14} /> Cargar archivo .OWL ahora
          </button>
        </div>
      )}

      {/* Concrete Animal Individuals Catalog */}
      <div className="section-header">
        <h3 className="section-title">🐾 Ejemplares para Explorar ({filteredAnimals.length})</h3>
      </div>

      {filteredAnimals.map((animal) => (
        <div key={animal.uri} className="animal-card" onClick={() => onSelectAnimal(animal)}>
          <div className="animal-card-top">
            <AnimalAvatar
              imageUrl={animal.imageUrl}
              label={animal.label}
              fallbackEmoji={animal.emoji}
              size={56}
            />
            <div className="animal-meta" style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>{animal.label}</h3>
                <ChevronRight size={18} color="#16a34a" />
              </div>
              {animal.scientificName && <div className="sci-name">{animal.scientificName}</div>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {animal.habitats[0] && <span className="badge badge-sky">🌍 {animal.habitats[0].label}</span>}
                {animal.weightKg !== undefined && <span className="badge badge-gray">⚖️ {animal.weightKg} kg</span>}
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

          {animal.inferredClasses.length > 0 && (
            <div className="inference-ribbon">
              <Sparkles size={14} color="#7c3aed" />
              <span>Inferido:</span>
              {animal.inferredClasses.slice(0, 2).map((inf) => (
                <span key={inf.classUri} className="badge badge-purple">
                  {inf.classLabel}
                </span>
              ))}
              {animal.inferredClasses.length > 2 && (
                <span style={{ fontSize: '0.72rem' }}>+{animal.inferredClasses.length - 2} más</span>
              )}
            </div>
          )}

          {scientificMode && (
            <div style={{ marginTop: 7 }}>
              <span className="uri-tag">:{animal.shortName}</span>{' '}
              <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                ({animal.explicitClasses.map((c) => c.label).join(', ')})
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
