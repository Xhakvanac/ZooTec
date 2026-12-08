import { getShortName, TripleStore } from './tripleStore';
import { NS, SparqlResult, Triple } from './types';

export interface SparqlPreset {
  id: string;
  title: string;
  kidTitle: string;
  description: string;
  category: 'inferencia' | 'numerica' | 'relaciones' | 'axiomas';
  query: string;
}

export const SPARQL_PRESETS: SparqlPreset[] = [
  {
    id: 'inferred-conservation',
    title: 'Especies Prioritarias (Inferencia OWL)',
    kidTitle: '🛡️ ¿Qué animales necesitan protección urgente?',
    description: 'Consulta la clase inferida core:EspeciePrioritariaConservacion deducida por el razonador.',
    category: 'inferencia',
    query: `PREFIX core: <http://bioontoapp.edu/ontologies/core#>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

SELECT DISTINCT ?animal ?nombreCientifico ?estado ?peso
WHERE {
  ?animal rdf:type core:EspeciePrioritariaConservacion .
  ?animal core:tieneEstadoConservacion ?estado .
  OPTIONAL { ?animal core:nombreCientifico ?nombreCientifico . }
  OPTIONAL { ?animal core:pesoPromedioKg ?peso . }
}
ORDER BY DESC(?peso)`,
  },
  {
    id: 'heavy-animals',
    title: 'Filtro numérico: Animales de más de 20 kg',
    kidTitle: '⚖️ ¿Cuáles son los animales más pesados (> 20 kg)?',
    description: 'Usa FILTER numérico sobre core:pesoPromedioKg junto con la clase inferida core:AnimalDeGranTamanio.',
    category: 'numerica',
    query: `PREFIX core: <http://bioontoapp.edu/ontologies/core#>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

SELECT DISTINCT ?animal ?peso ?vida ?habitat
WHERE {
  ?animal rdf:type core:Animal .
  ?animal core:pesoPromedioKg ?peso .
  ?animal core:esperanzaVidaAnios ?vida .
  ?animal core:tieneHabitat ?habitat .
  FILTER(?peso > 20)
}
ORDER BY DESC(?peso)`,
  },
  {
    id: 'insect-controllers',
    title: 'Controladores Biológicos y su Dieta',
    kidTitle: '🐜 ¿Quiénes comen insectos sociales y dónde viven?',
    description: 'Cruza la clase inferida core:EspecialistaInsectivoro con alimento y hábitat.',
    category: 'relaciones',
    query: `PREFIX core: <http://bioontoapp.edu/ontologies/core#>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>

SELECT DISTINCT ?animal ?alimento ?habitat
WHERE {
  ?animal rdf:type core:EspecialistaInsectivoro .
  ?animal core:seAlimentaDe ?alimento .
  ?animal core:tieneHabitat ?habitat .
}`,
  },
  {
    id: 'inverse-prey',
    title: 'Propiedad Inversa Inferida (esPresaDe)',
    kidTitle: '🔄 Cadena alimenticia inversa (¿Quién es presa de quién?)',
    description: 'Demuestra la inferencia owl:inverseOf entre core:esDepredadorDe y core:esPresaDe.',
    category: 'inferencia',
    query: `PREFIX core: <http://bioontoapp.edu/ontologies/core#>

SELECT DISTINCT ?presa ?depredador
WHERE {
  ?presa core:esPresaDe ?depredador .
}`,
  },
  {
    id: 'disjoint-axioms',
    title: 'Inspeccionar Clases Disjuntas (TBox)',
    kidTitle: '🚫 ¿Qué grupos de animales NO se pueden mezclar?',
    description: 'Consulta metadatos ontológicos (owl:disjointWith) directamente sobre el grafo.',
    category: 'axiomas',
    query: `PREFIX owl: <http://www.w3.org/2002/07/owl#>

SELECT DISTINCT ?claseA ?claseB
WHERE {
  ?claseA owl:disjointWith ?claseB .
}
LIMIT 20`,
  },
];

interface Pattern {
  s: string;
  p: string;
  o: string;
  optional: boolean;
}

interface FilterExpr {
  raw: string;
}

interface Binding {
  raw: string;
  isLiteral: boolean;
  inferred: boolean;
}

