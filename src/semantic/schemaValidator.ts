import { getShortName, TripleStore } from './tripleStore';
import {
  NS,
  ParsedOntology,
  REQUIRED_SUPERCLASSES,
  STANDARD_DATA_PROPERTIES,
  STANDARD_OBJECT_PROPERTIES,
  ValidationCheck,
  ValidationReport,
} from './types';

const UPPER_CAMEL = /^[A-Z][A-Za-z0-9]*$/;
const LOWER_CAMEL = /^[a-z][A-Za-z0-9]*$/;
const NO_ACCENTS = /^[A-Za-z0-9_#-]+$/;

export function validateOntology(
  parsed: ParsedOntology,
  store: TripleStore,
  isCore: boolean
): ValidationReport {
  const checks: ValidationCheck[] = [];
  const contradictions: string[] = [];

  // 1. Superclass alignment check
  if (isCore) {
    const missing = REQUIRED_SUPERCLASSES.filter(
      (sc) => !parsed.declaredClasses.some((c) => getShortName(c) === sc)
    );
    checks.push({
      id: 'superclasses',
      label: 'Superclases base estandarizadas',
      passed: missing.length === 0,
      severity: 'error',
      detail:
        missing.length === 0
          ? `Contiene las 6 superclases obligatorias (${REQUIRED_SUPERCLASSES.join(', ')}).`
          : `Faltan superclases en core: ${missing.join(', ')}.`,
    });
  } else {
    const referencesCore = parsed.triples.some(
      (t) =>
        t.object.startsWith(NS.CORE) ||
        t.predicate.startsWith(NS.CORE) ||
        REQUIRED_SUPERCLASSES.some((sc) => getShortName(t.object) === sc || getShortName(t.subject) === sc)
    );
    const hasAnimalSubClass = parsed.declaredClasses.some((c) =>
      store.isSubClassOf(c, `${NS.CORE}Animal`)
    );
    checks.push({
      id: 'core-alignment',
      label: 'Alineación con core_base.owl',
      passed: referencesCore && hasAnimalSubClass,
      severity: 'error',
      detail:
        referencesCore && hasAnimalSubClass
          ? 'Las clases y propiedades se conectan correctamente con el esquema base (core:Animal).'
          : 'No se detectaron subclases conectadas a core:Animal. Verifica el namespace core#.',
    });
  }

  // 2. Shared properties usage check
  const usedPredicates = new Set(parsed.triples.map((t) => getShortName(t.predicate)));
  const matchedObjProps = STANDARD_OBJECT_PROPERTIES.filter(
    (p) => usedPredicates.has(p) || parsed.declaredObjectProperties.some((d) => getShortName(d) === p)
  );
  const matchedDataProps = STANDARD_DATA_PROPERTIES.filter(
    (p) => usedPredicates.has(p) || parsed.declaredDataProperties.some((d) => getShortName(d) === p)
  );
  checks.push({
    id: 'shared-props',
    label: 'Uso de propiedades estandarizadas',
    passed: matchedObjProps.length >= 3 && matchedDataProps.length >= 2,
    severity: 'warning',
    detail: `Object Properties detectadas: ${matchedObjProps.length}/${STANDARD_OBJECT_PROPERTIES.length} · Data Properties XSD: ${matchedDataProps.length}/${STANDARD_DATA_PROPERTIES.length}.`,
  });

  // 3. CamelCase & URI hygiene (no accents/spaces)
  const badClassNames = parsed.declaredClasses
    .map(getShortName)
    .filter((n) => !UPPER_CAMEL.test(n) || !NO_ACCENTS.test(n));
  const badPropNames = [...parsed.declaredObjectProperties, ...parsed.declaredDataProperties]
    .map(getShortName)
    .filter((n) => !LOWER_CAMEL.test(n) || !NO_ACCENTS.test(n));

  checks.push({
    id: 'naming',
    label: 'Convención CamelCase sin tildes en URIs',
    passed: badClassNames.length === 0 && badPropNames.length === 0,
    severity: 'warning',
    detail:
      badClassNames.length === 0 && badPropNames.length === 0
        ? 'Todas las clases (UpperCamelCase) y propiedades (lowerCamelCase) cumplen el estándar.'
        : `Revisar nombres: ${[...badClassNames, ...badPropNames].slice(0, 5).join(', ')}.`,
  });

  // 4. Documentation annotations (rdfs:label & rdfs:comment)
  const entities = [
    ...parsed.declaredClasses,
    ...parsed.declaredIndividuals,
    ...parsed.declaredObjectProperties,
    ...parsed.declaredDataProperties,
  ];
  const labeledCount = entities.filter((u) => store.match(u, `${NS.RDFS}label`).length > 0).length;
  const commentedCount = entities.filter((u) => store.match(u, `${NS.RDFS}comment`).length > 0).length;
  const coverage = entities.length > 0 ? Math.round((labeledCount / entities.length) * 100) : 100;

  checks.push({
    id: 'annotations',
    label: 'Documentación interna (rdfs:label y rdfs:comment)',
    passed: coverage >= 85 && commentedCount >= Math.floor(entities.length * 0.7),
    severity: 'warning',
    detail: `${labeledCount}/${entities.length} entidades con rdfs:label (${coverage}%) y ${commentedCount}/${entities.length} con rdfs:comment en español.`,
  });

  // 5. OWL Axioms check (disjointWith, restrictions, equivalentClass)
  const hasDisjoint = parsed.disjointPairs.length > 0;
  const hasEquiv = parsed.equivalentClasses.length > 0;
  const hasRestr = parsed.subClassRestrictions.length > 0 || parsed.equivalentClasses.length > 0;

  checks.push({
    id: 'axioms',
    label: 'Axiomas OWL (disjuntas, restricciones y equivalencia)',
    passed: hasDisjoint && hasEquiv && hasRestr,
    severity: 'warning',
    detail: `Pares disjuntos: ${parsed.disjointPairs.length} · Restricciones: ${parsed.subClassRestrictions.length} · Clases equivalentes: ${parsed.equivalentClasses.length}.`,
  });

  // 6. Concrete individuals (ABox)
  if (!isCore) {
    const animalInds = store
      .getAllAnimalProfiles(parsed.sourceId)
      .filter((a) => a.sourceId === parsed.sourceId);
    checks.push({
      id: 'individuals',
      label: 'Individuos concretos (ABox)',
      passed: animalInds.length >= 2,
      severity: 'error',
      detail:
        animalInds.length > 0
          ? `Se cargaron ${animalInds.length} ejemplares de animales y ${parsed.declaredIndividuals.length} individuos totales.`
          : 'No se encontraron individuos de core:Animal en este archivo.',
    });
  }

  // 7. Disjointness consistency check (simulates HermiT/Pellet unsatisfiability check on ABox)
  const checkedPairs = new Set<string>();
  const targetInds = isCore ? [] : parsed.declaredIndividuals;
  for (const ind of targetInds) {
    const types = new Set(store.getTypes(ind, true).map((t) => t.object));
    for (const [c1, c2] of store.disjointPairs) {
      const pairKey = `${ind}|${[c1, c2].sort().join('|')}`;
      if (checkedPairs.has(pairKey)) continue;
      if (types.has(c1) && types.has(c2)) {
        checkedPairs.add(pairKey);
        contradictions.push(
          `Inconsistencia: "${store.getLabel(ind)}" pertenece simultáneamente a las clases disjuntas "${store.getLabel(c1)}" y "${store.getLabel(c2)}".`
        );
      }
    }
  }

  checks.push({
    id: 'consistency',
    label: 'Consistencia lógica (sin contradicciones owl:disjointWith)',
    passed: contradictions.length === 0,
    severity: 'error',
    detail:
      contradictions.length === 0
        ? 'Verificación satisfactoria: ningún individuo viola axiomas de disjunción.'
        : contradictions[0],
  });

  const hasErrors = checks.some((c) => !c.passed && c.severity === 'error');
  const hasWarnings = checks.some((c) => !c.passed && c.severity === 'warning');
  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    status: hasErrors || contradictions.length > 0 ? 'inconsistent' : hasWarnings ? 'warnings' : 'consistent',
    score,
    checks,
    contradictions,
  };
}
