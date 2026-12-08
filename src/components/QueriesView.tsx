import React, { useMemo, useState } from 'react';
import { Search, Sparkles, Terminal, Play, Filter, BrainCircuit, ChevronRight } from 'lucide-react';
import { executeSparql, SPARQL_PRESETS } from '../semantic/sparqlEngine';
import { getShortName, TripleStore } from '../semantic/tripleStore';
import { AnimalProfile, SparqlResult } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';

interface Props {
  store: TripleStore;
  animals: AnimalProfile[];
  scientificMode: boolean;
  onSelectAnimal: (animal: AnimalProfile) => void;
}

export const QueriesView: React.FC<Props> = ({ store, animals, scientificMode, onSelectAnimal }) => {
  const [subTab, setSubTab] = useState<'detective' | 'sparql'>('detective');

  // Visual Semantic Detective Filters
  const [searchText, setSearchText] = useState('');
  const [dietFilter, setDietFilter] = useState<string>('all');
  const [habitatFilter, setHabitatFilter] = useState<string>('all');
  const [conservationFilter, setConservationFilter] = useState<string>('all');
  const [inferredClassFilter, setInferredClassFilter] = useState<string>('all');
  const [minWeight, setMinWeight] = useState<number>(0);
  const [combineMode, setCombineMode] = useState<'AND' | 'OR'>('AND');
  const [useReasoner, setUseReasoner] = useState<boolean>(true);

  // SPARQL Console state
  const [sparqlQuery, setSparqlQuery] = useState<string>(SPARQL_PRESETS[0].query);
  const [sparqlIncludeInferred, setSparqlIncludeInferred] = useState<boolean>(true);
  const [sparqlResult, setSparqlResult] = useState<SparqlResult | null>(() =>
    executeSparql(SPARQL_PRESETS[0].query, store, true)
  );

  // Available dynamic filter options from loaded ontologies
  const availableHabitats = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of animals) {
      for (const h of a.habitats) {
        for (const cUri of h.classUris) {
          const sn = getShortName(cUri);
          if (sn !== 'Habitat') map.set(cUri, store.getLabel(cUri));
        }
      }
    }
    return Array.from(map.entries());
  }, [animals, store]);

  const availableInferredClasses = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of animals) {
      for (const inf of a.inferredClasses) {
        map.set(inf.classUri, inf.classLabel);
      }
    }
    return Array.from(map.entries());
  }, [animals]);

  const filteredResults = useMemo(() => {
    return animals
      .map((a) => {
        const reasons: string[] = [];
        const checks: boolean[] = [];

        if (searchText.trim()) {
          const q = searchText.toLowerCase();
          const ok =
            a.label.toLowerCase().includes(q) ||
            a.scientificName.toLowerCase().includes(q) ||
            a.comment.toLowerCase().includes(q) ||
            (a.region || '').toLowerCase().includes(q);
          checks.push(ok);
          if (ok) reasons.push(`Coincide con "${searchText}"`);
        }

        if (dietFilter !== 'all') {
          const pool = useReasoner
            ? a.dietClasses
            : a.explicitClasses.map((c) => getShortName(c.uri));
          const ok = pool.includes(dietFilter);
          checks.push(ok);
          if (ok) reasons.push(`Dieta ${dietFilter}${useReasoner ? ' (herencia OWL)' : ''}`);
        }

        if (habitatFilter !== 'all') {
          const ok = a.habitats.some((h) => h.classUris.includes(habitatFilter));
          checks.push(ok);
          if (ok) reasons.push(`Hábitat: ${store.getLabel(habitatFilter)}`);
        }

        if (conservationFilter !== 'all') {
          const ok = Boolean(
            a.conservation &&
              a.conservation.classUris.some((c) => getShortName(c) === conservationFilter)
          );
          checks.push(ok);
          if (ok) reasons.push(`Conservación: ${a.conservation?.label}`);
        }

        if (inferredClassFilter !== 'all') {
          const infMatch = useReasoner
            ? a.inferredClasses.find((inf) => inf.classUri === inferredClassFilter)
            : undefined;
          const ok = Boolean(infMatch);
          checks.push(ok);
          if (infMatch) reasons.push(`✨ ${infMatch.explanationKid}`);
        }

        if (minWeight > 0) {
          const ok = typeof a.weightKg === 'number' && a.weightKg >= minWeight;
          checks.push(ok);
          if (ok) reasons.push(`Peso ${a.weightKg} kg ≥ ${minWeight} kg`);
        }

        const matched =
          checks.length === 0
            ? true
            : combineMode === 'AND'
            ? checks.every(Boolean)
            : checks.some(Boolean);

        return { animal: a, matched, reasons };
      })
      .filter((r) => r.matched);
  }, [
    animals,
    searchText,
    dietFilter,
    habitatFilter,
    conservationFilter,
    inferredClassFilter,
    minWeight,
    combineMode,
    useReasoner,
    store,
  ]);

  const handleRunSparql = (queryOverride?: string, inferredOverride?: boolean) => {
    const q = queryOverride ?? sparqlQuery;
    const inf = inferredOverride ?? sparqlIncludeInferred;
    setSparqlResult(executeSparql(q, store, inf));
  };

  const resetFilters = () => {
    setSearchText('');
    setDietFilter('all');
    setHabitatFilter('all');
    setConservationFilter('all');
    setInferredClassFilter('all');
    setMinWeight(0);
    setCombineMode('AND');
  };

  return (
    <div>
      <div className="segmented">
        <button className={subTab === 'detective' ? 'active' : ''} onClick={() => setSubTab('detective')}>
          <Filter size={15} /> Detective Semántico
        </button>
        <button className={subTab === 'sparql' ? 'active' : ''} onClick={() => setSubTab('sparql')}>
          <Terminal size={15} /> SPARQL Avanzado
        </button>
      </div>

      {subTab === 'detective' ? (
        <div>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Search size={17} color="#16a34a" /> Busca por pistas lógicas
              </h3>
              <button className="btn btn-outline btn-sm" onClick={resetFilters}>
                Limpiar
              </button>
            </div>

            {/* Live OWL Reasoner Demonstration Switch */}
            <div
              style={{
                background: useReasoner ? '#f5f3ff' : '#f1f5f9',
                border: `2px solid ${useReasoner ? '#c4b5fd' : '#cbd5e1'}`,
                borderRadius: 14,
                padding: '9px 11px',
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <BrainCircuit size={20} color={useReasoner ? '#7c3aed' : '#64748b'} />
                <div>
                  <strong style={{ fontSize: '0.8rem', color: useReasoner ? '#4c1d95' : '#334155', display: 'block' }}>
                    Razonador OWL: {useReasoner ? 'ACTIVADO ✨' : 'APAGADO (solo explícito)'}
                  </strong>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                    Pruébalo apagándolo para ver el valor de la inferencia ontológica.
                  </span>
                </div>
              </div>
              <button
                className={`btn btn-sm ${useReasoner ? 'btn-purple' : 'btn-outline'}`}
                onClick={() => setUseReasoner(!useReasoner)}
              >
                {useReasoner ? 'ON' : 'OFF'}
              </button>
            </div>

            <input
              type="text"
              className="input-field"
              placeholder="Buscar por nombre, región o palabra clave..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ marginBottom: 11 }}
            />

            {/* Diet Filter */}
            <div style={{ marginBottom: 10 }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--ink-muted)', display: 'block', marginBottom: 5 }}>
                🍽️ TIPO DE DIETA (Jerarquía Carnívoro → Insectívoro → Mirmecófago)
              </label>
              <div className="chip-group">
                {['all', 'Carnivoro', 'Insectivoro', 'Mirmecofago', 'Herbivoro', 'Omnivoro'].map((d) => (
                  <button
                    key={d}
                    className={`chip ${dietFilter === d ? 'selected' : ''}`}
                    onClick={() => setDietFilter(d)}
                  >
                    {d === 'all' ? 'Todas' : d}
                  </button>
                ))}
              </div>
            </div>

            {/* Inferred Class Filter */}
            <div style={{ marginBottom: 10 }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#6d28d9', display: 'block', marginBottom: 5 }}>
                ✨ CLASE INFERIDA AUTOMÁTICAMENTE (owl:equivalentClass)
              </label>
              <div className="chip-group">
                <button
                  className={`chip ${inferredClassFilter === 'all' ? 'selected-purple' : ''}`}
                  onClick={() => setInferredClassFilter('all')}
                >
                  Cualquiera
                </button>
                {availableInferredClasses.map(([uri, label]) => (
                  <button
                    key={uri}
                    className={`chip ${inferredClassFilter === uri ? 'selected-purple' : ''}`}
                    onClick={() => setInferredClassFilter(uri)}
                  >
                    ✨ {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Habitat & Conservation */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
                  🌍 HÁBITAT
                </label>
                <select
                  className="input-field"
                  value={habitatFilter}
                  onChange={(e) => setHabitatFilter(e.target.value)}
                >
                  <option value="all">Todos los hábitats</option>
                  {availableHabitats.map(([uri, label]) => (
                    <option key={uri} value={uri}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
                  🛡️ CONSERVACIÓN
                </label>
                <select
                  className="input-field"
                  value={conservationFilter}
                  onChange={(e) => setConservationFilter(e.target.value)}
                >
                  <option value="all">Todos los estados</option>
                  <option value="EnPeligroCritico">En Peligro Crítico</option>
                  <option value="EnPeligro">En Peligro</option>
                  <option value="Vulnerable">Vulnerable</option>
                  <option value="PreocupacionMenor">Preocupación Menor</option>
                </select>
              </div>
            </div>

            {/* Numeric Slider + AND/OR combinator */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--ink-muted)', display: 'block' }}>
                  ⚖️ Peso mínimo: <strong>{minWeight} kg</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={5}
                  value={minWeight}
                  onChange={(e) => setMinWeight(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#16a34a' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', display: 'block', marginBottom: 3 }}>
                  Lógica:
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className={`btn btn-sm ${combineMode === 'AND' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setCombineMode('AND')}
                  >
                    Y (AND)
                  </button>
                  <button
                    className={`btn btn-sm ${combineMode === 'OR' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setCombineMode('OR')}
                  >
                    O (OR)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="section-header">
            <h3 className="section-title">🎯 Resultados Encontrados ({filteredResults.length})</h3>
          </div>

          {filteredResults.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 20 }}>
              <div style={{ fontSize: 34, marginBottom: 6 }}>🔍</div>
              <strong>No hay coincidencias con estos filtros</strong>
              <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {!useReasoner
                  ? 'El Razonador OWL está apagado: actívalo para encontrar coincidencias por herencia e inferencia.'
                  : 'Prueba cambiar la combinación a "O (OR)" o limpiar algún filtro.'}
              </p>
            </div>
          ) : (
            filteredResults.map(({ animal, reasons }) => (
              <div key={animal.uri} className="animal-card" onClick={() => onSelectAnimal(animal)}>
                <div className="animal-card-top">
                  <AnimalAvatar
                    imageUrl={animal.imageUrl}
                    label={animal.label}
                    fallbackEmoji={animal.emoji}
                    size={54}
                  />
                  <div className="animal-meta" style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3>{animal.label}</h3>
                      <ChevronRight size={18} color="#16a34a" />
                    </div>
                    <div className="sci-name">{animal.scientificName}</div>
                    {reasons.length > 0 && (
                      <div style={{ marginTop: 7, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {reasons.map((r, i) => (
                          <div key={i} style={{ fontSize: '0.76rem', color: '#4c1d95', fontWeight: 700 }}>
                            ✓ {r}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Advanced Local SPARQL Console */
        <div>
          <div className="card">
            <h3 style={{ fontSize: '0.96rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Terminal size={17} color="#7c3aed" /> Consultas Avanzadas (Motor SPARQL Local)
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '0 0 10px' }}>
              Ejecuta consultas <code>SELECT / WHERE / OPTIONAL / FILTER / ORDER BY</code> directamente sobre el Triple Store local de todos los archivos <code>.owl</code> cargados.
            </p>

            {/* Preset Queries */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 11 }}>
              {SPARQL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '8px 11px' }}
                  onClick={() => {
                    setSparqlQuery(preset.query);
                    handleRunSparql(preset.query, sparqlIncludeInferred);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.8rem' }}>
                      {scientificMode ? preset.title : preset.kidTitle}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                      {preset.description}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <textarea
              className="sparql-textarea"
              value={sparqlQuery}
              onChange={(e) => setSparqlQuery(e.target.value)}
              spellCheck={false}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={sparqlIncludeInferred}
                  onChange={(e) => {
                    setSparqlIncludeInferred(e.target.checked);
                    handleRunSparql(sparqlQuery, e.target.checked);
                  }}
                />
                <Sparkles size={14} color="#7c3aed" /> Incluir tripletas inferidas OWL
              </label>
              <button className="btn btn-purple btn-sm" onClick={() => handleRunSparql()}>
                <Play size={14} /> Ejecutar SPARQL
              </button>
            </div>
          </div>

          {/* SPARQL Results */}
          {sparqlResult && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <strong style={{ fontSize: '0.9rem' }}>
                  📊 Resultados ({sparqlResult.rows.length})
                </strong>
                <div style={{ display: 'flex', gap: 5 }}>
                  <span className="badge badge-sky">{sparqlResult.executionMs} ms</span>
                  <span className="badge badge-purple">✨ {sparqlResult.inferredMatches} con inferencia</span>
                </div>
              </div>

              {sparqlResult.error ? (
                <div style={{ background: '#ffe4e6', color: '#9f1239', padding: 10, borderRadius: 12, fontSize: '0.8rem', fontWeight: 700 }}>
                  ⚠️ {sparqlResult.error}
                </div>
              ) : sparqlResult.rows.length === 0 ? (
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', margin: 0 }}>
                  La consulta no devolvió filas. Prueba activar "Incluir tripletas inferidas OWL".
                </p>
              ) : (
                <div className="sparql-table-wrap">
                  <table className="sparql-table">
                    <thead>
                      <tr>
                        {sparqlResult.variables.map((v) => (
                          <th key={v}>?{v}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sparqlResult.rows.map((row, idx) => (
                        <tr key={idx}>
                          {sparqlResult.variables.map((v) => {
                            const cell = row[v];
                            const matchedAnimal = !cell.isLiteral
                              ? animals.find((a) => a.uri === cell.raw)
                              : undefined;
                            return (
                              <td key={v}>
                                {matchedAnimal ? (
                                  <button
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      color: '#15803d',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      padding: 0,
                                      textAlign: 'left',
                                      fontFamily: 'inherit',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 6,
                                    }}
                                    onClick={() => onSelectAnimal(matchedAnimal)}
                                  >
                                    <AnimalAvatar
                                      imageUrl={matchedAnimal.imageUrl}
                                      label={matchedAnimal.label}
                                      fallbackEmoji={matchedAnimal.emoji}
                                      size={22}
                                      rounded="circle"
                                    />
                                    {cell.label}
                                  </button>
                                ) : (
                                  <span>{cell.label}</span>
                                )}
                                {cell.inferred && (
                                  <span style={{ marginLeft: 4, color: '#7c3aed', fontSize: '0.7rem' }}>✨</span>
                                )}
                                {scientificMode && !cell.isLiteral && cell.raw && (
                                  <div className="uri-tag" style={{ marginTop: 2 }}>
                                    :{getShortName(cell.raw)}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
