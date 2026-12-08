export const NS = {
  RDF: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  RDFS: 'http://www.w3.org/2000/01/rdf-schema#',
  OWL: 'http://www.w3.org/2002/07/owl#',
  XSD: 'http://www.w3.org/2001/XMLSchema#',
  DC: 'http://purl.org/dc/elements/1.1/',
  CORE: 'http://bioontoapp.edu/ontologies/core#',
} as const;

export const REQUIRED_SUPERCLASSES = [
  'Animal',
  'Habitat',
  'Alimentacion',
  'Taxonomia',
  'EstadoConservacion',
  'CaracteristicaFisica',
] as const;

export const STANDARD_OBJECT_PROPERTIES = [
  'tieneHabitat',
  'seAlimentaDe',
  'perteneceAClase',
  'esDepredadorDe',
  'tieneEstadoConservacion',
  'poseeCaracteristica',
  'tieneTipoReproduccion',
] as const;

export const STANDARD_DATA_PROPERTIES = [
  'nombreCientifico',
  'pesoPromedioKg',
  'alturaPromedioCm',
  'esperanzaVidaAnios',
  'sexo',
  'criasPorCamada',
] as const;

export interface Triple {
  subject: string;
  predicate: string;
  object: string;
  isLiteral: boolean;
  datatype?: string;
  lang?: string;
  sourceId: string;
  inferred?: boolean;
  rule?: string;
  explanationKid?: string;
  explanationTech?: string;
}

export type ClassExpr =
  | { kind: 'named'; uri: string }
  | { kind: 'intersection'; operands: ClassExpr[] }
  | { kind: 'union'; operands: ClassExpr[] }
  | { kind: 'someValuesFrom'; property: string; filler: ClassExpr }
  | { kind: 'allValuesFrom'; property: string; filler: ClassExpr }
  | { kind: 'hasValue'; property: string; value: string; isLiteral?: boolean }
  | {
      kind: 'datatypeRestriction';
      datatype: string;
      facets: Array<{
        facet: 'minInclusive' | 'maxInclusive' | 'minExclusive' | 'maxExclusive';
        value: number;
      }>;
    };

export interface EquivalentClassAxiom {
  classUri: string;
  expression: ClassExpr;
  sourceId: string;
}

export interface SubClassRestrictionAxiom {
  classUri: string;
  restriction: ClassExpr;
  sourceId: string;
}

export interface ParsedOntology {
  sourceId: string;
  format: 'rdfxml' | 'turtle';
  ontologyUri: string;
  title: string;
  comment: string;
  creator: string;
  version: string;
  prefixes: Record<string, string>;
  triples: Triple[];
  disjointPairs: Array<[string, string]>;
  equivalentClasses: EquivalentClassAxiom[];
  subClassRestrictions: SubClassRestrictionAxiom[];
  inversePairs: Array<[string, string]>;
  declaredClasses: string[];
  declaredIndividuals: string[];
  declaredObjectProperties: string[];
  declaredDataProperties: string[];
}

export interface ValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  severity: 'error' | 'warning' | 'info';
  detail: string;
}

export interface ValidationReport {
  status: 'consistent' | 'warnings' | 'inconsistent';
  score: number;
  checks: ValidationCheck[];
  contradictions: string[];
}

export interface LoadedOntologyMeta {
  id: string;
  fileName: string;
  title: string;
  comment: string;
  animalName: string;
  author: string;
  role: string;
  accentColor: string;
  imageUrl?: string;
  individualImages?: Record<string, string>;
  emoji: string;
  isCore: boolean;
  isUserImported: boolean;
  format: 'rdfxml' | 'turtle';
  rawText: string;
  classCount: number;
  individualCount: number;
  objectPropCount: number;
  dataPropCount: number;
  axiomCount: number;
  inferredCount: number;
  validation: ValidationReport;
}

export interface InferredFact {
  classUri: string;
  classLabel: string;
  classComment: string;
  rule: string;
  explanationKid: string;
  explanationTech: string;
}

export interface RelationItem {
  predicateUri: string;
  predicateLabel: string;
  objectUri: string;
  objectLabel: string;
  objectComment: string;
  objectTypes: string[];
  inferred: boolean;
  explanationKid?: string;
}

export interface DataPropItem {
  predicateUri: string;
  predicateLabel: string;
  value: string;
  datatype?: string;
}

export interface AnimalProfile {
  uri: string;
  shortName: string;
  label: string;
  comment: string;
  sourceId: string;
  author: string;
  imageUrl?: string;
  emoji: string;
  scientificName: string;
  weightKg?: number;
  heightCm?: number;
  lifespanYears?: number;
  lengthCm?: number;
  sex?: string;
  gestationDays?: number;
  offspringCount?: number;
  offspringCare?: string;
  organismGroup: string;
  organismPath: string[];
  region?: string;
  funFact?: string;
  explicitClasses: Array<{ uri: string; label: string }>;
  allClasses: Array<{ uri: string; label: string; inferred: boolean }>;
  inferredClasses: InferredFact[];
  relations: RelationItem[];
  dataProperties: DataPropItem[];
  habitats: Array<{ uri: string; label: string; classUris: string[] }>;
  foods: Array<{ uri: string; label: string; classUris: string[] }>;
  conservation?: { uri: string; label: string; classUris: string[]; level: 'critical' | 'endangered' | 'vulnerable' | 'least' | 'other' };
  reproduction?: { uri: string; label: string; comment: string; classUris: string[] };
  features: Array<{ uri: string; label: string; comment: string; classUris: string[] }>;
  dietClasses: string[];
}

export interface TriviaQuestion {
  id: string;
  category: 'habitat' | 'dieta' | 'disjuncion' | 'inferencia' | 'caracteristica' | 'numerico';
  badge: string;
  question: string;
  options: string[];
  correctIndex: number;
  kidExplanation: string;
  techExplanation: string;
  animalUri?: string;
}

export interface SparqlResult {
  variables: string[];
  rows: Array<Record<string, { raw: string; label: string; isLiteral: boolean; inferred: boolean }>>;
  executionMs: number;
  triplesScanned: number;
  inferredMatches: number;
  error?: string;
}
