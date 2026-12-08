import React, { useMemo, useState } from 'react';
import { GitBranch, Share2, ChevronDown, ChevronRight, Sparkles, Layers, PawPrint } from 'lucide-react';
import { getShortName, TripleStore } from '../semantic/tripleStore';
import { AnimalProfile, LoadedOntologyMeta, NS } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';
import { VowlEdge, VowlNode, WebVowlCanvas } from './WebVowlCanvas';

interface Props {
  store: TripleStore;
  animals: AnimalProfile[];
  ontologies: LoadedOntologyMeta[];
  initialSourceFilter?: string;
  scientificMode: boolean;
  onSelectAnimal: (animal: AnimalProfile) => void;
}

export const OntologyMapView: React.FC<Props> = ({
  store,
  animals,
  ontologies,
  initialSourceFilter = 'all',
  scientificMode,
  onSelectAnimal,
}) => {
  const [viewMode, setViewMode] = useState<'graph' | 'tree'>('graph');
  const [vowlPerspective, setVowlPerspective] = useState<'schema' | 'individual'>('schema');
  const [sourceFilter, setSourceFilter] = useState<string>(initialSourceFilter);
  const [selectedAnimalUri, setSelectedAnimalUri] = useState<string>(animals[0]?.uri || '');

  // WebVOWL filter toggles
  const [showDatatypes, setShowDatatypes] = useState<boolean>(true);
  const [showDisjoints, setShowDisjoints] = useState<boolean>(true);
  const [showEquivalent, setShowEquivalent] = useState<boolean>(true);

  const [selectedNode, setSelectedNode] = useState<VowlNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<VowlEdge | null>(null);

  const [expandedClasses, setExpandedClasses] = useState<Record<string, boolean>>({
    [`${NS.CORE}Organismo`]: true,
    [`${NS.CORE}Animal`]: true,
    [`${NS.CORE}Vertebrado`]: true,
    [`${NS.CORE}Mamifero`]: true,
    [`${NS.CORE}Habitat`]: false,
    [`${NS.CORE}Alimentacion`]: false,
    [`${NS.CORE}Taxonomia`]: false,
    [`${NS.CORE}EstadoConservacion`]: false,
    [`${NS.CORE}CaracteristicaFisica`]: false,
  });

  const memberOnts = ontologies.filter((o) => !o.isCore);
  const filteredAnimals =
    sourceFilter === 'all' ? animals : animals.filter((a) => a.sourceId === sourceFilter);
  const activeAnimal =
    filteredAnimals.find((a) => a.uri === selectedAnimalUri) || filteredAnimals[0] || animals[0];

  // Build authentic WebVOWL Schema Graph (TBox: Classes, SubClassOf, ObjectProperties, DatatypeProperties, DisjointWith)
  const schemaGraph = useMemo(() => {
    const nodes: VowlNode[] = [];
    const edges: VowlEdge[] = [];
    const includedClasses = new Set<string>();
    const equivSet = new Set(store.equivalentClasses.map((eq) => eq.classUri));

    // Determine which classes belong to the selected ontology filter
    const allClassTriples = store.getByPredicate(`${NS.RDF}type`, false).filter(
      (t) => t.object === `${NS.OWL}Class` && !t.subject.startsWith('_:')
    );

    const coreSuperSet = new Set([
      `${NS.CORE}Organismo`,
      `${NS.CORE}Animal`,
      `${NS.CORE}Vertebrado`,
      `${NS.CORE}Mamifero`,
      `${NS.CORE}Ave`,
      `${NS.CORE}Anfibio`,
      `${NS.CORE}Reptil`,
      `${NS.CORE}Pez`,
      `${NS.CORE}Habitat`,
      `${NS.CORE}Alimentacion`,
      `${NS.CORE}Taxonomia`,
      `${NS.CORE}EstadoConservacion`,
      `${NS.CORE}CaracteristicaFisica`,
      `${NS.CORE}TipoReproduccion`,
      `${NS.CORE}Carnivoro`,
      `${NS.CORE}Herbivoro`,
      `${NS.CORE}Omnivoro`,
      `${NS.CORE}Insectivoro`,
      `${NS.CORE}Mirmecofago`,
    ]);

    for (const t of allClassTriples) {
      const uri = t.subject;
      if (!showEquivalent && equivSet.has(uri)) continue;
      if (sourceFilter === 'all') {
        // Keep graph crisp on mobile: include core superclasses + all member classes + key equivalent classes
        if (t.sourceId !== 'core_base' || coreSuperSet.has(uri) || equivSet.has(uri)) {
          includedClasses.add(uri);
        }
      } else if (t.sourceId === sourceFilter) {
        includedClasses.add(uri);
        // Also pull direct superclasses from core_base so the hierarchy connects!
        for (const sup of store.getDirectSuperClasses(uri)) {
          includedClasses.add(sup);
        }
      }
    }

    // Always include the root superclasses + TipoReproduccion so Object Properties connect cleanly
    [
      `${NS.CORE}Organismo`,
      `${NS.CORE}Animal`,
      `${NS.CORE}Vertebrado`,
      `${NS.CORE}Habitat`,
      `${NS.CORE}Alimentacion`,
      `${NS.CORE}Taxonomia`,
      `${NS.CORE}EstadoConservacion`,
      `${NS.CORE}CaracteristicaFisica`,
      `${NS.CORE}TipoReproduccion`,
    ].forEach((u) => includedClasses.add(u));

    // If disjoints are shown, ensure diet disjoints are visible
    if (showDisjoints) {
      [`${NS.CORE}Herbivoro`, `${NS.CORE}Carnivoro`, `${NS.CORE}Omnivoro`].forEach((u) =>
        includedClasses.add(u)
      );
    }

    // Create class nodes
    for (const uri of includedClasses) {
      const isCore = uri.startsWith(NS.CORE);
      const isEquiv = equivSet.has(uri);
      const directInds = store
        .match(undefined, `${NS.RDF}type`, uri, false)
        .map((tr) => tr.subject)
        .filter((s) => !s.startsWith('_:'));
      const inferredInds = isEquiv ? store.getIndividualsOf(uri, true) : directInds;
      const count = isEquiv ? inferredInds.length : directInds.length;

      nodes.push({
        id: uri,
        label: store.getLabel(uri),
        sublabel: isEquiv ? 'owl:equivalentClass' : isCore ? 'core:Class' : 'owl:Class',
        kind: isEquiv ? 'classEquivalent' : isCore ? 'classCore' : 'classLocal',
        uri,
        comment: store.getComment(uri),
        instances: count,
        individualUris: isEquiv ? inferredInds : directInds,
        radius: Math.min(44, 30 + Math.min(count, 5) * 2.5),
      });
    }

    // 1. SubClassOf edges
    let edgeSeq = 0;
    for (const uri of includedClasses) {
      for (const sup of store.getDirectSuperClasses(uri)) {
        if (includedClasses.has(sup)) {
          edges.push({
            id: `sub_${++edgeSeq}`,
            source: uri,
            target: sup,
            label: 'Subclass of',
            kind: 'subClassOf',
            uri: `${NS.RDFS}subClassOf`,
            comment: `${store.getLabel(uri)} es una subclase de ${store.getLabel(sup)}.`,
          });
        }
      }
    }

    // 2. Object Properties from core & loaded ontologies
    const objProps = store
      .getByPredicate(`${NS.RDF}type`, false)
      .filter((t) => t.object === `${NS.OWL}ObjectProperty` && !t.subject.startsWith('_:'))
      .map((t) => t.subject);

    const seenObj = new Set<string>();
    for (const pUri of objProps) {
      if (seenObj.has(pUri) || getShortName(pUri) === 'esPresaDe') continue;
      seenObj.add(pUri);
      const dom = store.match(pUri, `${NS.RDFS}domain`, undefined, false)[0]?.object;
      const rng = store.match(pUri, `${NS.RDFS}range`, undefined, false)[0]?.object;
      if (dom && rng && includedClasses.has(dom) && includedClasses.has(rng)) {
        edges.push({
          id: `obj_${++edgeSeq}`,
          source: dom,
          target: rng,
          label: store.getLabel(pUri),
          kind: pUri.startsWith(NS.CORE) ? 'objectPropertyCore' : 'objectProperty',
          uri: pUri,
          comment: store.getComment(pUri),
        });
      }
    }

    // 3. Datatype Properties (classic VOWL yellow boxes + green labels)
    if (showDatatypes) {
      const dataProps = store
        .getByPredicate(`${NS.RDF}type`, false)
        .filter((t) => t.object === `${NS.OWL}DatatypeProperty` && !t.subject.startsWith('_:'))
        .map((t) => t.subject);

      const keyDataProps = new Set([
        'nombreCientifico',
        'pesoPromedioKg',
        'alturaPromedioCm',
        'esperanzaVidaAnios',
        'sexo',
        'criasPorCamada',
        'periodoGestacionDias',
      ]);

      const seenData = new Set<string>();
      for (const dpUri of dataProps) {
        const short = getShortName(dpUri);
        if (seenData.has(dpUri) || !keyDataProps.has(short)) continue;
        seenData.add(dpUri);
        const dom = store.match(dpUri, `${NS.RDFS}domain`, undefined, false)[0]?.object;
        const rng = store.match(dpUri, `${NS.RDFS}range`, undefined, false)[0]?.object || `${NS.XSD}string`;
        if (dom && includedClasses.has(dom)) {
          const dtNodeId = `dt_${short}`;
          nodes.push({
            id: dtNodeId,
            label: `xsd:${getShortName(rng)}`,
            sublabel: 'rdfs:Datatype',
            kind: 'datatype',
            uri: rng,
            comment: `Tipo de dato XML Schema usado por ${store.getLabel(dpUri)}.`,
            radius: 26,
          });
          edges.push({
            id: `dp_${++edgeSeq}`,
            source: dom,
            target: dtNodeId,
            label: short,
            kind: 'datatypeProperty',
            uri: dpUri,
            comment: store.getComment(dpUri),
          });
        }
      }
    }

    // 4. DisjointWith edges (classic VOWL ⊥ double-circle icon)
    if (showDisjoints) {
      const seenPairs = new Set<string>();
      for (const [a, b] of store.disjointPairs) {
        if (!includedClasses.has(a) || !includedClasses.has(b) || a === b) continue;
        const key = [a, b].sort().join('|');
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        edges.push({
          id: `disj_${++edgeSeq}`,
          source: a,
          target: b,
          label: 'Disjoint With',
          kind: 'disjointWith',
          uri: `${NS.OWL}disjointWith`,
          comment: `"${store.getLabel(a)}" y "${store.getLabel(b)}" son clases disjuntas: ningún individuo puede pertenecer a ambas.`,
        });
      }
    }

    return { nodes, edges };
  }, [store, sourceFilter, showDatatypes, showDisjoints, showEquivalent]);

  // Build VOWL-styled Individual Network (ABox) around the selected animal
  const individualGraph = useMemo(() => {
    if (!activeAnimal) return { nodes: [] as VowlNode[], edges: [] as VowlEdge[] };
    const nodes: VowlNode[] = [
      {
        id: activeAnimal.uri,
        label: activeAnimal.label,
        sublabel: activeAnimal.scientificName || 'Individuo Animal',
        kind: 'individualCenter',
        uri: activeAnimal.uri,
        comment: activeAnimal.comment,
        imageUrl: activeAnimal.imageUrl,
        radius: 44,
      },
    ];
    const edges: VowlEdge[] = [];
    let seq = 0;

    for (const h of activeAnimal.habitats.slice(0, 2)) {
      nodes.push({
        id: h.uri,
        label: h.label,
        sublabel: 'Hábitat',
        kind: 'classCore',
        uri: h.uri,
        comment: store.getComment(h.uri),
        radius: 33,
      });
      edges.push({
        id: `ind_e_${++seq}`,
        source: activeAnimal.uri,
        target: h.uri,
        label: 'vive en',
        kind: 'objectPropertyCore',
        uri: `${NS.CORE}tieneHabitat`,
      });
    }

    for (const f of activeAnimal.foods.slice(0, 2)) {
      nodes.push({
        id: f.uri,
        label: f.label,
        sublabel: 'Alimentación',
        kind: 'classLocal',
        uri: f.uri,
        comment: store.getComment(f.uri),
        radius: 32,
      });
      edges.push({
        id: `ind_e_${++seq}`,
        source: activeAnimal.uri,
        target: f.uri,
        label: 'se alimenta de',
        kind: 'objectProperty',
        uri: `${NS.CORE}seAlimentaDe`,
      });
    }

    if (activeAnimal.reproduction) {
      nodes.push({
        id: activeAnimal.reproduction.uri,
        label: activeAnimal.reproduction.label,
        sublabel: 'Reproducción',
        kind: 'classCore',
        uri: activeAnimal.reproduction.uri,
        comment: activeAnimal.reproduction.comment,
        radius: 33,
      });
      edges.push({
        id: `ind_e_${++seq}`,
        source: activeAnimal.uri,
        target: activeAnimal.reproduction.uri,
        label: 'reproducción',
        kind: 'objectPropertyCore',
        uri: `${NS.CORE}tieneTipoReproduccion`,
      });
    }

    if (activeAnimal.conservation) {
      nodes.push({
        id: activeAnimal.conservation.uri,
        label: activeAnimal.conservation.label,
        sublabel: 'Conservación UICN',
        kind: 'individualSat',
        uri: activeAnimal.conservation.uri,
        comment: store.getComment(activeAnimal.conservation.uri),
        radius: 32,
      });
      edges.push({
        id: `ind_e_${++seq}`,
        source: activeAnimal.uri,
        target: activeAnimal.conservation.uri,
        label: 'conservación',
        kind: 'objectPropertyCore',
        uri: `${NS.CORE}tieneEstadoConservacion`,
      });
    }

    for (const feat of activeAnimal.features.slice(0, 2)) {
      nodes.push({
        id: feat.uri,
        label: feat.label,
        sublabel: 'Característica Física',
        kind: 'individualSat',
        uri: feat.uri,
        comment: feat.comment,
        radius: 31,
      });
      edges.push({
        id: `ind_e_${++seq}`,
        source: activeAnimal.uri,
        target: feat.uri,
        label: 'tiene rasgo',
        kind: 'objectProperty',
        uri: `${NS.CORE}poseeCaracteristica`,
      });
    }

    if (showDatatypes) {
      if (activeAnimal.weightKg !== undefined) {
        const dtId = 'ind_dt_weight';
        nodes.push({
          id: dtId,
          label: `${activeAnimal.weightKg} kg`,
          sublabel: 'xsd:float',
          kind: 'datatype',
          uri: `${NS.CORE}pesoPromedioKg`,
          comment: 'Peso promedio registrado en la ontología (xsd:float).',
          radius: 26,
        });
        edges.push({
          id: `ind_e_${++seq}`,
          source: activeAnimal.uri,
          target: dtId,
          label: 'pesoPromedioKg',
          kind: 'datatypeProperty',
          uri: `${NS.CORE}pesoPromedioKg`,
        });
      }
      if (activeAnimal.heightCm !== undefined) {
        const dtId = 'ind_dt_height';
        nodes.push({
          id: dtId,
          label: `${activeAnimal.heightCm} cm`,
          sublabel: 'xsd:float',
          kind: 'datatype',
          uri: `${NS.CORE}alturaPromedioCm`,
          comment: 'Altura promedio registrada en la ontología (xsd:float).',
          radius: 26,
        });
        edges.push({
          id: `ind_e_${++seq}`,
          source: activeAnimal.uri,
          target: dtId,
          label: 'alturaPromedioCm',
          kind: 'datatypeProperty',
          uri: `${NS.CORE}alturaPromedioCm`,
        });
      }
    }

    if (showEquivalent) {
      for (const inf of activeAnimal.inferredClasses.slice(0, 3)) {
        nodes.push({
          id: inf.classUri,
          label: inf.classLabel,
          sublabel: '✨ Clase Inferida OWL',
          kind: 'classEquivalent',
          uri: inf.classUri,
          comment: inf.classComment,
          explanation: scientificMode ? inf.explanationTech : inf.explanationKid,
          radius: 36,
        });
        edges.push({
          id: `ind_e_${++seq}`,
          source: activeAnimal.uri,
          target: inf.classUri,
          label: '✨ rdf:type',
          kind: 'inferred',
          uri: `${NS.RDF}type`,
          comment: scientificMode ? inf.explanationTech : inf.explanationKid,
        });
      }
    }

    return { nodes, edges };
  }, [activeAnimal, showDatatypes, showEquivalent, scientificMode, store]);

  const activeGraph = vowlPerspective === 'schema' ? schemaGraph : individualGraph;

  const toggleClass = (uri: string) => {
    setExpandedClasses((prev) => ({ ...prev, [uri]: !prev[uri] }));
  };

  const renderTreeBranch = (classUri: string, depth = 0): React.ReactNode => {
    if (depth > 6) return null;
    const subClasses = store.getDirectSubClasses(classUri);
    const directInds = store
      .match(undefined, `${NS.RDF}type`, classUri, false)
      .map((t) => t.subject)
      .filter((s) => !s.startsWith('_:'));
    const isExpanded = Boolean(expandedClasses[classUri]);
    const isDefined = store.equivalentClasses.some((eq) => eq.classUri === classUri);
    const disjointCount = store.disjointPairs.filter(([a, b]) => a === classUri || b === classUri).length;
    const hasChildren = subClasses.length > 0 || directInds.length > 0;

    return (
      <div key={classUri} className={depth > 0 ? 'tree-item' : ''} style={{ marginBottom: 6 }}>
        <div className="tree-row" onClick={() => hasChildren && toggleClass(classUri)}>
          {hasChildren ? (
            isExpanded ? (
              <ChevronDown size={15} color="#16a34a" />
            ) : (
              <ChevronRight size={15} color="#16a34a" />
            )
          ) : (
            <span style={{ width: 15, display: 'inline-block', textAlign: 'center', color: '#94a3b8' }}>•</span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.84rem' }}>{store.getLabel(classUri)}</strong>
              {isDefined && <span className="badge badge-purple">✨ Equivalente</span>}
              {disjointCount > 0 && scientificMode && <span className="badge badge-red">⊥ Disjunta</span>}
              {directInds.length > 0 && <span className="badge badge-sky">{directInds.length} ind.</span>}
            </div>
            {scientificMode && <div className="uri-tag" style={{ marginTop: 3 }}>:{getShortName(classUri)}</div>}
            {!scientificMode && depth <= 1 && store.getComment(classUri) && (
              <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                {store.getComment(classUri)}
              </div>
            )}
          </div>
        </div>

        {isExpanded && (
          <div>
            {subClasses.map((sc) => renderTreeBranch(sc, depth + 1))}
            {directInds.map((indUri) => {
              const matchedAnimal = animals.find((a) => a.uri === indUri);
              return (
                <div
                  key={indUri}
                  className="tree-item"
                  onClick={() => matchedAnimal && onSelectAnimal(matchedAnimal)}
                >
                  <div
                    className="tree-row"
                    style={{
                      background: matchedAnimal ? '#fefce8' : '#ffffff',
                      borderColor: matchedAnimal ? '#fde047' : '#e2e8f0',
                    }}
                  >
                    {matchedAnimal ? (
                      <AnimalAvatar
                        imageUrl={matchedAnimal.imageUrl}
                        label={matchedAnimal.label}
                        fallbackEmoji={matchedAnimal.emoji}
                        size={28}
                        rounded="circle"
                      />
                    ) : (
                      <span>🔹</span>
                    )}
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontSize: '0.8rem', color: '#14532d' }}>{store.getLabel(indUri)}</strong>
                      {matchedAnimal && (
                        <span style={{ fontSize: '0.7rem', color: '#0284c7', marginLeft: 6, fontWeight: 700 }}>
                          Ver ficha →
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const rootSuperClasses = [
    `${NS.CORE}Organismo`,
    `${NS.CORE}Habitat`,
    `${NS.CORE}Alimentacion`,
    `${NS.CORE}Taxonomia`,
    `${NS.CORE}EstadoConservacion`,
    `${NS.CORE}CaracteristicaFisica`,
  ];

  return (
    <div>
      {/* Segmented switch: VOWL Graph vs Taxonomic Tree */}
      <div className="segmented">
        <button className={viewMode === 'graph' ? 'active' : ''} onClick={() => setViewMode('graph')}>
          <Share2 size={15} /> Grafo WebVOWL
        </button>
        <button className={viewMode === 'tree' ? 'active' : ''} onClick={() => setViewMode('tree')}>
          <GitBranch size={15} /> Árbol Taxonómico
        </button>
      </div>

      {/* Ontology Filter Pills */}
      {memberOnts.length > 0 && (
        <div className="chip-group" style={{ marginBottom: 10 }}>
          <button
            className={`chip ${sourceFilter === 'all' ? 'selected' : ''}`}
            onClick={() => {
              setSourceFilter('all');
              setSelectedNode(null);
              setSelectedEdge(null);
            }}
          >
            Todas ({animals.length})
          </button>
          {memberOnts.map((o) => (
            <button
              key={o.id}
              className={`chip ${sourceFilter === o.id ? 'selected' : ''}`}
              onClick={() => {
                setSourceFilter(o.id);
                setSelectedNode(null);
                setSelectedEdge(null);
              }}
            >
              <AnimalAvatar imageUrl={o.imageUrl} label={o.animalName} fallbackEmoji={o.emoji} size={20} rounded="circle" />
              {o.animalName}
            </button>
          ))}
        </div>
      )}

      {viewMode === 'graph' ? (
        <div className="card" style={{ padding: 12 }}>
          {/* Perspective Switch: Schema VOWL (TBox) vs Animal Network (ABox) */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${vowlPerspective === 'schema' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setVowlPerspective('schema');
                setSelectedNode(null);
                setSelectedEdge(null);
              }}
            >
              <Layers size={14} /> Esquema VOWL (Clases)
            </button>
            <button
              className={`btn btn-sm ${vowlPerspective === 'individual' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setVowlPerspective('individual');
                setSelectedNode(null);
                setSelectedEdge(null);
              }}
            >
              <PawPrint size={14} /> Red de Ejemplar
            </button>
          </div>

          {/* VOWL Element Filter Chips */}
          <div className="chip-group" style={{ marginBottom: 10 }}>
            <button
              className={`chip ${showDatatypes ? 'selected' : ''}`}
              style={{ padding: '4px 9px', fontSize: '0.72rem' }}
              onClick={() => setShowDatatypes((v) => !v)}
            >
              ■ Datatypes XSD
            </button>
            {vowlPerspective === 'schema' && (
              <button
                className={`chip ${showDisjoints ? 'selected' : ''}`}
                style={{ padding: '4px 9px', fontSize: '0.72rem' }}
                onClick={() => setShowDisjoints((v) => !v)}
              >
                ⊥ Disjuntas
              </button>
            )}
            <button
              className={`chip ${showEquivalent ? 'selected-purple' : ''}`}
              style={{ padding: '4px 9px', fontSize: '0.72rem' }}
              onClick={() => setShowEquivalent((v) => !v)}
            >
              <Sparkles size={12} /> Clases Equivalentes
            </button>
          </div>

          {/* Animal selector when in Individual perspective */}
          {vowlPerspective === 'individual' && (
            <div className="chip-group" style={{ marginBottom: 10 }}>
              {filteredAnimals.map((a) => (
                <button
                  key={a.uri}
                  className={`chip ${activeAnimal?.uri === a.uri ? 'selected' : ''}`}
                  onClick={() => {
                    setSelectedAnimalUri(a.uri);
                    setSelectedNode(null);
                    setSelectedEdge(null);
                  }}
                >
                  <AnimalAvatar imageUrl={a.imageUrl} label={a.label} fallbackEmoji={a.emoji} size={20} rounded="circle" />
                  {a.label}
                </button>
              ))}
            </div>
          )}

          {/* Force-Directed WebVOWL Canvas */}
          <WebVowlCanvas
            nodes={activeGraph.nodes}
            edges={activeGraph.edges}
            selectedId={selectedNode?.id || selectedEdge?.id || null}
            onSelectNode={setSelectedNode}
            onSelectEdge={setSelectedEdge}
          />

          {/* WebVOWL Selection Details Panel */}
          {selectedNode && (
            <div
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 14,
                background: selectedNode.kind === 'classEquivalent' ? '#f5f3ff' : '#f8fafc',
                border: `2px solid ${selectedNode.kind === 'classEquivalent' ? '#c4b5fd' : '#93c5fd'}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {selectedNode.imageUrl && (
                    <AnimalAvatar imageUrl={selectedNode.imageUrl} label={selectedNode.label} size={42} rounded="circle" />
                  )}
                  <strong style={{ fontSize: '0.92rem' }}>{selectedNode.label}</strong>
                </div>
                <span className="badge badge-sky">{selectedNode.sublabel || 'VOWL Node'}</span>
              </div>
              {selectedNode.comment && (
                <p style={{ margin: '5px 0 0', fontSize: '0.8rem', color: 'var(--ink)' }}>
                  {selectedNode.comment}
                </p>
              )}
              {selectedNode.explanation && (
                <p style={{ margin: '5px 0 0', fontSize: '0.78rem', color: '#5b21b6', fontWeight: 700 }}>
                  💡 {selectedNode.explanation}
                </p>
              )}
              {scientificMode && (
                <div style={{ marginTop: 6 }}>
                  <span className="uri-tag">IRI: {selectedNode.uri}</span>
                </div>
              )}

              {/* Clickable individuals inside this class */}
              {selectedNode.individualUris && selectedNode.individualUris.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 4 }}>
                    Individuos en esta clase ({selectedNode.individualUris.length}):
                  </div>
                  <div className="chip-group">
                    {selectedNode.individualUris.map((indUri) => {
                      const animalMatch = animals.find((a) => a.uri === indUri);
                      return (
                        <button
                          key={indUri}
                          className="chip"
                          style={{ padding: '3px 9px', fontSize: '0.73rem' }}
                          onClick={() => animalMatch && onSelectAnimal(animalMatch)}
                        >
                          {animalMatch ? (
                            <>
                              <AnimalAvatar imageUrl={animalMatch.imageUrl} label={animalMatch.label} fallbackEmoji={animalMatch.emoji} size={18} rounded="circle" />
                              {animalMatch.label} →
                            </>
                          ) : (
                            store.getLabel(indUri)
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedNode.kind === 'individualCenter' && activeAnimal && (
                <button
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 8 }}
                  onClick={() => onSelectAnimal(activeAnimal)}
                >
                  Abrir ficha completa →
                </button>
              )}
            </div>
          )}

          {selectedEdge && (
            <div
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 14,
                background: '#f8fafc',
                border: '2px solid #cbd5e1',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: '0.9rem' }}>🔗 {selectedEdge.label}</strong>
                <span className="badge badge-purple">{selectedEdge.kind}</span>
              </div>
              {selectedEdge.comment && (
                <p style={{ margin: '5px 0 0', fontSize: '0.8rem', color: 'var(--ink)' }}>
                  {selectedEdge.comment}
                </p>
              )}
              {scientificMode && selectedEdge.uri && (
                <div style={{ marginTop: 6 }}>
                  <span className="uri-tag">IRI: {selectedEdge.uri}</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <h3 style={{ fontSize: '0.96rem', marginBottom: 4 }}>🌳 Árbol Taxonómico de Clases OWL</h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '0 0 10px' }}>
            Explora cómo se organizan las superclases de <code>core_base.owl</code>, sus subclases, clases equivalentes y los ejemplares de cada integrante.
          </p>
          {rootSuperClasses.map((rootUri) => renderTreeBranch(rootUri, 0))}
        </div>
      )}
    </div>
  );
};
