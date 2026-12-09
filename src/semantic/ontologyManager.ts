import {
  deleteCloudOntology,
  fetchCloudOntologies,
  insertCloudOntology,
  isCloudDbConfigured,
  SharedOntologyRecord,
} from './cloudDb';
import { parseOntology } from './owlParser';
import { ReasoningSummary, runReasoner } from './reasoner';
import { validateOntology } from './schemaValidator';
import { TripleStore } from './tripleStore';
import { AnimalProfile, LoadedOntologyMeta, ParsedOntology } from './types';

const STORAGE_KEY = 'bioonto_kids_user_ontologies_v1';

interface ManifestFile {
  core: string;
  members: Array<{
    id: string;
    file: string;
    animalName: string;
    author: string;
    role: string;
    accentColor: string;
    image?: string;
    individualImages?: Record<string, string>;
    emoji: string;
  }>;
}

export interface KnowledgeBaseState {
  store: TripleStore;
  ontologies: LoadedOntologyMeta[];
  animals: AnimalProfile[];
  reasoning: ReasoningSummary;
  coreRawText: string;
  cloudStatus: 'connected' | 'local_only' | 'error';
  cloudError?: string;
}

const PALETTE = ['#16a34a', '#d97706', '#0284c7', '#9333ea', '#e11d48', '#0d9488'];

export function getSavedUserOntologies(): SharedOntologyRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalUserOntology(entry: SharedOntologyRecord): void {
  const existing = getSavedUserOntologies().filter((e) => e.id !== entry.id);
  existing.push(entry);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
}

