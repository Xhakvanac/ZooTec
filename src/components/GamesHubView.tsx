import React, { useState } from 'react';
import { HelpCircle, Sparkles } from 'lucide-react';
import { TripleStore } from '../semantic/tripleStore';
import { AnimalProfile } from '../semantic/types';
import { TriviaView } from './TriviaView';
import { WhoAmIGame } from './WhoAmIGame';

interface Props {
  animals: AnimalProfile[];
  store: TripleStore;
  scientificMode: boolean;
  onSelectAnimal: (animal: AnimalProfile) => void;
}

export const GamesHubView: React.FC<Props> = ({ animals, store, scientificMode, onSelectAnimal }) => {
  const [game, setGame] = useState<'whoami' | 'trivia'>('whoami');

  return (
    <div>
      <div className="segmented">
        <button className={game === 'whoami' ? 'active' : ''} onClick={() => setGame('whoami')}>
          <HelpCircle size={15} /> ¿Quién Soy?
        </button>
        <button className={game === 'trivia' ? 'active' : ''} onClick={() => setGame('trivia')}>
          <Sparkles size={15} /> Trivia OWL
        </button>
      </div>

      {game === 'whoami' ? (
        <WhoAmIGame animals={animals} scientificMode={scientificMode} onSelectAnimal={onSelectAnimal} />
      ) : (
        <TriviaView animals={animals} store={store} scientificMode={scientificMode} />
      )}
    </div>
  );
};
