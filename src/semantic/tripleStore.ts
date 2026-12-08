import {
  AnimalProfile,
  DataPropItem,
  EquivalentClassAxiom,
  InferredFact,
  NS,
  ParsedOntology,
  RelationItem,
  SubClassRestrictionAxiom,
  Triple,
} from './types';

export function getShortName(uri: string): string {
  if (!uri) return '';
  if (uri.startsWith('_:')) return uri;
  const hash = uri.lastIndexOf('#');
  if (hash >= 0) return uri.slice(hash + 1);
  const slash = uri.lastIndexOf('/');
  if (slash >= 0) return uri.slice(slash + 1);
  return uri;
}

export function humanizeCamelCase(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();
}

export class TripleStore {
  private triples: Triple[] = [];
  private bySubject = new Map<string, Triple[]>();
  private byPredicate = new Map<string, Triple[]>();
  private byObject = new Map<string, Triple[]>();
  private dedupKeys = new Set<string>();

  public prefixes: Record<string, string> = {
    rdf: NS.RDF,
    rdfs: NS.RDFS,
    owl: NS.OWL,
    xsd: NS.XSD,
    dc: NS.DC,
    core: NS.CORE,
  };

  public disjointPairs: Array<[string, string]> = [];
  public equivalentClasses: EquivalentClassAxiom[] = [];
  public subClassRestrictions: SubClassRestrictionAxiom[] = [];
  public inversePairs: Array<[string, string]> = [];
  public sourceAuthors = new Map<string, string>();
  public sourceEmojis = new Map<string, string>();
  public sourceImages = new Map<string, string>();
  public individualImages = new Map<string, string>();

  addParsedOntology(
    parsed: ParsedOntology,
    author?: string,
    emoji?: string,
    imageUrl?: string,
    indImages?: Record<string, string>
  ) {
    Object.assign(this.prefixes, parsed.prefixes);
    if (author) this.sourceAuthors.set(parsed.sourceId, author);
    if (emoji) this.sourceEmojis.set(parsed.sourceId, emoji);
    if (imageUrl) this.sourceImages.set(parsed.sourceId, imageUrl);
    if (indImages) {
      for (const [k, v] of Object.entries(indImages)) {
        if (v) this.individualImages.set(k, v);
      }
    }

    for (const t of parsed.triples) {
      this.addTriple(t);
    }
    this.disjointPairs.push(...parsed.disjointPairs);
    this.equivalentClasses.push(...parsed.equivalentClasses);
    this.subClassRestrictions.push(...parsed.subClassRestrictions);
    this.inversePairs.push(...parsed.inversePairs);
  }

  addTriple(t: Triple): boolean {
    const key = `${t.subject}|${t.predicate}|${t.object}|${t.isLiteral ? 'L' : 'R'}`;
    if (this.dedupKeys.has(key)) return false;
    this.dedupKeys.add(key);
    this.triples.push(t);

    if (!this.bySubject.has(t.subject)) this.bySubject.set(t.subject, []);
    this.bySubject.get(t.subject)!.push(t);

    if (!this.byPredicate.has(t.predicate)) this.byPredicate.set(t.predicate, []);
    this.byPredicate.get(t.predicate)!.push(t);

    if (!this.byObject.has(t.object)) this.byObject.set(t.object, []);
    this.byObject.get(t.object)!.push(t);

    return true;
  }

  getAllTriples(includeInferred = true): Triple[] {
    return includeInferred ? this.triples : this.triples.filter((t) => !t.inferred);
  }

  getBySubject(subject: string, includeInferred = true): Triple[] {
    const list = this.bySubject.get(subject) ?? [];
    return includeInferred ? list : list.filter((t) => !t.inferred);
  }

  getByPredicate(predicate: string, includeInferred = true): Triple[] {
    const list = this.byPredicate.get(predicate) ?? [];
    return includeInferred ? list : list.filter((t) => !t.inferred);
  }

  getByObject(object: string, includeInferred = true): Triple[] {
    const list = this.byObject.get(object) ?? [];
    return includeInferred ? list : list.filter((t) => !t.inferred);
  }

  match(
    subject?: string,
    predicate?: string,
    object?: string,
    includeInferred = true
  ): Triple[] {
    let base: Triple[];
    if (subject) base = this.getBySubject(subject, includeInferred);
    else if (predicate) base = this.getByPredicate(predicate, includeInferred);
    else if (object) base = this.getByObject(object, includeInferred);
    else base = this.getAllTriples(includeInferred);

    return base.filter(
      (t) =>
        (!subject || t.subject === subject) &&
        (!predicate || t.predicate === predicate) &&
        (!object || t.object === object)
    );
  }

