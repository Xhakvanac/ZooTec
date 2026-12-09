export interface SharedOntologyRecord {
  id: string;
  fileName: string;
  animalName: string;
  author: string;
  accentColor: string;
  imageUrl?: string;
  individualImages?: Record<string, string>;
  emoji?: string;
  rawText: string;
}

interface SupabaseRow {
  id: string;
  file_name: string;
  animal_name: string;
  author: string;
  accent_color: string;
  image_url: string | null;
  individual_images: Record<string, string> | null;
  emoji: string | null;
  raw_text: string;
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export function isCloudDbConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function supabaseHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function fetchCloudOntologies(): Promise<{
  records: SharedOntologyRecord[];
  ok: boolean;
  error?: string;
}> {
  if (!isCloudDbConfigured()) {
    return { records: [], ok: false };
  }
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/ontologies?select=*&order=created_at.asc`,
      {
        method: 'GET',
        headers: supabaseHeaders(),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      return { records: [], ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 120)}` };
    }
    const rows: SupabaseRow[] = await res.json();
    const records: SharedOntologyRecord[] = rows.map((r) => ({
      id: r.id,
      fileName: r.file_name,
      animalName: r.animal_name,
      author: r.author,
      accentColor: r.accent_color || '#16a34a',
      imageUrl: r.image_url || undefined,
      individualImages: r.individual_images || undefined,
      emoji: r.emoji || '🐾',
      rawText: r.raw_text,
    }));
    return { records, ok: true };
  } catch (err) {
    return {
      records: [],
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red conectando a Supabase.',
    };
  }
}

export async function insertCloudOntology(entry: SharedOntologyRecord): Promise<void> {
  if (!isCloudDbConfigured()) {
    throw new Error('Base de datos en la nube no configurada.');
  }
  const payload = {
    id: entry.id,
    file_name: entry.fileName,
    animal_name: entry.animalName,
    author: entry.author,
    accent_color: entry.accentColor,
    image_url: entry.imageUrl || null,
    individual_images: entry.individualImages || {},
    emoji: entry.emoji || '🐾',
    raw_text: entry.rawText,
  };
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ontologies`, {
    method: 'POST',
    headers: supabaseHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`No se pudo guardar en Supabase (HTTP ${res.status}): ${txt.slice(0, 160)}`);
  }
}

export async function deleteCloudOntology(id: string): Promise<void> {
  if (!isCloudDbConfigured()) return;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/ontologies?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: supabaseHeaders(),
    }
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`No se pudo eliminar de Supabase (HTTP ${res.status}): ${txt.slice(0, 160)}`);
  }
}
