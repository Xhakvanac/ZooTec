import {
  ClassExpr,
  EquivalentClassAxiom,
  NS,
  ParsedOntology,
  SubClassRestrictionAxiom,
  Triple,
} from './types';

function localName(uri: string): string {
  const hashIdx = uri.lastIndexOf('#');
  if (hashIdx >= 0) return uri.slice(hashIdx + 1);
  const slashIdx = uri.lastIndexOf('/');
  if (slashIdx >= 0) return uri.slice(slashIdx + 1);
  return uri;
}

function resolveUri(ref: string, baseUri: string): string {
  if (!ref) return baseUri;
  if (/^https?:\/\//i.test(ref) || ref.startsWith('urn:') || ref.startsWith('_:')) {
    return ref;
  }
  if (ref.startsWith('#')) {
    const cleanBase = baseUri.endsWith('#') ? baseUri.slice(0, -1) : baseUri;
    return `${cleanBase}${ref}`;
  }
  const cleanBase = baseUri.endsWith('#') || baseUri.endsWith('/') ? baseUri : `${baseUri}#`;
  return `${cleanBase}${ref}`;
}

export function detectOntologyFormat(rawText: string): 'rdfxml' | 'turtle' {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<rdf:RDF') || trimmed.includes('<owl:Class')) {
    return 'rdfxml';
  }
  return 'turtle';
}

export function parseOntology(rawText: string, sourceId: string): ParsedOntology {
  const format = detectOntologyFormat(rawText);
  if (format === 'rdfxml') {
    return parseRdfXml(rawText, sourceId);
  }
  return parseTurtle(rawText, sourceId);
}

function getAttr(el: Element, ns: string, local: string): string | null {
  return (
    el.getAttributeNS(ns, local) ??
    el.getAttribute(`rdf:${local}`) ??
    el.getAttribute(`xml:${local}`) ??
    el.getAttribute(local)
  );
}

