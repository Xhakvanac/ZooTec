import { getShortName, TripleStore } from './tripleStore';
import { AnimalProfile, TriviaQuestion } from './types';

function pickDistractors(correct: string, pool: string[], count = 3): string[] {
  const unique = Array.from(new Set(pool.filter((p) => p && p !== correct)));
  // Deterministic-ish shuffle
  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [unique[i], unique[j]] = [unique[j], unique[i]];
  }
  return unique.slice(0, count);
}

function buildShuffledOptions(correct: string, distractors: string[]): { options: string[]; correctIndex: number } {
  const all = [correct, ...distractors];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return { options: all, correctIndex: all.indexOf(correct) };
}

export function generateTriviaQuestions(
  profiles: AnimalProfile[],
  store: TripleStore
): TriviaQuestion[] {
  const questions: TriviaQuestion[] = [];
  if (profiles.length === 0) return questions;

  const allHabitats = [
    ...profiles.flatMap((p) => p.habitats.map((h) => h.label)),
    'Desierto del Sahara',
    'Arrecife de Coral',
    'Tundra Polar',
    'Alta Montaña Nevada',
  ];
  const allFoods = [
    ...profiles.flatMap((p) => p.foods.map((f) => f.label)),
    'Hojas de Bambú',
    'Peces de Mar Profundo',
    'Semillas de Girasol',
    'Manzanas y Peras',
  ];
  const allFeatures = [
    ...profiles.flatMap((p) => p.features.map((f) => f.label)),
    'Alas con plumas impermeables',
    'Caparazón metálico brillante',
    'Branquias para respirar bajo el mar',
  ];

  // 1. Habitat questions (from core:tieneHabitat)
  for (const p of profiles.slice(0, 3)) {
    if (p.habitats.length > 0) {
      const h = p.habitats[0];
      const dist = pickDistractors(h.label, allHabitats, 3);
      const { options, correctIndex } = buildShuffledOptions(h.label, dist);
      questions.push({
        id: `hab_${p.shortName}`,
        category: 'habitat',
        badge: '🌍 Hábitat',
        question: `¿En cuál de estos hogares naturales vive el ${p.label}?`,
        options,
        correctIndex,
        kidExplanation: `¡Exacto! El ${p.label} vive en ${h.label}. ${store.getComment(h.uri)}`,
        techExplanation: `Tripleta explícita: :${p.shortName} core:tieneHabitat :${getShortName(h.uri)}`,
        animalUri: p.uri,
      });
    }
  }

  // 2. Diet questions (from core:seAlimentaDe)
  for (const p of profiles.slice(0, 2)) {
    if (p.foods.length > 0) {
      const food = p.foods[0];
      const dist = pickDistractors(food.label, allFoods, 3);
      const { options, correctIndex } = buildShuffledOptions(food.label, dist);
      questions.push({
        id: `food_${p.shortName}`,
        category: 'dieta',
        badge: '🍽️ Alimentación',
        question: `¿Cuál es uno de los alimentos favoritos del ${p.label}?`,
        options,
        correctIndex,
        kidExplanation: `¡Muy bien! El ${p.label} come ${food.label}. ${store.getComment(food.uri)}`,
        techExplanation: `Tripleta explícita: :${p.shortName} core:seAlimentaDe :${getShortName(food.uri)}`,
        animalUri: p.uri,
      });
    }
  }

  // 3. Disjointness question (owl:disjointWith — pure Knowledge Engineering!)
  const carnivoreOrInsectivore = profiles.find(
    (p) => p.dietClasses.includes('Carnivoro') || p.dietClasses.includes('Insectivoro')
  );
  if (carnivoreOrInsectivore) {
    const { options, correctIndex } = buildShuffledOptions(
      'No, porque en la ontología Carnívoro y Herbívoro son clases disjuntas (opuestas)',
      [
        'Sí, cualquier carnívoro es automáticamente herbívoro',
        'Solo los lunes cuando llueve en la selva',
        'Sí, porque las plantas son insectos sociales',
      ]
    );
    questions.push({
      id: `disjoint_${carnivoreOrInsectivore.shortName}`,
      category: 'disjuncion',
      badge: '🚫 Regla Lógica (Disjunción)',
      question: `Sabemos que el ${carnivoreOrInsectivore.label} es un insectívoro/carnívoro. Según las reglas lógicas de la ontología, ¿puede clasificarse al mismo tiempo como Herbívoro?`,
      options,
      correctIndex,
      kidExplanation: `¡Genial! En Ingeniería del Conocimiento usamos "clases disjuntas" para enseñarle a la app qué categorías nunca se pueden mezclar, evitando errores.`,
      techExplanation: `Axioma OWL: core:Carnivoro owl:disjointWith core:Herbivoro (y Mirmecofago ⊑ Insectivoro ⊑ Carnivoro).`,
      animalUri: carnivoreOrInsectivore.uri,
    });
  }

  // 4. Inferred class question (owl:equivalentClass!)
  const withInference = profiles.find((p) => p.inferredClasses.length > 0);
  if (withInference) {
    const inf = withInference.inferredClasses[0];
    const dist = pickDistractors(
      inf.classLabel,
      ['Pez de Aguas Profundas', 'Reptil Volador del Desierto', 'Animal Herbívoro Polar'],
      3
    );
    const { options, correctIndex } = buildShuffledOptions(inf.classLabel, dist);
    questions.push({
      id: `inf_${withInference.shortName}_${getShortName(inf.classUri)}`,
      category: 'inferencia',
      badge: '✨ Inferencia Automática',
      question: `Nuestro cerebro lógico analizó las pistas del ${withInference.label} y dedujo una clasificación secreta. ¿Cuál fue?`,
      options,
      correctIndex,
      kidExplanation: inf.explanationKid,
      techExplanation: inf.explanationTech,
      animalUri: withInference.uri,
    });
  }

  // 5. Physical feature question (core:poseeCaracteristica)
  for (const p of profiles.slice(0, 2)) {
    if (p.features.length > 0) {
      const feat = p.features[0];
      const dist = pickDistractors(feat.label, allFeatures, 3);
      const { options, correctIndex } = buildShuffledOptions(feat.label, dist);
      questions.push({
        id: `feat_${p.shortName}`,
        category: 'caracteristica',
        badge: '⚡ Superpoder Físico',
        question: `¿Qué superpoder físico ayuda al ${p.label} a sobrevivir?`,
        options,
        correctIndex,
        kidExplanation: `¡Correcto! ${feat.label}: ${feat.comment}`,
        techExplanation: `Tripleta: :${p.shortName} core:poseeCaracteristica :${getShortName(feat.uri)}`,
        animalUri: p.uri,
      });
    }
  }

  // 6. Numeric comparison question (core:pesoPromedioKg)
  const weighed = profiles.filter((p) => typeof p.weightKg === 'number').sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0));
  if (weighed.length >= 2) {
    const heaviest = weighed[0];
    const others = weighed.slice(1, 4).map((p) => `${p.label} (${p.weightKg} kg)`);
    const correctOpt = `${heaviest.label}`;
    const dist = weighed.slice(1, 4).map((p) => p.label);
    const { options, correctIndex } = buildShuffledOptions(correctOpt, dist);
    questions.push({
      id: 'num_heaviest',
      category: 'numerico',
      badge: '⚖️ Comparación de Datos',
      question: 'Según los datos XSD de peso promedio en la ontología, ¿cuál de estos ejemplares es el más pesado?',
      options,
      correctIndex,
      kidExplanation: `¡Sí! El ${heaviest.label} pesa alrededor de ${heaviest.weightKg} kg, superando a ${others.join(', ')}.`,
      techExplanation: `Propiedad de datos core:pesoPromedioKg (xsd:float) = ${heaviest.weightKg}f.`,
      animalUri: heaviest.uri,
    });
  }

  // Shuffle final order gently
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions;
}