function tokenizePatternLine(line: string): string[] {
  const tokens: string[] = [];
  let cur = '';
  let inQuote = false;
  let inAngle = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== '\\') {
      inQuote = !inQuote;
      cur += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === '<') inAngle = true;
      else if (ch === '>') inAngle = false;
      if (!inAngle && /\s/.test(ch)) {
        if (cur) {
          tokens.push(cur);
          cur = '';
        }
        continue;
      }
    }
    cur += ch;
  }
  if (cur) tokens.push(cur);
  return tokens;
}

function resolveTerm(term: string, prefixes: Record<string, string>): { value: string; isVar: boolean; isLiteral: boolean } {
  const t = term.trim();
  if (t.startsWith('?') || t.startsWith('$')) {
    return { value: t.slice(1), isVar: true, isLiteral: false };
  }
  if (t === 'a') {
    return { value: `${NS.RDF}type`, isVar: false, isLiteral: false };
  }
  if (t.startsWith('<') && t.endsWith('>')) {
    return { value: t.slice(1, -1), isVar: false, isLiteral: false };
  }
  if (t.startsWith('"') && t.endsWith('"')) {
    return { value: t.slice(1, -1), isVar: false, isLiteral: true };
  }
  const idx = t.indexOf(':');
  if (idx >= 0) {
    const pref = t.slice(0, idx);
    const loc = t.slice(idx + 1);
    if (prefixes[pref]) {
      return { value: `${prefixes[pref]}${loc}`, isVar: false, isLiteral: false };
    }
  }
  return { value: t, isVar: false, isLiteral: false };
}

function evaluateFilter(filter: FilterExpr, row: Record<string, Binding>, store: TripleStore): boolean {
  const expr = filter.raw.trim();

  // CONTAINS(LCASE(STR(?x)), "text") or CONTAINS(?x, "text")
  const containsMatch = expr.match(/^CONTAINS\s*\(\s*(?:LCASE\s*\(\s*)?(?:STR\s*\(\s*)?\?([A-Za-z0-9_]+)\s*\)?\s*\)?\s*,\s*"([^"]*)"\s*\)$/i);
  if (containsMatch) {
    const v = row[containsMatch[1]];
    if (!v) return false;
    const text = (v.isLiteral ? v.raw : store.getLabel(v.raw)).toLowerCase();
    return text.includes(containsMatch[2].toLowerCase());
  }

  // REGEX(?x, "pat", "i")
  const regexMatch = expr.match(/^REGEX\s*\(\s*(?:STR\s*\(\s*)?\?([A-Za-z0-9_]+)\s*\)?\s*,\s*"([^"]*)"(?:\s*,\s*"([^"]*)")?\s*\)$/i);
  if (regexMatch) {
    const v = row[regexMatch[1]];
    if (!v) return false;
    const text = v.isLiteral ? v.raw : store.getLabel(v.raw);
    try {
      return new RegExp(regexMatch[2], regexMatch[3] || 'i').test(text);
    } catch {
      return false;
    }
  }

  // Binary comparison: ?var OP value (or ?var1 OP ?var2)
  const cmpMatch = expr.match(/^\?([A-Za-z0-9_]+)\s*(>=|<=|!=|=|>|<)\s*(.+)$/);
  if (cmpMatch) {
    const leftBind = row[cmpMatch[1]];
    if (!leftBind) return false;
    const op = cmpMatch[2];
    const rightRaw = cmpMatch[3].trim();

    let rightVal = rightRaw;
    if (rightRaw.startsWith('?')) {
      const rb = row[rightRaw.slice(1)];
      if (!rb) return false;
      rightVal = rb.raw;
    } else if (rightRaw.startsWith('"') && rightRaw.endsWith('"')) {
      rightVal = rightRaw.slice(1, -1);
    }

    const leftNum = parseFloat(leftBind.raw);
    const rightNum = parseFloat(rightVal);
    if (!Number.isNaN(leftNum) && !Number.isNaN(rightNum)) {
      if (op === '>') return leftNum > rightNum;
      if (op === '<') return leftNum < rightNum;
      if (op === '>=') return leftNum >= rightNum;
      if (op === '<=') return leftNum <= rightNum;
      if (op === '=') return leftNum === rightNum;
      if (op === '!=') return leftNum !== rightNum;
    } else {
      const lStr = leftBind.raw.toLowerCase();
      const rStr = rightVal.toLowerCase();
      if (op === '=') return lStr === rStr;
      if (op === '!=') return lStr !== rStr;
      if (op === '>') return lStr > rStr;
      if (op === '<') return lStr < rStr;
      if (op === '>=') return lStr >= rStr;
      if (op === '<=') return lStr <= rStr;
    }
  }

  return true;
}

