import React, { useState } from 'react';
import {
  Upload,
  Globe,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  FileCode2,
  Camera,
  Image as ImageIcon,
  Images,
  Cloud,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import { pickNextColor, removeUserOntology, saveUserOntology } from '../semantic/ontologyManager';
import { parseOntology } from '../semantic/owlParser';
import { runReasoner } from '../semantic/reasoner';
import { validateOntology } from '../semantic/schemaValidator';
import { TripleStore } from '../semantic/tripleStore';
import { AnimalProfile, LoadedOntologyMeta, ValidationReport } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';

interface Props {
  ontologies: LoadedOntologyMeta[];
  coreRawText: string;
  cloudStatus: 'connected' | 'local_only' | 'error';
  cloudError?: string;
  onReload: () => Promise<void>;
}

async function compressImageToDataUrl(file: File, maxSize = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const UploadOwlView: React.FC<Props> = ({
  ontologies,
  coreRawText,
  cloudStatus,
  cloudError,
  onReload,
}) => {
  const [animalName, setAnimalName] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [coverPhotoDataUrl, setCoverPhotoDataUrl] = useState('');
  const [coverPhotoUrlInput, setCoverPhotoUrlInput] = useState('');
  const [coverFileName, setCoverFileName] = useState('');
  const [detectedSpecies, setDetectedSpecies] = useState<AnimalProfile[]>([]);
  const [speciesPhotos, setSpeciesPhotos] = useState<Record<string, string>>({});
  const [githubUrl, setGithubUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [previewReport, setPreviewReport] = useState<ValidationReport | null>(null);
  const [previewStats, setPreviewStats] = useState<{ classes: number; inds: number; inferred: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [savingToDb, setSavingToDb] = useState(false);

  const activeCoverUrl = coverPhotoDataUrl || coverPhotoUrlInput.trim();

  const analyzeOwlText = (text: string, fName: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const tempStore = new TripleStore();
      const coreParsed = parseOntology(coreRawText, 'core_base');
      tempStore.addParsedOntology(coreParsed);

      const candidateId = fName.replace(/\.(owl|rdf|ttl|xml)$/i, '').replace(/[^a-zA-Z0-9_]/g, '_') || 'nuevo_animal';
      const parsed = parseOntology(text, candidateId);
      tempStore.addParsedOntology(parsed);
      const reasoning = runReasoner(tempStore);
      const report = validateOntology(parsed, tempStore, false);
      const foundAnimals = tempStore.getAllAnimalProfiles(candidateId);

      setRawContent(text);
      setFileName(fName);
      setPreviewReport(report);
      setDetectedSpecies(foundAnimals);

      // Pre-fill any core:imagenUrl already declared inside the .owl
      const initialMap: Record<string, string> = {};
      for (const sp of foundAnimals) {
        if (sp.imageUrl) initialMap[sp.shortName] = sp.imageUrl;
      }
      setSpeciesPhotos(initialMap);

      setPreviewStats({
        classes: parsed.declaredClasses.length,
        inds: parsed.declaredIndividuals.length,
        inferred: reasoning.totalInferred,
      });

      if (!animalName) setAnimalName(parsed.title.replace(/^Ontología\s*(del|de la|de)?\s*/i, '') || candidateId);
      if (!authorName && parsed.creator) setAuthorName(parsed.creator);
    } catch (err) {
      setPreviewReport(null);
      setPreviewStats(null);
      setDetectedSpecies([]);
      setSpeciesPhotos({});
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el archivo OWL.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    analyzeOwlText(text, file.name);
  };

  const handleCoverPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file, 400);
      setCoverPhotoDataUrl(compressed);
      setCoverFileName(file.name);
      setCoverPhotoUrlInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar la foto de portada.');
    }
  };

  const handleSpeciesPhotoChange = async (shortName: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file, 340);
      setSpeciesPhotos((prev) => ({ ...prev, [shortName]: compressed }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar la foto de la especie.');
    }
  };

  const handleFetchUrl = async () => {
    if (!githubUrl.trim()) return;
    setLoadingUrl(true);
    setErrorMsg('');
    try {
      const res = await fetch(githubUrl.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status} al descargar la URL.`);
      const text = await res.text();
      const name = githubUrl.trim().split('/').pop() || 'remoto.owl';
      analyzeOwlText(text, name);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `No se pudo descargar: ${err.message}. Verifica que sea un enlace Raw con CORS habilitado.`
          : 'Error al descargar URL.'
      );
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleCommitImport = async () => {
    if (!rawContent) return;
    const id =
      (fileName || animalName || 'animal')
        .toLowerCase()
        .replace(/\.(owl|rdf|ttl|xml)$/i, '')
        .replace(/[^a-z0-9_]/g, '_') +
      '_' +
      Date.now().toString().slice(-4);

    // If user didn't pick a separate cover photo, reuse the first species photo as cover
    const firstSpeciesPhoto = Object.values(speciesPhotos)[0];
    const finalCover = activeCoverUrl || firstSpeciesPhoto || undefined;

    setSavingToDb(true);
    setErrorMsg('');
    try {
      const result = await saveUserOntology({
        id,
        fileName: fileName || `${id}.owl`,
        animalName: animalName.trim() || 'Nuevo Animal',
        author: authorName.trim() || 'Integrante del Grupo',
        accentColor: pickNextColor(ontologies.length),
        imageUrl: finalCover,
        individualImages: Object.keys(speciesPhotos).length > 0 ? speciesPhotos : undefined,
        emoji: '🐾',
        rawText: rawContent,
      });

      await onReload();
      setSuccessMsg(
        result.savedIn === 'cloud'
          ? `¡Guardado en la Base de Datos Compartida! "${animalName || fileName}" y las fotos de sus ${detectedSpecies.length} especies ya son visibles para todos los dispositivos.`
          : `¡Listo en modo local! "${animalName || fileName}" se guardó en este dispositivo. (Configura Supabase en Render para compartirlo con todo el equipo.)`
      );
      setRawContent('');
      setFileName('');
      setPreviewReport(null);
      setPreviewStats(null);
      setDetectedSpecies([]);
      setSpeciesPhotos({});
      setAnimalName('');
      setAuthorName('');
      setCoverPhotoDataUrl('');
      setCoverPhotoUrlInput('');
      setCoverFileName('');
      setGithubUrl('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la ontología. Verifica la conexión o el tamaño de las imágenes.'
      );
    } finally {
      setSavingToDb(false);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await removeUserOntology(id);
      await onReload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar la ontología.');
    }
  };

  const downloadFile = (content: string, name: string) => {
    const blob = new Blob([content], { type: 'application/rdf+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const osoOnt = ontologies.find((o) => o.id === 'oso_hormiguero');
  const assignedPhotosCount = detectedSpecies.filter((sp) => Boolean(speciesPhotos[sp.shortName])).length;

  return (
    <div>
      {/* Cloud Database Status Banner */}
      <div
        className="card"
        style={{
          padding: 11,
          background:
            cloudStatus === 'connected'
              ? '#ecfdf5'
              : cloudStatus === 'error'
              ? '#fff1f2'
              : '#fffbeb',
          borderColor:
            cloudStatus === 'connected'
              ? '#86efac'
              : cloudStatus === 'error'
              ? '#fda4af'
              : '#fde68a',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {cloudStatus === 'connected' ? (
            <Cloud size={18} color="#16a34a" />
          ) : (
            <CloudOff size={18} color={cloudStatus === 'error' ? '#e11d48' : '#d97706'} />
          )}
          <div style={{ fontSize: '0.76rem' }}>
            <strong style={{ display: 'block', color: 'var(--ink)' }}>
              {cloudStatus === 'connected'
                ? 'Base de Datos Compartida (Supabase) Conectada'
                : cloudStatus === 'error'
                ? 'Error conectando a Supabase'
                : 'Modo Local (sin BDD compartida)'}
            </strong>
            <span style={{ color: 'var(--ink-muted)' }}>
              {cloudStatus === 'connected'
                ? 'Todo lo que subas aquí lo verán tus compañeros desde cualquier celular.'
                : cloudStatus === 'error'
                ? cloudError || 'Verifica VITE_SUPABASE_URL, la clave y el SQL de la tabla.'
                : 'Configura Supabase en Render para que todos compartan las ontologías.'}
            </span>
          </div>
        </div>
        <button className="btn btn-outline btn-sm" style={{ padding: 6 }} onClick={() => onReload()} title="Sincronizar">
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Starter Templates Download */}
      <div className="card" style={{ background: 'linear-gradient(135deg, #ecfdf5, #e0f2fe)' }}>
        <h3 style={{ fontSize: '0.96rem', marginBottom: 4 }}>📦 Plantillas Base para el Grupo (Protégé)</h3>
        <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '0 0 10px' }}>
          Descarga <code>core_base.owl</code> (v1.2 con clasificación de Organismos y Crías) y el ejemplo del <strong>Oso Hormiguero</strong>.
        </p>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-sm" onClick={() => downloadFile(coreRawText, 'core_base.owl')}>
            <Download size={14} /> core_base.owl
          </button>
          {osoOnt && (
            <button className="btn btn-outline btn-sm" onClick={() => downloadFile(osoOnt.rawText, 'oso_hormiguero.owl')}>
              <Download size={14} /> oso_hormiguero.owl
            </button>
          )}
        </div>
      </div>

      {/* Upload & Validate OWL Form (UC-06) */}
      <div className="card">
        <h3 style={{ fontSize: '1rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Upload size={17} color="#16a34a" /> Subir Ontología .OWL y Fotos por Especie
        </h3>
        <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', margin: '0 0 12px' }}>
          Paso 1: sube tu archivo <code>.owl</code> o <code>.ttl</code>. ZooTec detectará automáticamente cada especie/ejemplar para que subas su fotografía específica.
        </p>

        {/* STEP 1: OWL File Picker */}
        <label
          style={{
            display: 'block',
            border: '2.5px dashed #86efac',
            borderRadius: 16,
            padding: 14,
            textAlign: 'center',
            background: '#f8fdf9',
            cursor: 'pointer',
            marginBottom: 10,
          }}
        >
          <FileCode2 size={26} color="#16a34a" style={{ marginBottom: 4 }} />
          <div style={{ fontWeight: 800, fontSize: '0.85rem', color: '#166534' }}>
            {fileName ? `📄 ${fileName}` : 'Paso 1: Toca aquí para elegir archivo .owl o .ttl'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 2 }}>
            Ej. aura_tinosa_romero.owl, jaguar_garcia.owl
          </div>
          <input
            type="file"
            accept=".owl,.rdf,.ttl,.xml"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
        </label>

        {/* GitHub Raw URL Loader */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          <input
            type="url"
            className="input-field"
            placeholder="O pega URL GitHub Raw (https://raw.githubusercontent.com/...)"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
          />
          <button className="btn btn-soft btn-sm" onClick={handleFetchUrl} disabled={loadingUrl}>
            <Globe size={15} /> {loadingUrl ? '...' : 'Traer'}
          </button>
        </div>

        {/* Metadata fields */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            className="input-field"
            placeholder="Animal principal (ej. Aura Tiñosa)"
            value={animalName}
            onChange={(e) => setAnimalName(e.target.value)}
          />
          <input
            type="text"
            className="input-field"
            placeholder="Integrante (ej. Luz Fátima)"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
          />
        </div>

        {/* Cover Photo (Group representative) */}
        <div
          style={{
            background: '#f8fafc',
            border: '2px solid #dbeafe',
            borderRadius: 16,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AnimalAvatar
              imageUrl={activeCoverUrl || Object.values(speciesPhotos)[0]}
              label={animalName || 'Portada del grupo'}
              fallbackEmoji="📷"
              size={62}
              borderColor="#93c5fd"
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontSize: '0.84rem', color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                Paso 2: Foto de portada del grupo animal
              </strong>
              <label className="btn btn-soft btn-sm" style={{ cursor: 'pointer' }}>
                <Camera size={14} /> {coverFileName ? 'Cambiar portada' : 'Subir portada (JPG/PNG)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverPhotoChange}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          </div>
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ImageIcon size={15} color="#64748b" />
            <input
              type="url"
              className="input-field"
              style={{ padding: '7px 10px', fontSize: '0.78rem' }}
              placeholder="O pega URL de imagen de portada (opcional)"
              value={coverPhotoUrlInput}
              onChange={(e) => {
                setCoverPhotoUrlInput(e.target.value);
                if (e.target.value.trim()) {
                  setCoverPhotoDataUrl('');
                  setCoverFileName('');
                }
              }}
            />
          </div>
        </div>

        {/* STEP 3: Per-Species Specific Photos! */}
        {detectedSpecies.length > 0 && (
          <div
            style={{
              background: '#f0fdf4',
              border: '2px solid #86efac',
              borderRadius: 16,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.86rem', color: '#14532d', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Images size={16} color="#16a34a" /> Paso 3: Fotos específicas por especie ({detectedSpecies.length})
              </strong>
              <span className="badge badge-green">
                {assignedPhotosCount}/{detectedSpecies.length} con foto propia
              </span>
            </div>
            <p style={{ fontSize: '0.74rem', color: '#166534', margin: '0 0 10px' }}>
              Asigna una fotografía distinta a cada especie/ejemplar detectado en tu <code>.owl</code>. Si dejas alguna sin foto, usará la portada.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {detectedSpecies.map((sp) => {
                const spImg = speciesPhotos[sp.shortName];
                return (
                  <div
                    key={sp.uri}
                    style={{
                      background: '#ffffff',
                      border: '1.5px solid #bbf7d0',
                      borderRadius: 13,
                      padding: '8px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <AnimalAvatar
                      imageUrl={spImg || activeCoverUrl}
                      label={sp.label}
                      fallbackEmoji="📷"
                      size={48}
                      borderColor={spImg ? '#16a34a' : '#cbd5e1'}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: '0.82rem', display: 'block', color: 'var(--ink)' }}>
                        {sp.label}
                      </strong>
                      <div style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                        {sp.scientificName || sp.organismGroup}
                        {sp.offspringCount !== undefined ? ` · 👶 ${sp.offspringCount} cría(s)` : ''}
                      </div>
                    </div>
                    <label className={`btn btn-sm ${spImg ? 'btn-outline' : 'btn-soft'}`} style={{ cursor: 'pointer', flexShrink: 0 }}>
                      <Camera size={13} /> {spImg ? 'Cambiar' : 'Foto'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSpeciesPhotoChange(sp.shortName, e)}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {errorMsg && (
          <div style={{ background: '#ffe4e6', color: '#9f1239', padding: 10, borderRadius: 12, fontSize: '0.8rem', fontWeight: 700, marginBottom: 10 }}>
            ❌ {errorMsg}
          </div>
        )}

        {successMsg && (
          <div style={{ background: '#dcfce7', color: '#166534', padding: 10, borderRadius: 12, fontSize: '0.8rem', fontWeight: 700, marginBottom: 10 }}>
            🎉 {successMsg}
          </div>
        )}

        {/* Live Validation Preview */}
        {previewReport && previewStats && (
          <div
            style={{
              background: '#f8fafc',
              border: '2px solid #cbd5e1',
              borderRadius: 15,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: '0.86rem' }}>🛡️ Reporte del SchemaValidator</strong>
              <span
                className={`badge ${
                  previewReport.status === 'consistent'
                    ? 'badge-green'
                    : previewReport.status === 'warnings'
                    ? 'badge-amber'
                    : 'badge-red'
                }`}
              >
                {previewReport.status === 'consistent' && <CheckCircle2 size={13} />}
                {previewReport.status === 'warnings' && <AlertTriangle size={13} />}
                {previewReport.status === 'inconsistent' && <XCircle size={13} />}
                Puntaje {previewReport.score}%
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className="badge badge-sky">{previewStats.classes} clases</span>
              <span className="badge badge-sky">{detectedSpecies.length} especies/ejemplares</span>
              <span className="badge badge-purple">✨ {previewStats.inferred} tripletas inferidas</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.76rem' }}>
              {previewReport.checks.map((ck) => (
                <div key={ck.id}>
                  <span>{ck.passed ? '✅' : ck.severity === 'error' ? '❌' : '⚠️'}</span>{' '}
                  <strong>{ck.label}:</strong> {ck.detail}
                </div>
              ))}
            </div>

            <button
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 12 }}
              onClick={handleCommitImport}
              disabled={savingToDb}
            >
              {savingToDb
                ? '⏳ Guardando en Base de Datos...'
                : cloudStatus === 'connected'
                ? '☁️ Guardar y Compartir con Todo el Equipo'
                : '✅ Integrar Ontología y Fotos de Especies a ZooTec'}
            </button>
          </div>
        )}
      </div>

      {/* Loaded Ontologies Summary */}
      <div className="section-header">
        <h3 className="section-title">📚 Ontologías Cargadas ({ontologies.length})</h3>
      </div>

      {ontologies.map((ont) => (
        <div key={ont.id} className="card" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <AnimalAvatar
                imageUrl={ont.imageUrl}
                label={ont.animalName}
                fallbackEmoji={ont.emoji}
                size={44}
                borderColor={ont.accentColor}
              />
              <div>
                <strong style={{ fontSize: '0.88rem' }}>{ont.animalName}</strong>
                <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  {ont.fileName} · {ont.author}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                className={`badge ${
                  ont.validation.status === 'consistent'
                    ? 'badge-green'
                    : ont.validation.status === 'warnings'
                    ? 'badge-amber'
                    : 'badge-red'
                }`}
              >
                {ont.validation.score}%
              </span>
              {ont.isUserImported && (
                <button
                  className="btn btn-outline btn-sm"
                  style={{ padding: 6, color: '#e11d48' }}
                  onClick={() => handleRemove(ont.id)}
                  aria-label="Eliminar ontología importada"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