function parseRdfXml(rawText: string, sourceId: string): ParsedOntology {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error(`Error de sintaxis XML en ${sourceId}: ${parseError.textContent?.slice(0, 180) ?? 'XML inválido'}`);
  }

  const root = doc.documentElement;
  const prefixes: Record<string, string> = {};
  for (const attr of Array.from(root.attributes)) {
    if (attr.name === 'xmlns') {
      prefixes[''] = attr.value;
    } else if (attr.name.startsWith('xmlns:')) {
      prefixes[attr.name.slice(6)] = attr.value;
    }
  }

  const baseUri =
    root.getAttribute('xml:base') ||
    root.getAttributeNS(NS.RDF, 'about') ||
    prefixes[''] ||
    `http://bioontoapp.edu/ontologies/${sourceId}`;

  const triples: Triple[] = [];
  const disjointPairs: Array<[string, string]> = [];
  const equivalentClasses: EquivalentClassAxiom[] = [];
  const subClassRestrictions: SubClassRestrictionAxiom[] = [];
  const inversePairs: Array<[string, string]> = [];
  const declaredClasses = new Set<string>();
  const declaredIndividuals = new Set<string>();
  const declaredObjectProperties = new Set<string>();
  const declaredDataProperties = new Set<string>();

  let bnodeSeq = 0;
  const nextBNode = () => `_:${sourceId}_b${++bnodeSeq}`;

  let ontologyUri = baseUri;
  let title = '';
  let comment = '';
  let creator = '';
  let version = '1.0.0';

  const fullTagUri = (el: Element): string => {
    if (el.namespaceURI) return `${el.namespaceURI}${el.localName}`;
    const [pref, loc] = el.tagName.includes(':') ? el.tagName.split(':') : ['', el.tagName];
    const ns = prefixes[pref] || baseUri;
    return `${ns}${loc}`;
  };

  const addTriple = (
    subject: string,
    predicate: string,
    object: string,
    isLiteral: boolean,
    datatype?: string,
    lang?: string
  ) => {
    triples.push({
      subject,
      predicate,
      object,
      isLiteral,
      datatype,
      lang,
      sourceId,
      inferred: false,
    });
  };

  const parseDatatypeRestriction = (el: Element): ClassExpr | null => {
    const onDtEl = Array.from(el.children).find((c) => fullTagUri(c) === `${NS.OWL}onDatatype`);
    const datatype = onDtEl ? resolveUri(getAttr(onDtEl, NS.RDF, 'resource') || `${NS.XSD}float`, baseUri) : `${NS.XSD}float`;
    const facets: Array<{
      facet: 'minInclusive' | 'maxInclusive' | 'minExclusive' | 'maxExclusive';
      value: number;
    }> = [];
    const withRestr = Array.from(el.children).find((c) => fullTagUri(c) === `${NS.OWL}withRestrictions`);
    if (withRestr) {
      for (const desc of Array.from(withRestr.children)) {
        for (const fEl of Array.from(desc.children)) {
          const loc = fEl.localName;
          if (
            loc === 'minInclusive' ||
            loc === 'maxInclusive' ||
            loc === 'minExclusive' ||
            loc === 'maxExclusive'
          ) {
            const num = parseFloat(fEl.textContent?.trim() || '');
            if (!Number.isNaN(num)) {
              facets.push({ facet: loc, value: num });
            }
          }
        }
      }
    }
    if (facets.length === 0) return null;
    return { kind: 'datatypeRestriction', datatype, facets };
  };

  const parseClassExpr = (el: Element): ClassExpr | null => {
    const about = getAttr(el, NS.RDF, 'about');
    const res = getAttr(el, NS.RDF, 'resource');
    const tagUri = fullTagUri(el);

    if (tagUri === `${NS.OWL}Restriction`) {
      let property = '';
      let filler: ClassExpr | null = null;
      let kind: 'someValuesFrom' | 'allValuesFrom' | 'hasValue' | null = null;
      let hasVal = '';
      let isLit = false;

      for (const child of Array.from(el.children)) {
        const cUri = fullTagUri(child);
        if (cUri === `${NS.OWL}onProperty`) {
          const r = getAttr(child, NS.RDF, 'resource');
          if (r) property = resolveUri(r, baseUri);
        } else if (cUri === `${NS.OWL}someValuesFrom` || cUri === `${NS.OWL}allValuesFrom`) {
          kind = cUri.endsWith('someValuesFrom') ? 'someValuesFrom' : 'allValuesFrom';
          const r = getAttr(child, NS.RDF, 'resource');
          if (r) {
            filler = { kind: 'named', uri: resolveUri(r, baseUri) };
          } else if (child.children.length > 0) {
            const firstChild = child.children[0];
            if (fullTagUri(firstChild) === `${NS.RDFS}Datatype`) {
              filler = parseDatatypeRestriction(firstChild);
            } else {
              filler = parseClassExpr(firstChild);
            }
          }
        } else if (cUri === `${NS.OWL}hasValue`) {
          kind = 'hasValue';
          const r = getAttr(child, NS.RDF, 'resource');
          if (r) {
            hasVal = resolveUri(r, baseUri);
            isLit = false;
          } else {
            hasVal = child.textContent?.trim() || '';
            isLit = true;
          }
        }
      }
      if (!property || !kind) return null;
      if (kind === 'hasValue') {
        return { kind: 'hasValue', property, value: hasVal, isLiteral: isLit };
      }
      if (!filler) return null;
      return { kind, property, filler };
    }

    if (tagUri === `${NS.RDFS}Datatype`) {
      return parseDatatypeRestriction(el);
    }

    // Check intersectionOf or unionOf children
    for (const child of Array.from(el.children)) {
      const cUri = fullTagUri(child);
      if (cUri === `${NS.OWL}intersectionOf` || cUri === `${NS.OWL}unionOf`) {
        const operands: ClassExpr[] = [];
        for (const item of Array.from(child.children)) {
          const parsed = parseClassExpr(item);
          if (parsed) operands.push(parsed);
        }
        if (operands.length > 0) {
          return {
            kind: cUri.endsWith('intersectionOf') ? 'intersection' : 'union',
            operands,
          };
        }
      }
    }

    if (about) return { kind: 'named', uri: resolveUri(about, baseUri) };
    if (res) return { kind: 'named', uri: resolveUri(res, baseUri) };
    return null;
  };

  const processNode = (el: Element): string => {
    const tagUri = fullTagUri(el);
    const aboutAttr = getAttr(el, NS.RDF, 'about');
    const idAttr = getAttr(el, NS.RDF, 'ID');
    const nodeIdAttr = getAttr(el, NS.RDF, 'nodeID');

    const subject = aboutAttr
      ? resolveUri(aboutAttr, baseUri)
      : idAttr
      ? resolveUri(`#${idAttr}`, baseUri)
      : nodeIdAttr
      ? `_:${sourceId}_${nodeIdAttr}`
      : nextBNode();

    if (tagUri !== `${NS.RDF}Description`) {
      addTriple(subject, `${NS.RDF}type`, tagUri, false);
    }

    if (tagUri === `${NS.OWL}Ontology` && aboutAttr) {
      ontologyUri = subject;
    } else if (tagUri === `${NS.OWL}Class` && !subject.startsWith('_:')) {
      declaredClasses.add(subject);
    } else if (tagUri === `${NS.OWL}NamedIndividual` && !subject.startsWith('_:')) {
      declaredIndividuals.add(subject);
    } else if (tagUri === `${NS.OWL}ObjectProperty` && !subject.startsWith('_:')) {
      declaredObjectProperties.add(subject);
    } else if (tagUri === `${NS.OWL}DatatypeProperty` && !subject.startsWith('_:')) {
      declaredDataProperties.add(subject);
    }

    // Check owl:AllDisjointClasses
    let isAllDisjoint = tagUri === `${NS.OWL}AllDisjointClasses`;
    const members: string[] = [];

    for (const child of Array.from(el.children)) {
      const predUri = fullTagUri(child);
      const resourceAttr = getAttr(child, NS.RDF, 'resource');
      const parseType = getAttr(child, NS.RDF, 'parseType');
      const datatypeAttr = getAttr(child, NS.RDF, 'datatype');
      const langAttr = child.getAttribute('xml:lang') || undefined;

      if (predUri === `${NS.RDF}type` && resourceAttr) {
        const typeUri = resolveUri(resourceAttr, baseUri);
        addTriple(subject, predUri, typeUri, false);
        if (typeUri === `${NS.OWL}AllDisjointClasses`) isAllDisjoint = true;
        if (typeUri === `${NS.OWL}Class` && !subject.startsWith('_:')) declaredClasses.add(subject);
        if (typeUri === `${NS.OWL}NamedIndividual` && !subject.startsWith('_:')) declaredIndividuals.add(subject);
        if (typeUri === `${NS.OWL}ObjectProperty` && !subject.startsWith('_:')) declaredObjectProperties.add(subject);
        if (typeUri === `${NS.OWL}DatatypeProperty` && !subject.startsWith('_:')) declaredDataProperties.add(subject);
        continue;
      }

      if (predUri === `${NS.OWL}members` && parseType === 'Collection') {
        for (const item of Array.from(child.children)) {
          const itemAbout = getAttr(item, NS.RDF, 'about') || getAttr(item, NS.RDF, 'resource');
          if (itemAbout) members.push(resolveUri(itemAbout, baseUri));
        }
        continue;
      }

      if (predUri === `${NS.OWL}disjointWith` && resourceAttr) {
        const target = resolveUri(resourceAttr, baseUri);
        addTriple(subject, predUri, target, false);
        if (!subject.startsWith('_:') && !target.startsWith('_:')) {
          disjointPairs.push([subject, target]);
        }
        continue;
      }

      if (predUri === `${NS.OWL}inverseOf` && resourceAttr) {
        const target = resolveUri(resourceAttr, baseUri);
        addTriple(subject, predUri, target, false);
        inversePairs.push([subject, target]);
        continue;
      }

      if (predUri === `${NS.OWL}equivalentClass`) {
        if (resourceAttr) {
          const target = resolveUri(resourceAttr, baseUri);
          addTriple(subject, predUri, target, false);
          equivalentClasses.push({
            classUri: subject,
            expression: { kind: 'named', uri: target },
            sourceId,
          });
        } else if (child.children.length > 0) {
          const expr = parseClassExpr(child.children[0]);
          if (expr && !subject.startsWith('_:')) {
            equivalentClasses.push({ classUri: subject, expression: expr, sourceId });
          }
          const bId = processNode(child.children[0]);
          addTriple(subject, predUri, bId, false);
        }
        continue;
      }

      if (predUri === `${NS.RDFS}subClassOf`) {
        if (resourceAttr) {
          addTriple(subject, predUri, resolveUri(resourceAttr, baseUri), false);
        } else if (child.children.length > 0) {
          const expr = parseClassExpr(child.children[0]);
          if (expr && !subject.startsWith('_:')) {
            subClassRestrictions.push({ classUri: subject, restriction: expr, sourceId });
          }
          const bId = processNode(child.children[0]);
          addTriple(subject, predUri, bId, false);
        }
        continue;
      }

      // Ontology metadata capture
      if (tagUri === `${NS.OWL}Ontology`) {
        const txt = child.textContent?.trim() || '';
        if (predUri === `${NS.RDFS}label` && txt) title = txt;
        if (predUri === `${NS.RDFS}comment` && txt) comment = txt;
        if ((predUri === `${NS.DC}creator` || predUri.endsWith('#creator')) && txt) creator = txt;
        if (predUri === `${NS.OWL}versionInfo` && txt) version = txt;
      }

      if (resourceAttr) {
        addTriple(subject, predUri, resolveUri(resourceAttr, baseUri), false);
      } else if (parseType === 'Collection') {
        for (const item of Array.from(child.children)) {
          const itemId = processNode(item);
          addTriple(subject, predUri, itemId, false);
        }
      } else if (child.children.length > 0) {
        const nestedId = processNode(child.children[0]);
        addTriple(subject, predUri, nestedId, false);
      } else {
        const textVal = child.textContent?.trim() ?? '';
        addTriple(subject, predUri, textVal, true, datatypeAttr || undefined, langAttr);
      }
    }

    if (isAllDisjoint && members.length > 1) {
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          disjointPairs.push([members[i], members[j]]);
          addTriple(members[i], `${NS.OWL}disjointWith`, members[j], false);
          addTriple(members[j], `${NS.OWL}disjointWith`, members[i], false);
        }
      }
    }

    return subject;
  };

  for (const el of Array.from(root.children)) {
    processNode(el);
  }

  return {
    sourceId,
    format: 'rdfxml',
    ontologyUri,
    title: title || localName(ontologyUri),
    comment,
    creator,
    version,
    prefixes,
    triples,
    disjointPairs,
    equivalentClasses,
    subClassRestrictions,
    inversePairs,
    declaredClasses: Array.from(declaredClasses),
    declaredIndividuals: Array.from(declaredIndividuals),
    declaredObjectProperties: Array.from(declaredObjectProperties),
    declaredDataProperties: Array.from(declaredDataProperties),
  };
}