  getLabel(uri: string): string {
    if (!uri) return '';
    const labels = this.match(uri, `${NS.RDFS}label`);
    const es = labels.find((l) => l.lang === 'es');
    if (es) return es.object;
    if (labels.length > 0) return labels[0].object;
    return humanizeCamelCase(getShortName(uri));
  }

  getComment(uri: string): string {
    const comments = this.match(uri, `${NS.RDFS}comment`);
    const es = comments.find((c) => c.lang === 'es');
    if (es) return es.object;
    return comments[0]?.object ?? '';
  }

  getAllClasses(): string[] {
    const classes = new Set<string>();
    for (const t of this.getByPredicate(`${NS.RDF}type`)) {
      if (t.object === `${NS.OWL}Class` && !t.subject.startsWith('_:')) {
        classes.add(t.subject);
      }
    }
    for (const t of this.getByPredicate(`${NS.RDFS}subClassOf`)) {
      if (!t.subject.startsWith('_:')) classes.add(t.subject);
      if (!t.object.startsWith('_:')) classes.add(t.object);
    }
    return Array.from(classes);
  }

  getDirectSuperClasses(classUri: string): string[] {
    return this.match(classUri, `${NS.RDFS}subClassOf`, undefined, false)
      .filter((t) => !t.object.startsWith('_:') && t.object !== `${NS.OWL}Thing` && t.object !== classUri)
      .map((t) => t.object);
  }