export function executeSparql(
  query: string,
  store: TripleStore,
  includeInferred = true
): SparqlResult {
  const t0 = performance.now();
  try {
    const prefixes: Record<string, string> = { ...store.prefixes };
    const prefixRegex = /PREFIX\s+([A-Za-z0-9_-]*):\s*<([^>]+)>/gi;
    let pm: RegExpExecArray | null;
    while ((pm = prefixRegex.exec(query)) !== null) {
      prefixes[pm[1]] = pm[2];
    }

    const selectMatch = query.match(/SELECT\s+(DISTINCT\s+)?([\s\S]*?)WHERE\s*\{/i);
    if (!selectMatch) {
      throw new Error('La consulta debe tener la forma SELECT ?vars WHERE { ... }');
    }
    const isDistinct = Boolean(selectMatch[1]);
    const selectClause = selectMatch[2].trim();

    const whereStart = query.indexOf('{', selectMatch.index ?? 0);
    // Find matching closing brace for WHERE
    let depth = 0;
    let whereEnd = -1;
    for (let i = whereStart; i < query.length; i++) {
      if (query[i] === '{') depth++;
      else if (query[i] === '}') {
        depth--;
        if (depth === 0) {
          whereEnd = i;
          break;
        }
      }
    }
    if (whereEnd < 0) {
      throw new Error('Falta cerrar la llave "}" del bloque WHERE.');
    }

    const whereBody = query.slice(whereStart + 1, whereEnd);
    const tail = query.slice(whereEnd + 1);

    const patterns: Pattern[] = [];
    const filters: FilterExpr[] = [];

    // Extract OPTIONAL blocks
    let remaining = whereBody.replace(/OPTIONAL\s*\{([\s\S]*?)\}/gi, (_m, inner: string) => {
      const lines = inner
        .split(/\.\s*(?:\n|$)/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const l of lines) {
        const toks = tokenizePatternLine(l.replace(/\.$/, '').trim());
        if (toks.length >= 3) {
          patterns.push({ s: toks[0], p: toks[1], o: toks.slice(2).join(' '), optional: true });
        }
      }
      return '';
    });

    // Extract FILTER(...) expressions
    remaining = remaining.replace(/FILTER\s*\(([\s\S]*?)\)\s*\.?/gi, (_m, inner: string) => {
      filters.push({ raw: inner.trim() });
      return '';
    });

    // Remaining mandatory triple patterns
    const mandatoryLines = remaining
      .split(/\.\s*(?:\n|$)/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const l of mandatoryLines) {
      const clean = l.replace(/\.$/, '').trim();
      if (!clean || clean.startsWith('#')) continue;
      const toks = tokenizePatternLine(clean);
      if (toks.length >= 3) {
        patterns.push({ s: toks[0], p: toks[1], o: toks.slice(2).join(' '), optional: false });
      }
    }

    if (patterns.length === 0) {
      throw new Error('No se encontraron patrones de tripletas válidos dentro de WHERE { ... }.');
    }

    const allTriples = store.getAllTriples(includeInferred);
    let triplesScanned = 0;

    const matchPattern = (
      pat: Pattern,
      currentBindings: Array<Record<string, Binding>>
    ): Array<Record<string, Binding>> => {
      const sTerm = resolveTerm(pat.s, prefixes);
      const pTerm = resolveTerm(pat.p, prefixes);
      const oTerm = resolveTerm(pat.o, prefixes);
      const next: Array<Record<string, Binding>> = [];

      for (const row of currentBindings) {
        const boundS = sTerm.isVar ? row[sTerm.value]?.raw : sTerm.value;
        const boundP = pTerm.isVar ? row[pTerm.value]?.raw : pTerm.value;
        const boundO = oTerm.isVar ? row[oTerm.value]?.raw : oTerm.value;

        const candidates: Triple[] = store.match(boundS, boundP, boundO, includeInferred);
        triplesScanned += candidates.length;

        let matchedAny = false;
        for (const t of candidates) {
          if (t.subject.startsWith('_:') || t.object.startsWith('_:')) continue;
          const nextRow: Record<string, Binding> = { ...row };
          let ok = true;

          if (sTerm.isVar) {
            if (nextRow[sTerm.value] && nextRow[sTerm.value].raw !== t.subject) ok = false;
            else nextRow[sTerm.value] = { raw: t.subject, isLiteral: false, inferred: Boolean(t.inferred) };
          }
          if (ok && pTerm.isVar) {
            if (nextRow[pTerm.value] && nextRow[pTerm.value].raw !== t.predicate) ok = false;
            else nextRow[pTerm.value] = { raw: t.predicate, isLiteral: false, inferred: Boolean(t.inferred) };
          }
          if (ok && oTerm.isVar) {
            if (nextRow[oTerm.value] && nextRow[oTerm.value].raw !== t.object) ok = false;
            else nextRow[oTerm.value] = { raw: t.object, isLiteral: t.isLiteral, inferred: Boolean(t.inferred) };
          }
          if (ok) {
            matchedAny = true;
            next.push(nextRow);
          }
        }
        if (!matchedAny && pat.optional) {
          next.push({ ...row });
        }
      }
      return next;
    };

    let rows: Array<Record<string, Binding>> = [{}];
    const mandatory = patterns.filter((p) => !p.optional);
    const optionals = patterns.filter((p) => p.optional);

    for (const pat of mandatory) {
      rows = matchPattern(pat, rows);
      if (rows.length === 0) break;
    }
    for (const pat of optionals) {
      rows = matchPattern(pat, rows);
    }

    // Apply FILTERs
    for (const f of filters) {
      rows = rows.filter((r) => evaluateFilter(f, r, store));
    }

    // Determine output variables
    let variables: string[];
    if (selectClause === '*') {
      const vSet = new Set<string>();
      for (const r of rows) Object.keys(r).forEach((k) => vSet.add(k));
      variables = Array.from(vSet);
    } else {
      variables = Array.from(selectClause.matchAll(/\?([A-Za-z0-9_]+)/g)).map((m) => m[1]);
    }

    // ORDER BY
    const orderMatch = tail.match(/ORDER\s+BY\s+(ASC|DESC)?\s*\(?\?([A-Za-z0-9_]+)\)?/i);
    if (orderMatch) {
      const dir = (orderMatch[1] || 'ASC').toUpperCase() === 'DESC' ? -1 : 1;
      const vName = orderMatch[2];
      rows.sort((a, b) => {
        const av = a[vName]?.raw ?? '';
        const bv = b[vName]?.raw ?? '';
        const an = parseFloat(av);
        const bn = parseFloat(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn)) return (an - bn) * dir;
        return av.localeCompare(bv) * dir;
      });
    }

    // DISTINCT
    if (isDistinct) {
      const seen = new Set<string>();
      rows = rows.filter((r) => {
        const key = variables.map((v) => r[v]?.raw ?? '').join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    // LIMIT
    const limitMatch = tail.match(/LIMIT\s+(\d+)/i);
    if (limitMatch) {
      rows = rows.slice(0, parseInt(limitMatch[1], 10));
    }

    let inferredMatches = 0;
    const formattedRows = rows.map((r) => {
      const out: Record<string, { raw: string; label: string; isLiteral: boolean; inferred: boolean }> = {};
      let rowHasInf = false;
      for (const v of variables) {
        const b = r[v];
        if (b) {
          if (b.inferred) rowHasInf = true;
          out[v] = {
            raw: b.raw,
            label: b.isLiteral ? b.raw : store.getLabel(b.raw),
            isLiteral: b.isLiteral,
            inferred: b.inferred,
          };
        } else {
          out[v] = { raw: '', label: '—', isLiteral: true, inferred: false };
        }
      }
      if (rowHasInf) inferredMatches++;
      return out;
    });

    return {
      variables,
      rows: formattedRows,
      executionMs: Math.max(0.2, Math.round((performance.now() - t0) * 10) / 10),
      triplesScanned: Math.max(triplesScanned, allTriples.length),
      inferredMatches,
    };
  } catch (err) {
    return {
      variables: [],
      rows: [],
      executionMs: Math.round((performance.now() - t0) * 10) / 10,
      triplesScanned: 0,
      inferredMatches: 0,
      error: err instanceof Error ? err.message : 'Error ejecutando consulta SPARQL.',
    };
  }
}
