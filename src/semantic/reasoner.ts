import { getShortName, TripleStore } from './tripleStore';
import { ClassExpr, NS } from './types';

export interface ReasoningSummary {
  totalInferred: number;
  iterations: number;
  byRule: Record<string, number>;
}

interface EvalResult {
  matched: boolean;
  kidReasons: string[];
  techReasons: string[];
}

export function runReasoner(store: TripleStore): ReasoningSummary {
  const byRule: Record<string, number> = {};
  let totalInferred = 0;
  let iterations = 0;

  const recordInferred = (
    subject: string,
    predicate: string,
    object: string,
    rule: string,
    explanationKid: string,
    explanationTech: string,
    sourceId = 'reasoner'
  ): boolean => {
    const added = store.addTriple({
      subject,
      predicate,
      object,
      isLiteral: false,
      sourceId,
      inferred: true,
      rule,
      explanationKid,
      explanationTech,
    });
    if (added) {
      totalInferred++;
      byRule[rule] = (byRule[rule] || 0) + 1;
    }
    return added;
  };

  // Helper: collect all named individuals
  const getIndividuals = (): string[] => {
    const set = new Set<string>();
    for (const t of store.getByPredicate(`${NS.RDF}type`)) {
      if (t.subject.startsWith('_:')) continue;
      if (
        t.object === `${NS.OWL}Class` ||
        t.object === `${NS.OWL}ObjectProperty` ||
        t.object === `${NS.OWL}DatatypeProperty` ||
        t.object === `${NS.OWL}Ontology` ||
        t.object === `${NS.OWL}AllDisjointClasses`
      ) {
        continue;
      }
      set.add(t.subject);
    }
    // Remove subjects that are actually classes/properties
    const meta = new Set<string>();
    for (const t of store.getByPredicate(`${NS.RDF}type`)) {
      if (
        t.object === `${NS.OWL}Class` ||
        t.object === `${NS.OWL}ObjectProperty` ||
        t.object === `${NS.OWL}DatatypeProperty` ||
        t.object === `${NS.OWL}Ontology`
      ) {
        meta.add(t.subject);
      }
    }
    return Array.from(set).filter((u) => !meta.has(u));
  };

  const evaluateClassExpr = (indUri: string, expr: ClassExpr): EvalResult => {
    switch (expr.kind) {
      case 'named': {
        if (expr.uri === `${NS.OWL}Thing`) {
          return { matched: true, kidReasons: [], techReasons: ['owl:Thing'] };
        }
        const hasType = store
          .match(indUri, `${NS.RDF}type`)
          .some((t) => t.object === expr.uri || store.isSubClassOf(t.object, expr.uri));
        if (!hasType) return { matched: false, kidReasons: [], techReasons: [] };
        return {
          matched: true,
          kidReasons: [`es un ${store.getLabel(expr.uri)}`],
          techReasons: [`rdf:type ${getShortName(expr.uri)}`],
        };
      }

      case 'intersection': {
        const kidReasons: string[] = [];
        const techReasons: string[] = [];
        for (const op of expr.operands) {
          const res = evaluateClassExpr(indUri, op);
          if (!res.matched) return { matched: false, kidReasons: [], techReasons: [] };
          kidReasons.push(...res.kidReasons);
          techReasons.push(...res.techReasons);
        }
        return { matched: true, kidReasons, techReasons };
      }

      case 'union': {
        for (const op of expr.operands) {
          const res = evaluateClassExpr(indUri, op);
          if (res.matched) return res;
        }
        return { matched: false, kidReasons: [], techReasons: [] };
      }

      case 'someValuesFrom': {
        const propTriples = store.match(indUri, expr.property);
        if (propTriples.length === 0) return { matched: false, kidReasons: [], techReasons: [] };

        if (expr.filler.kind === 'datatypeRestriction') {
          for (const t of propTriples) {
            if (!t.isLiteral) continue;
            const num = parseFloat(t.object);
            if (Number.isNaN(num)) continue;
            const ok = expr.filler.facets.every((f) => {
              if (f.facet === 'minInclusive') return num >= f.value;
              if (f.facet === 'maxInclusive') return num <= f.value;
              if (f.facet === 'minExclusive') return num > f.value;
              if (f.facet === 'maxExclusive') return num < f.value;
              return false;
            });
            if (ok) {
              const condStr = expr.filler.facets
                .map((f) => {
                  const op =
                    f.facet === 'minInclusive'
                      ? '≥'
                      : f.facet === 'maxInclusive'
                      ? '≤'
                      : f.facet === 'minExclusive'
                      ? '>'
                      : '<';
                  return `${op} ${f.value}`;
                })
                .join(' y ');
              return {
                matched: true,
                kidReasons: [`su ${store.getLabel(expr.property).toLowerCase()} es ${num} (cumple ${condStr})`],
                techReasons: [`${getShortName(expr.property)}(${num}) ⊨ [${condStr}]`],
              };
            }
          }
          return { matched: false, kidReasons: [], techReasons: [] };
        }

        for (const t of propTriples) {
          if (t.isLiteral) continue;
          const res = evaluateClassExpr(t.object, expr.filler);
          if (res.matched) {
            const propLabel = store.getLabel(expr.property);
            const objLabel = store.getLabel(t.object);
            return {
              matched: true,
              kidReasons: [`${propLabel} "${objLabel}"`],
              techReasons: [`∃ ${getShortName(expr.property)}.${getShortName(t.object)} (${res.techReasons.join(', ')})`],
            };
          }
        }
        return { matched: false, kidReasons: [], techReasons: [] };
      }

      case 'allValuesFrom': {
        const propTriples = store.match(indUri, expr.property).filter((t) => !t.isLiteral);
        if (propTriples.length === 0) return { matched: false, kidReasons: [], techReasons: [] };
        const allOk = propTriples.every((t) => evaluateClassExpr(t.object, expr.filler).matched);
        if (!allOk) return { matched: false, kidReasons: [], techReasons: [] };
        return {
          matched: true,
          kidReasons: [`todos sus valores de ${store.getLabel(expr.property)} cumplen la regla`],
          techReasons: [`∀ ${getShortName(expr.property)}`],
        };
      }

      case 'hasValue': {
        const ok = store.match(indUri, expr.property).some((t) => t.object === expr.value);
        if (!ok) return { matched: false, kidReasons: [], techReasons: [] };
        return {
          matched: true,
          kidReasons: [`${store.getLabel(expr.property)} "${expr.isLiteral ? expr.value : store.getLabel(expr.value)}"`],
          techReasons: [`${getShortName(expr.property)} value ${getShortName(expr.value)}`],
        };
      }

      default:
        return { matched: false, kidReasons: [], techReasons: [] };
    }
  };

  // Fixed-point reasoning loop (max 8 iterations to guarantee termination)
  let changed = true;
  while (changed && iterations < 8) {
    changed = false;
    iterations++;

    // 1. RDFS subClassOf transitive inheritance for individuals
    const individuals = getIndividuals();
    for (const ind of individuals) {
      const currentTypes = store.getTypes(ind, true);
      for (const t of currentTypes) {
        const supers = store.getAllSuperClasses(t.object);
        for (const sup of supers) {
          if (sup === `${NS.OWL}Thing`) continue;
          const added = recordInferred(
            ind,
            `${NS.RDF}type`,
            sup,
            'rdfs:subClassOf',
            `Porque todo ${store.getLabel(t.object)} también es ${store.getLabel(sup)}.`,
            `RDFS9: ${getShortName(ind)} rdf:type ${getShortName(t.object)} ∧ ${getShortName(t.object)} rdfs:subClassOf ${getShortName(sup)} ⇒ rdf:type ${getShortName(sup)}`,
            t.sourceId
          );
          if (added) changed = true;
        }
      }
    }

    // 2. OWL inverseOf properties (e.g. esDepredadorDe <-> esPresaDe)
    const invMap = new Map<string, string[]>();
    for (const [p1, p2] of store.inversePairs) {
      if (!invMap.has(p1)) invMap.set(p1, []);
      if (!invMap.has(p2)) invMap.set(p2, []);
      invMap.get(p1)!.push(p2);
      invMap.get(p2)!.push(p1);
    }
    for (const [prop, inverses] of invMap.entries()) {
      const matches = store.getByPredicate(prop, true);
      for (const m of matches) {
        if (m.isLiteral || m.subject.startsWith('_:') || m.object.startsWith('_:')) continue;
        for (const invProp of inverses) {
          const added = recordInferred(
            m.object,
            invProp,
            m.subject,
            'owl:inverseOf',
            `Como ${store.getLabel(m.subject)} ${store.getLabel(prop)} ${store.getLabel(m.object)}, automáticamente ${store.getLabel(m.object)} ${store.getLabel(invProp)} ${store.getLabel(m.subject)}.`,
            `OWL-RL prp-inv: ${getShortName(prop)} owl:inverseOf ${getShortName(invProp)}`,
            m.sourceId
          );
          if (added) changed = true;
        }
      }
    }

    // 3. RDFS domain & range typing
    const domainTriples = store.getByPredicate(`${NS.RDFS}domain`, false);
    for (const dt of domainTriples) {
      if (dt.object.startsWith('_:') || dt.object === `${NS.OWL}Thing`) continue;
      for (const use of store.getByPredicate(dt.subject, true)) {
        if (use.subject.startsWith('_:')) continue;
        const added = recordInferred(
          use.subject,
          `${NS.RDF}type`,
          dt.object,
          'rdfs:domain',
          `Al usar la relación "${store.getLabel(dt.subject)}", sabemos que es un ${store.getLabel(dt.object)}.`,
          `RDFS2: ${getShortName(dt.subject)} rdfs:domain ${getShortName(dt.object)}`,
          use.sourceId
        );
        if (added) changed = true;
      }
    }

    const rangeTriples = store.getByPredicate(`${NS.RDFS}range`, false);
    for (const rt of rangeTriples) {
      if (rt.object.startsWith('_:') || rt.object.startsWith(NS.XSD) || rt.object === `${NS.OWL}Thing`) continue;
      for (const use of store.getByPredicate(rt.subject, true)) {
        if (use.isLiteral || use.object.startsWith('_:')) continue;
        const added = recordInferred(
          use.object,
          `${NS.RDF}type`,
          rt.object,
          'rdfs:range',
          `Al aparecer en "${store.getLabel(rt.subject)}", pertenece a ${store.getLabel(rt.object)}.`,
          `RDFS3: ${getShortName(rt.subject)} rdfs:range ${getShortName(rt.object)}`,
          use.sourceId
        );
        if (added) changed = true;
      }
    }

    // 4. OWL equivalentClass defined classes (the star of automatic classification!)
    for (const eq of store.equivalentClasses) {
      for (const ind of individuals) {
        const res = evaluateClassExpr(ind, eq.expression);
        if (res.matched) {
          const uniqueKid = Array.from(new Set(res.kidReasons));
          const kidExplanation =
            uniqueKid.length > 0
              ? `Porque ${uniqueKid.join(' y ')}, el cerebro lógico dedujo que es "${store.getLabel(eq.classUri)}".`
              : `Cumple todas las reglas lógicas de "${store.getLabel(eq.classUri)}".`;
          const techExplanation = `owl:equivalentClass(${getShortName(eq.classUri)}) ⇐ ${res.techReasons.join(' ∧ ')}`;
          const added = recordInferred(
            ind,
            `${NS.RDF}type`,
            eq.classUri,
            'owl:equivalentClass',
            kidExplanation,
            techExplanation,
            eq.sourceId
          );
          if (added) changed = true;
        }
      }
    }
  }

  return { totalInferred, iterations, byRule };
}
