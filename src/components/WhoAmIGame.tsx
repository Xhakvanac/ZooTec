import React, { useMemo, useState } from 'react';
import { Lightbulb, Sparkles, Trophy, RefreshCw, ArrowRight, Eye, Flame } from 'lucide-react';
import { getShortName } from '../semantic/tripleStore';
import { AnimalProfile } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';

interface Props {
  animals: AnimalProfile[];
  scientificMode: boolean;
  onSelectAnimal: (animal: AnimalProfile) => void;
}

interface SemanticClue {
  badge: string;
  text: string;
  tech: string;
}

function buildCluesForAnimal(animal: AnimalProfile): SemanticClue[] {
  const clues: SemanticClue[] = [];

  // Clue 1: Automatic OWL Inferences + Reproduction
  if (animal.inferredClasses.length > 0) {
    const infNames = animal.inferredClasses.slice(0, 2).map((i) => `"${i.classLabel}"`).join(' y ');
    clues.push({
      badge: '✨ Inferencia Lógica OWL',
      text: `El razonador automático descubrió que pertenezco a ${infNames}.`,
      tech: `owl:equivalentClass ⇒ ${animal.inferredClasses.slice(0, 2).map((i) => `:${getShortName(i.classUri)}`).join(', ')}`,
    });
  }

  // Clue 2: Habitat & Region
  if (animal.habitats.length > 0 || animal.region) {
    const habTxt = animal.habitats.map((h) => h.label).join(', ');
    clues.push({
      badge: '🌍 Mi Hogar Natural',
      text: habTxt
        ? `Vivo en ${habTxt}${animal.region ? ` (${animal.region})` : ''}.`
        : `Me puedes encontrar en ${animal.region}.`,
      tech: animal.habitats[0]
        ? `core:tieneHabitat :${getShortName(animal.habitats[0].uri)}`
        : `core:regionGeografica "${animal.region}"`,
    });
  }

  // Clue 3: Physical Superpowers
  if (animal.features.length > 0) {
    const feats = animal.features.slice(0, 2).map((f) => f.label).join(' y ');
    clues.push({
      badge: '⚡ Mis Superpoderes Físicos',
      text: `Para sobrevivir cuento con: ${feats}.`,
      tech: animal.features.slice(0, 2).map((f) => `core:poseeCaracteristica :${getShortName(f.uri)}`).join(' · '),
    });
  }

  // Clue 4: Physical XSD Specs (Weight, Height, Reproduction, Diet)
  const parts: string[] = [];
  const techParts: string[] = [];
  if (animal.weightKg !== undefined) {
    parts.push(`peso ~${animal.weightKg} kg`);
    techParts.push(`core:pesoPromedioKg=${animal.weightKg}`);
  }
  if (animal.heightCm !== undefined) {
    parts.push(`mido ~${animal.heightCm} cm de alto`);
    techParts.push(`core:alturaPromedioCm=${animal.heightCm}`);
  }
  if (animal.reproduction) {
    parts.push(`mi reproducción es ${animal.reproduction.label.toLowerCase()}`);
    techParts.push(`core:tieneTipoReproduccion :${getShortName(animal.reproduction.uri)}`);
  }
  if (animal.foods.length > 0) {
    parts.push(`como ${animal.foods[0].label.toLowerCase()}`);
    techParts.push(`core:seAlimentaDe :${getShortName(animal.foods[0].uri)}`);
  }
  if (parts.length > 0) {
    clues.push({
      badge: '📏 Datos Biológicos y Dieta',
      text: `Datos clave sobre mí: ${parts.join(', ')}.`,
      tech: techParts.join(' · '),
    });
  }

  // Clue 5: Fun Fact
  if (animal.funFact) {
    clues.push({
      badge: '💡 Súper Pista Secreta',
      text: animal.funFact,
      tech: 'core:datoCurioso (xsd:string)',
    });
  }

  return clues;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const WhoAmIGame: React.FC<Props> = ({ animals, scientificMode, onSelectAnimal }) => {
  const [gameSeed, setGameSeed] = useState(0);

  const rounds = useMemo(() => {
    if (animals.length < 2) return [];
    const deck = shuffle(animals).slice(0, Math.min(animals.length, 6));
    return deck.map((secret) => {
      const distractors = shuffle(animals.filter((a) => a.uri !== secret.uri)).slice(0, 3);
      return {
        secret,
        clues: buildCluesForAnimal(secret),
        options: shuffle([secret, ...distractors]),
      };
    });
  }, [animals, gameSeed]);

  const [roundIdx, setRoundIdx] = useState(0);
  const [revealedClues, setRevealedClues] = useState(1);
  const [wrongUris, setWrongUris] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [totalPoints, setTotalPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  const handleRestart = () => {
    setGameSeed((s) => s + 1);
    setRoundIdx(0);
    setRevealedClues(1);
    setWrongUris([]);
    setSolved(false);
    setTotalPoints(0);
    setStreak(0);
    setFinished(false);
  };

  if (rounds.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 24 }}>
        <p>Carga al menos 2 ejemplares en las ontologías para jugar a ¿Quién Soy?</p>
      </div>
    );
  }

  if (finished) {
    const maxPossible = rounds.length * 500;
    const pct = Math.round((totalPoints / maxPossible) * 100);
    const medal = pct >= 80 ? '🏆 Detective Maestro' : pct >= 55 ? '🥈 Gran Explorador' : '🥉 Aprendiz Semántico';
    return (
      <div className="card" style={{ textAlign: 'center', padding: 22 }}>
        <div style={{ fontSize: 50, marginBottom: 6 }}>🕵️‍♂️✨</div>
        <h2 style={{ fontSize: '1.35rem', color: '#14532d' }}>{medal}</h2>
        <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', marginTop: 6 }}>
          Descubriste los <strong>{rounds.length} animales secretos</strong> usando pistas extraídas del razonador y las ontologías OWL.
        </p>
        <div className="badge badge-purple" style={{ fontSize: '0.9rem', padding: '7px 14px', margin: '10px 0 16px' }}>
          <Trophy size={16} /> Puntaje total: {totalPoints} pts
        </div>
        <div>
          <button className="btn btn-primary" onClick={handleRestart}>
            <RefreshCw size={16} /> Jugar nueva partida
          </button>
        </div>
      </div>
    );
  }

  const current = rounds[roundIdx];
  const potentialPoints = Math.max(100, 600 - revealedClues * 100 - wrongUris.length * 50);
  const canRevealMore = !solved && revealedClues < current.clues.length;

  const handleGuess = (candidate: AnimalProfile) => {
    if (solved || wrongUris.includes(candidate.uri)) return;
    if (candidate.uri === current.secret.uri) {
      setSolved(true);
      setTotalPoints((p) => p + potentialPoints);
      setStreak((s) => s + 1);
    } else {
      setWrongUris((prev) => [...prev, candidate.uri]);
      setStreak(0);
      if (revealedClues < current.clues.length) {
        setRevealedClues((c) => c + 1);
      }
    }
  };

  const handleNextRound = () => {
    if (roundIdx + 1 >= rounds.length) {
      setFinished(true);
    } else {
      setRoundIdx((r) => r + 1);
      setRevealedClues(1);
      setWrongUris([]);
      setSolved(false);
    }
  };

  return (
    <div>
      {/* Score & Streak Header */}
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="badge badge-sky">
            🕵️ Ronda {roundIdx + 1} / {rounds.length}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {streak > 0 && (
              <span className="badge badge-amber">
                <Flame size={13} /> Racha x{streak}
              </span>
            )}
            <span className="badge badge-purple">⭐ {totalPoints} pts</span>
          </div>
        </div>
      </div>

      {/* Mystery Animal Silhouette -> Real Photo Reveal */}
      <div
        className="card"
        style={{
          background: solved
            ? 'linear-gradient(135deg, #dcfce7 0%, #fef9c3 100%)'
            : 'linear-gradient(135deg, #eef2ff 0%, #f0fdf4 100%)',
          borderColor: solved ? '#4ade80' : '#c7d2fe',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ position: 'relative' }}>
            <AnimalAvatar
              imageUrl={current.secret.imageUrl}
              label={solved ? current.secret.label : 'Animal secreto'}
              fallbackEmoji={solved ? current.secret.emoji : '❓'}
              size={84}
              rounded="circle"
              borderColor={solved ? '#16a34a' : '#818cf8'}
              blur={!solved}
            />
            {!solved && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 34,
                  fontWeight: 900,
                  color: '#ffffff',
                  textShadow: '0 2px 8px rgba(0,0,0,0.65)',
                  pointerEvents: 'none',
                }}
              >
                ?
              </div>
            )}
          </div>

          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: '1.12rem', color: solved ? '#14532d' : '#312e81' }}>
              {solved ? `🎉 ¡Soy ${current.secret.label}!` : '¿Quién soy?'}
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {solved
                ? `¡Ganaste +${potentialPoints} puntos usando ${revealedClues} ${revealedClues === 1 ? 'pista' : 'pistas'}!`
                : `Adivina con menos pistas para ganar más puntos. Premio actual: +${potentialPoints} pts.`}
            </p>
            {solved && (
              <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-soft btn-sm" onClick={() => onSelectAnimal(current.secret)}>
                  <Eye size={14} /> Ver ficha
                </button>
                <button className="btn btn-primary btn-sm" onClick={handleNextRound}>
                  {roundIdx + 1 >= rounds.length ? 'Ver resultado 🏆' : 'Siguiente'}{' '}
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Progressive Semantic Clues */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Sparkles size={16} color="#7c3aed" /> Pistas Semánticas ({revealedClues}/{current.clues.length})
          </strong>
          {canRevealMore && (
            <button
              className="btn btn-soft btn-sm"
              onClick={() => setRevealedClues((c) => Math.min(current.clues.length, c + 1))}
            >
              <Lightbulb size={14} /> Otra pista
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {current.clues.slice(0, revealedClues).map((clue, idx) => (
            <div
              key={idx}
              style={{
                background: idx === revealedClues - 1 ? '#f5f3ff' : '#f8fdf9',
                border: `1.5px solid ${idx === revealedClues - 1 ? '#c4b5fd' : '#d9eee0'}`,
                borderRadius: 13,
                padding: '9px 11px',
              }}
            >
              <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#6d28d9', marginBottom: 2 }}>
                Pista #{idx + 1} · {clue.badge}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink)', lineHeight: 1.38 }}>{clue.text}</div>
              {scientificMode && (
                <div className="uri-tag" style={{ marginTop: 4 }}>
                  {clue.tech}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Candidate Animal Photo Grid */}
      <div className="section-header" style={{ marginTop: 10 }}>
        <h3 className="section-title">🐾 Toca al animal correcto</h3>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {current.options.map((opt) => {
          const isWrong = wrongUris.includes(opt.uri);
          const isWinner = solved && opt.uri === current.secret.uri;
          return (
            <button
              key={opt.uri}
              onClick={() => handleGuess(opt)}
              disabled={solved || isWrong}
              style={{
                background: isWinner ? '#dcfce7' : isWrong ? '#fff1f2' : '#ffffff',
                border: `2.5px solid ${isWinner ? '#16a34a' : isWrong ? '#fda4af' : 'var(--border)'}`,
                borderRadius: 18,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 7,
                cursor: solved || isWrong ? 'default' : 'pointer',
                opacity: isWrong ? 0.55 : 1,
                fontFamily: 'inherit',
                boxShadow: 'var(--shadow-sm)',
                transition: 'transform 0.14s ease',
              }}
            >
              <AnimalAvatar
                imageUrl={opt.imageUrl}
                label={opt.label}
                fallbackEmoji={opt.emoji}
                size={68}
                borderColor={isWinner ? '#16a34a' : isWrong ? '#e11d48' : '#bbf7d0'}
              />
              <strong style={{ fontSize: '0.8rem', color: 'var(--ink)', textAlign: 'center', lineHeight: 1.2 }}>
                {opt.label}
              </strong>
              {isWrong && <span className="badge badge-red">No soy yo</span>}
              {isWinner && <span className="badge badge-green">¡Correcto!</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