/**
 * Lightweight Turtle (.ttl) parser supporting @prefix, rdf:type (`a`),
 * `;` and `,` shortcuts, typed literals, and language tags so teammates
 * exporting in Turtle from Protégé work seamlessly.
 */
function parseTurtle(rawText: string, sourceId: string): ParsedOntology {
  const prefixes: Record<string, string> = {
    rdf: NS.RDF,
    rdfs: NS.RDFS,
    owl: NS.OWL,
    xsd: NS.XSD,
    dc: NS.DC,
    core: NS.CORE,
  };

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const bodyLines: string[] = [];
  let baseUri = `http://bioontoapp.edu/ontologies/${sourceId}#`;

  for (const rawLine of lines) {
    // Strip comments outside quotes
    let inQuote = false;
    let cleaned = '';
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      if (ch === '"' && rawLine[i - 1] !== '\\') inQuote = !inQuote;
      if (ch === '#' && !inQuote && (i === 0 || /\s/.test(rawLine[i - 1]))) {
        break;
      }
      cleaned += ch;
    }
    const trimmed = cleaned.trim();
    if (!trimmed) continue;

    const prefMatch = trimmed.match(/^@?prefix\s+([A-Za-z0-9_-]*):\s*<([^>]+)>\s*\.?$/i);
    if (prefMatch) {
      prefixes[prefMatch[1]] = prefMatch[2];
      if (prefMatch[1] === '') baseUri = prefMatch[2];
      continue;
    }
    const baseMatch = trimmed.match(/^@?base\s*<([^>]+)>\s*\.?$/i);
    if (baseMatch) {
      baseUri = baseMatch[1];
      continue;
    }
    bodyLines.push(trimmed);
  }

  const expandTerm = (token: string): { value: string; isLiteral: boolean; datatype?: string; lang?: string } => {
    const t = token.trim();
    if (t === 'a') return { value: `${NS.RDF}type`, isLiteral: false };
    if (t.startsWith('<') && t.endsWith('>')) {
      return { value: resolveUri(t.slice(1, -1), baseUri), isLiteral: false };
    }
    const litMatch = t.match(/^"((?:[^"\\]|\\.)*)"(?:\^\^([^\s]+)|@([a-zA-Z-]+))?$/);
    if (litMatch) {
      const val = litMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
      let datatype: string | undefined;
      if (litMatch[2]) {
        const dt = litMatch[2];
        datatype = dt.startsWith('<') ? dt.slice(1, -1) : expandTerm(dt).value;
      }
      return { value: val, isLiteral: true, datatype, lang: litMatch[3] };
    }
    if (/^-?\d+(\.\d+)?$/.test(t)) {
      return {
        value: t,
        isLiteral: true,
        datatype: t.includes('.') ? `${NS.XSD}float` : `${NS.XSD}integer`,
      };
    }
    if (t.includes(':')) {
      const idx = t.indexOf(':');
      const pref = t.slice(0, idx);
      const loc = t.slice(idx + 1);
      const ns = prefixes[pref] ?? baseUri;
      return { value: `${ns}${loc}`, isLiteral: false };
    }
    return { value: resolveUri(t, baseUri), isLiteral: false };
  };

  // Tokenize statements separated by `.` outside quotes/brackets
  const text = bodyLines.join(' ');
  const statements: string[] = [];
  let cur = '';
  let inQuotes = false;
  let angleDepth = 0;
  let bracketDepth = 0;
  let parenDepth = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== '\\') inQuotes = !inQuotes;
    if (!inQuotes) {
      if (ch === '<') angleDepth++;
      else if (ch === '>') angleDepth = Math.max(0, angleDepth - 1);
      else if (ch === '[') bracketDepth++;
      else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
      else if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (
        ch === '.' &&
        angleDepth === 0 &&
        bracketDepth === 0 &&
        parenDepth === 0 &&
        (i === text.length - 1 || /\s/.test(text[i + 1]))
      ) {
        if (cur.trim()) statements.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) statements.push(cur.trim());

  const splitTopLevel = (str: string, sep: string): string[] => {
    const parts: string[] = [];
    let buf = '';
    let q = false;
    let ang = 0;
    let br = 0;
    let par = 0;
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === '"' && str[i - 1] !== '\\') q = !q;
      if (!q) {
        if (c === '<') ang++;
        else if (c === '>') ang = Math.max(0, ang - 1);
        else if (c === '[') br++;
        else if (c === ']') br = Math.max(0, br - 1);
        else if (c === '(') par++;
        else if (c === ')') par = Math.max(0, par - 1);
        else if (c === sep && ang === 0 && br === 0 && par === 0) {
          if (buf.trim()) parts.push(buf.trim());
          buf = '';
          continue;
        }
      }
      buf += c;
    }
    if (buf.trim()) parts.push(buf.trim());
    return parts;
  };

  const readFirstToken = (str: string): [string, string] => {
    const s = str.trim();
    if (s.startsWith('<')) {
      const end = s.indexOf('>');
      return [s.slice(0, end + 1), s.slice(end + 1).trim()];
    }
    if (s.startsWith('[')) {
      let d = 0;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '[') d++;
        else if (s[i] === ']') {
          d--;
          if (d === 0) return [s.slice(0, i + 1), s.slice(i + 1).trim()];
        }
      }
    }
    const idx = s.search(/\s/);
    if (idx < 0) return [s, ''];
    return [s.slice(0, idx), s.slice(idx + 1).trim()];
  };

  const triples: Triple[] = [];
  const disjointPairs: Array<[string, string]> = [];
  const inversePairs: Array<[string, string]> = [];
  const declaredClasses = new Set<string>();
  const declaredIndividuals = new Set<string>();
  const declaredObjectProperties = new Set<string>();
  const declaredDataProperties = new Set<string>();
  let ontologyUri = baseUri;
  let title = '';
  let comment = '';
  let creator = '';

  for (const stmt of statements) {
    const [subjTok, rest] = readFirstToken(stmt);
    if (!subjTok || !rest || subjTok.startsWith('[')) continue;
    const subj = expandTerm(subjTok).value;
    const predObjGroups = splitTopLevel(rest, ';');
    for (const grp of predObjGroups) {
      const [predTok, objsStr] = readFirstToken(grp);
      if (!predTok || !objsStr) continue;
      const pred = expandTerm(predTok).value;
      const objTokens = splitTopLevel(objsStr, ',');
      for (const oTok of objTokens) {
        if (oTok.startsWith('[') || oTok.startsWith('(')) continue;
        const obj = expandTerm(oTok);
        triples.push({
          subject: subj,
          predicate: pred,
          object: obj.value,
          isLiteral: obj.isLiteral,
          datatype: obj.datatype,
          lang: obj.lang,
          sourceId,
          inferred: false,
        });
        if (pred === `${NS.RDF}type`) {
          if (obj.value === `${NS.OWL}Ontology`) ontologyUri = subj;
          if (obj.value === `${NS.OWL}Class`) declaredClasses.add(subj);
          if (obj.value === `${NS.OWL}NamedIndividual`) declaredIndividuals.add(subj);
          if (obj.value === `${NS.OWL}ObjectProperty`) declaredObjectProperties.add(subj);
          if (obj.value === `${NS.OWL}DatatypeProperty`) declaredDataProperties.add(subj);
        }
        if (pred === `${NS.OWL}disjointWith`) disjointPairs.push([subj, obj.value]);
        if (pred === `${NS.OWL}inverseOf`) inversePairs.push([subj, obj.value]);
        if (subj === ontologyUri) {
          if (pred === `${NS.RDFS}label`) title = obj.value;
          if (pred === `${NS.RDFS}comment`) comment = obj.value;
          if (pred === `${NS.DC}creator`) creator = obj.value;
        }
      }
    }
  }

  return {
    sourceId,
    format: 'turtle',
    ontologyUri,
    title: title || localName(ontologyUri),
    comment,
    creator,
    version: '1.0.0',
    prefixes,
    triples,
    disjointPairs,
    equivalentClasses: [],
    subClassRestrictions: [],
    inversePairs,
    declaredClasses: Array.from(declaredClasses),
    declaredIndividuals: Array.from(declaredIndividuals),
    declaredObjectProperties: Array.from(declaredObjectProperties),
    declaredDataProperties: Array.from(declaredDataProperties),
  };
}