  getAllSuperClasses(classUri: string): Set<string> {
    const visited = new Set<string>();
    const queue = [classUri];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const t of this.match(curr, `${NS.RDFS}subClassOf`)) {
        if (!t.object.startsWith('_:') && !visited.has(t.object) && t.object !== classUri) {
          visited.add(t.object);
          queue.push(t.object);
        }
      }
    }
    return visited;
  }

  getDirectSubClasses(classUri: string): string[] {
    const subs = new Set<string>();
    for (const t of this.match(undefined, `${NS.RDFS}subClassOf`, classUri, false)) {
      if (!t.subject.startsWith('_:') && t.subject !== classUri) {
        subs.add(t.subject);
      }
    }
    return Array.from(subs);
  }

  isSubClassOf(child: string, ancestor: string): boolean {
    if (child === ancestor) return true;
    return this.getAllSuperClasses(child).has(ancestor);
  }

  getTypes(individualUri: string, includeInferred = true): Triple[] {
    return this.match(individualUri, `${NS.RDF}type`, undefined, includeInferred).filter(
      (t) =>
        !t.object.startsWith('_:') &&
        t.object !== `${NS.OWL}NamedIndividual` &&
        t.object !== `${NS.OWL}Thing`
    );
  }

  getIndividualsOf(classUri: string, includeInferred = true): string[] {
    const result = new Set<string>();
    for (const t of this.getByPredicate(`${NS.RDF}type`, includeInferred)) {
      if (t.subject.startsWith('_:')) continue;
      if (t.object === classUri || (includeInferred && this.isSubClassOf(t.object, classUri))) {
        // Ensure it's not a class/property itself
        const isMeta = this.match(t.subject, `${NS.RDF}type`).some(
          (mt) =>
            mt.object === `${NS.OWL}Class` ||
            mt.object === `${NS.OWL}ObjectProperty` ||
            mt.object === `${NS.OWL}DatatypeProperty` ||
            mt.object === `${NS.OWL}Ontology`
        );
        if (!isMeta) result.add(t.subject);
      }
    }
    return Array.from(result);
  }

  getAllAnimalProfiles(sourceFilter?: string): AnimalProfile[] {
    const animalUris = this.getIndividualsOf(`${NS.CORE}Animal`, true);
    const profiles: AnimalProfile[] = [];

    for (const uri of animalUris) {
      const subjTriples = this.getBySubject(uri, true);
      const explicitTypeTriples = this.getTypes(uri, false);
      const primarySource = explicitTypeTriples[0]?.sourceId || subjTriples[0]?.sourceId || 'core';
      if (sourceFilter && primarySource !== sourceFilter) continue;

      const allTypeTriples = this.getTypes(uri, true);
      const explicitSet = new Set(explicitTypeTriples.map((t) => t.object));

      const explicitClasses = explicitTypeTriples.map((t) => ({
        uri: t.object,
        label: this.getLabel(t.object),
      }));

      const allClassesMap = new Map<string, { uri: string; label: string; inferred: boolean }>();
      for (const t of allTypeTriples) {
        if (!allClassesMap.has(t.object) || !t.inferred) {
          allClassesMap.set(t.object, {
            uri: t.object,
            label: this.getLabel(t.object),
            inferred: !explicitSet.has(t.object),
          });
        }
      }

      const inferredClasses: InferredFact[] = [];
      const seenInferred = new Set<string>();
      for (const t of allTypeTriples) {
        if (t.inferred && !explicitSet.has(t.object) && !seenInferred.has(t.object)) {
          // Highlight OWL defined-class inferences prominently (not just generic owl:Thing / core:Animal)
          if (t.rule && t.rule !== 'rdfs:subClassOf') {
            seenInferred.add(t.object);
            inferredClasses.push({
              classUri: t.object,
              classLabel: this.getLabel(t.object),
              classComment: this.getComment(t.object),
              rule: t.rule,
              explanationKid: t.explanationKid || `La app dedujo que pertenece a ${this.getLabel(t.object)}.`,
              explanationTech: t.explanationTech || `${getShortName(uri)} rdf:type ${getShortName(t.object)}`,
            });
          }
        }
      }

      const relations: RelationItem[] = [];
      const dataProperties: DataPropItem[] = [];
      const habitats: AnimalProfile['habitats'] = [];
      const foods: AnimalProfile['foods'] = [];
      const features: AnimalProfile['features'] = [];
      let conservation: AnimalProfile['conservation'];
      let reproduction: AnimalProfile['reproduction'];

      let scientificName = '';
      let weightKg: number | undefined;
      let heightCm: number | undefined;
      let lifespanYears: number | undefined;
      let lengthCm: number | undefined;
      let sex: string | undefined;
      let gestationDays: number | undefined;
      let offspringCount: number | undefined;
      let offspringCare: string | undefined;
      let region: string | undefined;
      let funFact: string | undefined;
      const shortName = getShortName(uri);
      const uploadedIndImg = this.individualImages.get(uri) || this.individualImages.get(shortName);
      let owlImageUrl: string | undefined;
      const fallbackSourceImg = this.sourceImages.get(primarySource);
      let emoji = this.sourceEmojis.get(primarySource) || '🐾';

      for (const t of subjTriples) {
        if (t.predicate === `${NS.RDF}type` || t.predicate === `${NS.RDFS}label` || t.predicate === `${NS.RDFS}comment`) {
          continue;
        }
        if (t.isLiteral) {
          dataProperties.push({
            predicateUri: t.predicate,
            predicateLabel: this.getLabel(t.predicate),
            value: t.object,
            datatype: t.datatype,
          });
          const pName = getShortName(t.predicate);
          if (pName === 'nombreCientifico') scientificName = t.object;
          else if (pName === 'pesoPromedioKg') {
            const n = parseFloat(t.object);
            if (!Number.isNaN(n)) weightKg = n;
          } else if (pName === 'alturaPromedioCm') {
            const n = parseFloat(t.object);
            if (!Number.isNaN(n)) heightCm = n;
          } else if (pName === 'esperanzaVidaAnios') {
            const n = parseInt(t.object, 10);
            if (!Number.isNaN(n)) lifespanYears = n;
          } else if (pName === 'longitudCm') {
            const n = parseFloat(t.object);
            if (!Number.isNaN(n)) lengthCm = n;
          } else if (pName === 'sexo') {
            sex = t.object;
          } else if (pName === 'periodoGestacionDias') {
            const n = parseInt(t.object, 10);
            if (!Number.isNaN(n)) gestationDays = n;
          } else if (pName === 'criasPorCamada') {
            const n = parseInt(t.object, 10);
            if (!Number.isNaN(n)) offspringCount = n;
          } else if (pName === 'cuidadosCrias') {
            offspringCare = t.object;
          } else if (pName === 'regionGeografica') region = t.object;
          else if (pName === 'datoCurioso') funFact = t.object;
          else if (pName === 'imagenUrl') owlImageUrl = t.object;
          else if (pName === 'emojiIcono') emoji = t.object;
        } else if (!t.object.startsWith('_:')) {
          const objTypes = this.getTypes(t.object, true).map((ot) => ot.object);
          relations.push({
            predicateUri: t.predicate,
            predicateLabel: this.getLabel(t.predicate),
            objectUri: t.object,
            objectLabel: this.getLabel(t.object),
            objectComment: this.getComment(t.object),
            objectTypes: objTypes,
            inferred: Boolean(t.inferred),
            explanationKid: t.explanationKid,
          });

          const pName = getShortName(t.predicate);
          if (pName === 'tieneHabitat') {
            habitats.push({ uri: t.object, label: this.getLabel(t.object), classUris: objTypes });
          } else if (pName === 'seAlimentaDe') {
            foods.push({ uri: t.object, label: this.getLabel(t.object), classUris: objTypes });
          } else if (pName === 'poseeCaracteristica') {
            features.push({
              uri: t.object,
              label: this.getLabel(t.object),
              comment: this.getComment(t.object),
              classUris: objTypes,
            });
          } else if (pName === 'tieneTipoReproduccion') {
            reproduction = {
              uri: t.object,
              label: this.getLabel(t.object),
              comment: this.getComment(t.object),
              classUris: objTypes,
            };
          } else if (pName === 'tieneEstadoConservacion') {
            const level = objTypes.some((c) => getShortName(c) === 'EnPeligroCritico')
              ? 'critical'
              : objTypes.some((c) => getShortName(c) === 'EnPeligro')
              ? 'endangered'
              : objTypes.some((c) => getShortName(c) === 'Vulnerable')
              ? 'vulnerable'
              : objTypes.some((c) => getShortName(c) === 'PreocupacionMenor')
              ? 'least'
              : 'other';
            conservation = {
              uri: t.object,
              label: this.getLabel(t.object),
              classUris: objTypes,
              level,
            };
          }
        }
      }

      const dietCandidates = ['Herbivoro', 'Carnivoro', 'Omnivoro', 'Insectivoro', 'Mirmecofago'];
      const allClassShortSet = new Set(Array.from(allClassesMap.keys()).map((u) => getShortName(u)));
      const dietClasses = Array.from(allClassShortSet).filter((n) => dietCandidates.includes(n));

      // Main organism classification group
      const organismGroup = allClassShortSet.has('Mamifero')
        ? 'Mamífero'
        : allClassShortSet.has('Ave')
        ? 'Ave'
        : allClassShortSet.has('Anfibio')
        ? 'Anfibio'
        : allClassShortSet.has('Reptil')
        ? 'Reptil'
        : allClassShortSet.has('Pez')
        ? 'Pez'
        : allClassShortSet.has('Invertebrado')
        ? 'Invertebrado'
        : allClassShortSet.has('Vertebrado')
        ? 'Vertebrado'
        : 'Animal';

      // Build clean hierarchical organism path (Organismo -> Animal -> Vertebrado -> Grupo -> Especie)
      const organismPath: string[] = ['Organismo', 'Animal'];
      if (allClassShortSet.has('Vertebrado')) organismPath.push('Vertebrado');
      else if (allClassShortSet.has('Invertebrado')) organismPath.push('Invertebrado');
      if (
        organismGroup !== 'Animal' &&
        organismGroup !== 'Vertebrado' &&
        organismGroup !== 'Invertebrado'
      ) {
        organismPath.push(organismGroup);
      }
      if (explicitClasses[0] && !organismPath.includes(explicitClasses[0].label)) {
        organismPath.push(explicitClasses[0].label);
      }

      const finalImageUrl = uploadedIndImg || owlImageUrl || fallbackSourceImg;

      profiles.push({
        uri,
        shortName,
        label: this.getLabel(uri),
        comment: this.getComment(uri),
        sourceId: primarySource,
        author: this.sourceAuthors.get(primarySource) || 'Integrante',
        imageUrl: finalImageUrl,
        emoji,
        scientificName,
        weightKg,
        heightCm,
        lifespanYears,
        lengthCm,
        sex,
        gestationDays,
        offspringCount,
        offspringCare,
        organismGroup,
        organismPath,
        region,
        funFact,
        explicitClasses,
        allClasses: Array.from(allClassesMap.values()),
        inferredClasses,
        relations,
        dataProperties,
        habitats,
        foods,
        conservation,
        reproduction,
        features,
        dietClasses,
      });
    }

    return profiles;
  }

  expandQName(qname: string): string {
    const trimmed = qname.trim();
    if (trimmed.startsWith('<') && trimmed.endsWith('>')) return trimmed.slice(1, -1);
    if (trimmed === 'a') return `${NS.RDF}type`;
    const idx = trimmed.indexOf(':');
    if (idx >= 0) {
      const pref = trimmed.slice(0, idx);
      const loc = trimmed.slice(idx + 1);
      if (this.prefixes[pref]) return `${this.prefixes[pref]}${loc}`;
    }
    return trimmed;
  }
}