function removeLocalUserOntology(id: string): void {
  const existing = getSavedUserOntologies().filter((e) => e.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
}

export async function saveUserOntology(
  entry: SharedOntologyRecord
): Promise<{ savedIn: 'cloud' | 'local' }> {
  if (isCloudDbConfigured()) {
    await insertCloudOntology(entry);
    try {
      saveLocalUserOntology(entry);
    } catch {
      // Ignore localStorage quota error when already stored in cloud DB
    }
    return { savedIn: 'cloud' };
  }
  saveLocalUserOntology(entry);
  return { savedIn: 'local' };
}

export async function removeUserOntology(id: string): Promise<void> {
  if (isCloudDbConfigured()) {
    await deleteCloudOntology(id);
  }
  removeLocalUserOntology(id);
}

export async function loadKnowledgeBase(): Promise<KnowledgeBaseState> {
  const manifestRes = await fetch('/ontologies/manifest.json');
  if (!manifestRes.ok) {
    throw new Error('No se pudo cargar /ontologies/manifest.json');
  }
  const manifest: ManifestFile = await manifestRes.json();

  const coreRes = await fetch(manifest.core);
  if (!coreRes.ok) {
    throw new Error(`No se pudo cargar ${manifest.core}`);
  }
  const coreRawText = await coreRes.text();

  const store = new TripleStore();
  const parsedEntries: Array<{
    parsed: ParsedOntology;
    meta: Omit<
      LoadedOntologyMeta,
      | 'classCount'
      | 'individualCount'
      | 'objectPropCount'
      | 'dataPropCount'
      | 'axiomCount'
      | 'inferredCount'
      | 'validation'
    >;
  }> = [];

  // 1. Parse core ontology
  const coreParsed = parseOntology(coreRawText, 'core_base');
  store.addParsedOntology(coreParsed, coreParsed.creator || 'Equipo Base', '🧬');
  parsedEntries.push({
    parsed: coreParsed,
    meta: {
      id: 'core_base',
      fileName: 'core_base.owl',
      title: coreParsed.title || 'Ontología Base (Core)',
      comment: coreParsed.comment,
      animalName: 'Esquema Base Común',
      author: coreParsed.creator || 'Equipo Ingeniería del Conocimiento',
      role: 'Upper / Core Ontology',
      accentColor: '#0284c7',
      emoji: '🧬',
      isCore: true,
      isUserImported: false,
      format: coreParsed.format,
      rawText: coreRawText,
    },
  });

  // 2. Parse built-in member ontologies from manifest.json
  for (const m of manifest.members) {
    const res = await fetch(m.file);
    if (!res.ok) continue;
    const rawText = await res.text();
    const parsed = parseOntology(rawText, m.id);
    store.addParsedOntology(
      parsed,
      m.author || parsed.creator || 'Integrante',
      m.emoji || '🐾',
      m.image,
      m.individualImages
    );
    parsedEntries.push({
      parsed,
      meta: {
        id: m.id,
        fileName: m.file.split('/').pop() || `${m.id}.owl`,
        title: parsed.title || `Ontología: ${m.animalName}`,
        comment: parsed.comment,
        animalName: m.animalName,
        author: m.author || parsed.creator || 'Integrante',
        role: m.role || 'Integrante',
        accentColor: m.accentColor || '#16a34a',
        imageUrl: m.image,
        individualImages: m.individualImages,
        emoji: m.emoji || '🐾',
        isCore: false,
        isUserImported: false,
        format: parsed.format,
        rawText,
      },
    });
  }

  // 3. Load shared user ontologies from Cloud DB (Supabase) + fallback local entries
  let cloudStatus: KnowledgeBaseState['cloudStatus'] = 'local_only';
  let cloudError: string | undefined;
  const mergedUserMap = new Map<string, { record: SharedOntologyRecord; fromCloud: boolean }>();

  const localEntries = getSavedUserOntologies();
  for (const loc of localEntries) {
    mergedUserMap.set(loc.id, { record: loc, fromCloud: false });
  }

  if (isCloudDbConfigured()) {
    const cloudRes = await fetchCloudOntologies();
    if (cloudRes.ok) {
      cloudStatus = 'connected';
      // When cloud DB is active, cloud records are the shared source of truth
      mergedUserMap.clear();
      for (const rec of cloudRes.records) {
        mergedUserMap.set(rec.id, { record: rec, fromCloud: true });
      }
    } else {
      cloudStatus = 'error';
      cloudError = cloudRes.error;
    }
  }

  const userEntries = Array.from(mergedUserMap.values());
  for (let i = 0; i < userEntries.length; i++) {
    const { record: u, fromCloud } = userEntries[i];
    try {
      const parsed = parseOntology(u.rawText, u.id);
      store.addParsedOntology(
        parsed,
        u.author || parsed.creator || 'Integrante',
        u.emoji || '🐾',
        u.imageUrl,
        u.individualImages
      );
      parsedEntries.push({
        parsed,
        meta: {
          id: u.id,
          fileName: u.fileName,
          title: parsed.title || `Ontología: ${u.animalName}`,
          comment: parsed.comment,
          animalName: u.animalName,
          author: u.author || parsed.creator || 'Integrante',
          role: fromCloud ? '☁️ Compartido en BDD' : '📱 Guardado local',
          accentColor: u.accentColor || PALETTE[(i + 1) % PALETTE.length],
          imageUrl: u.imageUrl,
          individualImages: u.individualImages,
          emoji: u.emoji || '🐾',
          isCore: false,
          isUserImported: true,
          format: parsed.format,
          rawText: u.rawText,
        },
      });
    } catch {
      // Ignore corrupted entry
    }
  }

  // 4. Execute OWL Reasoner over the merged TripleStore
  const reasoning = runReasoner(store);

  // 5. Validate each ontology against core_base.owl
  const ontologies: LoadedOntologyMeta[] = parsedEntries.map(({ parsed, meta }) => {
    const validation = validateOntology(parsed, store, meta.isCore);
    const inferredForSource = store
      .getAllTriples(true)
      .filter((t) => t.inferred && t.sourceId === parsed.sourceId).length;
    return {
      ...meta,
      classCount: parsed.declaredClasses.length,
      individualCount: parsed.declaredIndividuals.length,
      objectPropCount: parsed.declaredObjectProperties.length,
      dataPropCount: parsed.declaredDataProperties.length,
      axiomCount:
        parsed.disjointPairs.length +
        parsed.equivalentClasses.length +
        parsed.subClassRestrictions.length +
        parsed.inversePairs.length,
      inferredCount: inferredForSource,
      validation,
    };
  });

  const animals = store.getAllAnimalProfiles();

  return {
    store,
    ontologies,
    animals,
    reasoning,
    coreRawText,
    cloudStatus,
    cloudError,
  };
}

export function pickNextColor(existingCount: number): string {
  return PALETTE[existingCount % PALETTE.length];
}
