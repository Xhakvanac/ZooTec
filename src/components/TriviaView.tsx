import React, { useMemo, useState } from 'react';
import { Trophy, RefreshCw, Sparkles, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { generateTriviaQuestions } from '../semantic/triviaGenerator';
import { TripleStore } from '../semantic/tripleStore';
import { AnimalProfile } from '../semantic/types';
import { AnimalAvatar } from './AnimalAvatar';

interface Props {
  animals: AnimalProfile[];
  store: TripleStore;
  scientificMode: boolean;
}

export const TriviaView: React.FC<Props> = ({ animals, store, scientificMode }) => {
  const [seed, setSeed] = useState(0);
  const questions = useMemo(() => generateTriviaQuestions(animals, store), [animals, store, seed]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const handleRestart = () => {
    setSeed((s) => s + 1);
    setCurrentIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setFinished(false);
  };

  if (questions.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 24 }}>
        <p>Carga al menos una ontología con individuos para generar la Trivia automática.</p>
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    const stars = pct >= 85 ? '⭐⭐⭐' : pct >= 55 ? '⭐⭐' : '⭐';
    return (
      <div className="card" style={{ textAlign: 'center', padding: 22 }}>
        <div style={{ fontSize: 48, marginBottom: 8 }}>{stars}</div>
        <h2 style={{ fontSize: '1.35rem', color: '#14532d' }}>¡Misión Completada!</h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--ink-muted)', marginTop: 6 }}>
          Respondiste correctamente <strong>{score} de {questions.length}</strong> preguntas generadas automáticamente desde las ontologías OWL.
        </p>
        <div className="badge badge-purple" style={{ fontSize: '0.85rem', padding: '7px 14px', margin: '10px 0 16px' }}>
          <Trophy size={16} /> Puntaje: {pct}%
        </div>
        <div>
          <button className="btn btn-primary" onClick={handleRestart}>
            <RefreshCw size={16} /> Generar nueva Trivia
          </button>
        </div>
      </div>
    );
  }

  const q = questions[currentIdx];
  const relatedAnimal = q.animalUri ? animals.find((a) => a.uri === q.animalUri) : undefined;
  const answered = selectedOpt !== null;
  const isCorrect = selectedOpt === q.correctIndex;

  const handleSelect = (idx: number) => {
    if (answered) return;
    setSelectedOpt(idx);
    if (idx === q.correctIndex) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedOpt(null);
    }
  };

  const progressPct = Math.round(((currentIdx + (answered ? 1 : 0)) / questions.length) * 100);

  return (
    <div>
      {/* Header Progress */}
      <div className="card" style={{ padding: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
          <span className="badge badge-purple">
            <Sparkles size={13} /> Trivia Generada desde OWL
          </span>
          <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#166534' }}>
            ⭐ {score} / {questions.length}
          </span>
        </div>
        <div style={{ height: 10, background: '#e2f5e7', borderRadius: 999, overflow: 'hidden' }}>
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #16a34a, #f59e0b)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 5, fontWeight: 700 }}>
          Pregunta {currentIdx + 1} de {questions.length} · Cada vez que un compañero sube su .owl aparecen nuevas preguntas.
        </div>
      </div>

      {/* Active Question */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
          <span className="badge badge-sky">{q.badge}</span>
          {relatedAnimal && (
            <AnimalAvatar
              imageUrl={relatedAnimal.imageUrl}
              label={relatedAnimal.label}
              fallbackEmoji={relatedAnimal.emoji}
              size={48}
              rounded="circle"
            />
          )}
        </div>
        <h3 style={{ fontSize: '1.05rem', lineHeight: 1.38, marginBottom: 14 }}>{q.question}</h3>

        <div>
          {q.options.map((opt, idx) => {
            let cls = 'trivia-opt';
            if (answered) {
              if (idx === q.correctIndex) cls += ' correct';
              else if (idx === selectedOpt) cls += ' wrong';
            }
            return (
              <button
                key={idx}
                className={cls}
                disabled={answered}
                onClick={() => handleSelect(idx)}
              >
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: '#f1f5f9',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span style={{ flex: 1 }}>{opt}</span>
                {answered && idx === q.correctIndex && <CheckCircle2 size={18} color="#16a34a" />}
                {answered && idx === selectedOpt && idx !== q.correctIndex && <XCircle size={18} color="#e11d48" />}
              </button>
            );
          })}
        </div>

        {/* Feedback Box */}
        {answered && (
          <div
            style={{
              marginTop: 12,
              padding: 13,
              borderRadius: 15,
              background: isCorrect ? '#ecfdf5' : '#fff1f2',
              border: `2px solid ${isCorrect ? '#86efac' : '#fda4af'}`,
            }}
          >
            <strong style={{ fontSize: '0.9rem', color: isCorrect ? '#166534' : '#9f1239' }}>
              {isCorrect ? '🎉 ¡Correcto, gran explorador!' : '💡 ¡Casi! Mira lo que nos enseña la ontología:'}
            </strong>
            <p style={{ margin: '5px 0 0', fontSize: '0.82rem', lineHeight: 1.4, color: 'var(--ink)' }}>
              {q.kidExplanation}
            </p>
            {scientificMode && (
              <div className="uri-tag" style={{ marginTop: 7 }}>
                Base semántica: {q.techExplanation}
              </div>
            )}
            <button
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 12 }}
              onClick={handleNext}
            >
              {currentIdx + 1 >= questions.length ? 'Ver mi premio 🏆' : 'Siguiente pregunta'}{' '}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
