import React, { useCallback, useEffect, useState } from 'react';
import { Home, Network, Search, Gamepad2, Upload, Compass, Microscope, RefreshCw } from 'lucide-react';
import { AnimalDetailModal } from './components/AnimalDetailModal';
import { DirectoryView } from './components/DirectoryView';
import { GamesHubView } from './components/GamesHubView';
import { OntologyMapView } from './components/OntologyMapView';
import { QueriesView } from './components/QueriesView';
import { UploadOwlView } from './components/UploadOwlView';
import { KnowledgeBaseState, loadKnowledgeBase } from './semantic/ontologyManager';
import { AnimalProfile } from './semantic/types';

type TabId = 'home' | 'map' | 'queries' | 'trivia' | 'upload';

export const App: React.FC = () => {
  const [kb, setKb] = useState<KnowledgeBaseState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [scientificMode, setScientificMode] = useState(false);
  const [selectedAnimal, setSelectedAnimal] = useState<AnimalProfile | null>(null);
  const [mapSourceFilter, setMapSourceFilter] = useState<string>('all');

  const refreshKB = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const state = await loadKnowledgeBase();
      setKb(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando las ontologías.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshKB();
  }, [refreshKB]);

  const handleOpenMapWithSource = (sourceId: string) => {
    setMapSourceFilter(sourceId);
    setActiveTab('map');
  };

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-logo" aria-hidden="true">
            🐜
          </div>
          <div>
            <div className="brand-title font-display">ZooTec</div>
            <div className="brand-sub">Mundo Animal con Ontologías OWL</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="mode-toggle"
            style={{ padding: '6px 8px' }}
            onClick={() => refreshKB()}
            title="Sincronizar ontologías compartidas"
            aria-label="Sincronizar ontologías compartidas"
          >
            <RefreshCw size={14} />
          </button>
          <button
            className={`mode-toggle ${scientificMode ? 'scientific' : ''}`}
            onClick={() => setScientificMode((m) => !m)}
            title="Cambia entre vista didáctica para niños y vista técnica de Ingeniería del Conocimiento"
          >
            {scientificMode ? <Microscope size={14} /> : <Compass size={14} />}
            {scientificMode ? 'Científico' : 'Niños'}
          </button>
        </div>
      </header>

      {/* Scientific Mode Status Ribbon */}
      {scientificMode && kb && (
        <div className="sci-banner">
          <span>
            🔬 <strong>Inspector OWL activo:</strong> {kb.store.getAllTriples(false).length} explícitas ·{' '}
            <strong>{kb.reasoning.totalInferred} inferidas</strong> ({kb.reasoning.iterations} ciclos)
          </span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="main-content">
        {loading && !kb ? (
          <div className="card" style={{ textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>🧠</div>
            <h3>Cargando ontologías y razonador OWL...</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Indexando tripletas RDF y ejecutando reglas de inferencia.
            </p>
          </div>
        ) : error ? (
          <div className="card" style={{ borderColor: '#fda4af', background: '#fff1f2' }}>
            <h3 style={{ color: '#9f1239' }}>Error al inicializar</h3>
            <p style={{ fontSize: '0.84rem' }}>{error}</p>
            <button className="btn btn-primary btn-sm" onClick={refreshKB}>
              Reintentar
            </button>
          </div>
        ) : kb ? (
          <>
            {activeTab === 'home' && (
              <DirectoryView
                ontologies={kb.ontologies}
                animals={kb.animals}
                totalInferred={kb.reasoning.totalInferred}
                scientificMode={scientificMode}
                onSelectAnimal={setSelectedAnimal}
                onGoUpload={() => setActiveTab('upload')}
                onGoMapWithSource={handleOpenMapWithSource}
              />
            )}

            {activeTab === 'map' && (
              <OntologyMapView
                store={kb.store}
                animals={kb.animals}
                ontologies={kb.ontologies}
                initialSourceFilter={mapSourceFilter}
                scientificMode={scientificMode}
                onSelectAnimal={setSelectedAnimal}
              />
            )}

            {activeTab === 'queries' && (
              <QueriesView
                store={kb.store}
                animals={kb.animals}
                scientificMode={scientificMode}
                onSelectAnimal={setSelectedAnimal}
              />
            )}

            {activeTab === 'trivia' && (
              <GamesHubView
                animals={kb.animals}
                store={kb.store}
                scientificMode={scientificMode}
                onSelectAnimal={setSelectedAnimal}
              />
            )}

            {activeTab === 'upload' && (
              <UploadOwlView
                ontologies={kb.ontologies}
                coreRawText={kb.coreRawText}
                cloudStatus={kb.cloudStatus}
                cloudError={kb.cloudError}
                onReload={refreshKB}
              />
            )}
          </>
        ) : null}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="bottom-nav" aria-label="Navegación principal">
        <button
          className={`nav-btn ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          <Home size={20} />
          <span>Inicio</span>
        </button>
        <button
          className={`nav-btn ${activeTab === 'map' ? 'active' : ''}`}
          onClick={() => setActiveTab('map')}
        >
          <Network size={20} />
          <span>Mapa</span>
        </button>
        <button
          className={`nav-btn ${activeTab === 'queries' ? 'active' : ''}`}
          onClick={() => setActiveTab('queries')}
        >
          <Search size={20} />
          <span>Consultas</span>
        </button>
        <button
          className={`nav-btn ${activeTab === 'trivia' ? 'active' : ''}`}
          onClick={() => setActiveTab('trivia')}
        >
          <Gamepad2 size={20} />
          <span>Juegos</span>
        </button>
        <button
          className={`nav-btn ${activeTab === 'upload' ? 'active' : ''}`}
          onClick={() => setActiveTab('upload')}
        >
          <Upload size={20} />
          <span>.OWL</span>
        </button>
      </nav>

      {/* Animal Detail Sheet (UC-03) */}
      {selectedAnimal && kb && (
        <AnimalDetailModal
          animal={selectedAnimal}
          store={kb.store}
          scientificMode={scientificMode}
          onClose={() => setSelectedAnimal(null)}
        />
      )}
    </div>
  );
};

export default App;
