import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { appReducer } from './appReducer';
import { createInitialState, loadModeSlice, loadSongSlice, persistState } from './persistence';

// Contexte d'état global : le provider détient le reducer racine et la
// persistance, les composants lisent l'état et dispatchent directement
// au lieu de recevoir state/dispatch en cascade de props.
//
// Trois contextes séparés : dispatch et actions sont stables (ils ne
// changent jamais), seuls les consommateurs de l'état re-rendent quand
// l'état change.
//
// Les « actions » sont les opérations qui ont besoin du dernier état ou
// d'une lecture localStorage hors reducer (sélection de chanson/mode,
// envoi PeerJS, message RTC entrant). Tout le reste passe par dispatch.

// foundWords voyage en tableaux d'indices numériques de tokens (voir
// LyricsComponent, envoi battle), pas en chaînes : valider des chaînes
// rejetait tous les messages légitimes (review Copilot #11).
export const isBoundedIndexArray = (value, maxItems) =>
  Array.isArray(value) && value.length <= maxItems &&
  value.every((item) => Number.isInteger(item) && item >= 0 && item <= 100000);

export const isValidFoundWords = (foundWords) =>
  !!foundWords && typeof foundWords === 'object' && !Array.isArray(foundWords) &&
  isBoundedIndexArray(foundWords.title || [], 100) &&
  isBoundedIndexArray(foundWords.artist || [], 100) &&
  isBoundedIndexArray(foundWords.lyrics || [], 1000);

const AppStateContext = createContext(null);
const AppDispatchContext = createContext(null);
const AppActionsContext = createContext(null);

export function AppStateProvider({ children }) {
  const [state, rawDispatch] = useReducer(appReducer, undefined, createInitialState);
  const { game, daily, ui } = state;

  // Un seul ref « dernier état » pour les callbacks externes (PeerJS, voix),
  // tenu à jour uniquement par dispatch (synchrone, même reducer que React).
  // Pas d'effet stateRef.current = state : il réécrivait le ref avec l'état
  // d'un rendu antérieur, effaçant des actions dispatchées entre-temps.
  const stateRef = useRef(state);
  // Dispatch synchrone vis-à-vis du ref : des appels enchaînés
  // (selectMode puis selectIndex) voient l'état à jour.
  const dispatch = useCallback((action) => {
    stateRef.current = appReducer(stateRef.current, action);
    rawDispatch(action);
  }, []);

  // Persistance unique (clés historiques, voir src/state/persistence.js).
  useEffect(() => { persistState(state); }, [game, daily, ui.autoplay]); // eslint-disable-line react-hooks/exhaustive-deps

  const actions = useMemo(() => {
    // Patch d'un domaine : objet de changements, ou fonction
    // (domaineActuel) => changements, résolue sur le dernier état.
    // Remplace les anciens adaptateurs setX champ par champ, y compris
    // leurs mises à jour fonctionnelles dans les callbacks async.
    const patch = (type, slice) => (changes) => dispatch({
      type,
      changes: typeof changes === 'function' ? changes(stateRef.current[slice]) : changes,
    });

    const submitWords = (words, { mine = false, broadcast = false } = {}) => {
      const { game: g, multiplayer: m } = stateRef.current;
      const fresh = words.filter((w) => w);
      if (!fresh.length || !g.gameState.startsWith('guessing')) return;
      dispatch({ type: 'GUESSES_ADDED', words: fresh, mine });
      if (broadcast && m.isConnected && g.mode !== 'battle' && m.sendToPlayers) {
        fresh.forEach((word) => m.sendToPlayers(JSON.stringify({ guess: word, index: g.index })));
      }
    };

    return {
      patchGame: patch('GAME_PATCH', 'game'),
      patchUi: patch('UI_PATCH', 'ui'),
      patchMultiplayer: patch('MULTIPLAYER_PATCH', 'multiplayer'),

      selectIndex: (index) => {
        const { game: g } = stateRef.current;
        if (index === g.index && g.song) return;
        dispatch({ type: 'INDEX_SELECTED', game: { index, ...loadSongSlice(g.mode, index) } });
      },
      selectMode: (mode) => {
        if (mode === stateRef.current.game.mode) return;
        dispatch({ type: 'MODE_LOADED', game: loadModeSlice(mode, stateRef.current.daily.index) });
      },
      startBattle: (index) => dispatch({ type: 'BATTLE_STARTED', index }),
      consumePendingGuesses: (words) => dispatch({ type: 'PENDING_GUESSES_CONSUMED', words }),
      submitWords,

      sendGuessList: (player) => {
        const { game: g, multiplayer: m } = stateRef.current;
        if (m.otherPlayersInfo[player]?.sendFunc) {
          m.otherPlayersInfo[player].sendFunc(JSON.stringify({ guessList: g.guessList, index: g.index }));
        }
      },
      sendToBattlePlayers: (data) => {
        Object.values(stateRef.current.multiplayer.otherPlayersInfo).forEach((info) => {
          if ((info.battleState === 'ready' || info.battleState === 'fighting') && info.sendFunc) {
            info.sendFunc(data);
          }
        });
      },

      // Message PeerJS entrant, déjà authentifié par le modal de
      // signalisation (data.sender dérivé de la connexion).
      handleRtcMessage: (data) => {
        const { game: g, multiplayer: m } = stateRef.current;
        if (!m.isConnected || !data || data.type !== 'game_data') return;
        const sender = data.sender;
        if (typeof sender !== 'string' || !Object.hasOwn(m.otherPlayersInfo, sender)) return;
        if (data.gameMode !== g.mode) return;
        if (typeof data.text !== 'string' || data.text.length > 20000) return;
        let jsonData;
        try { jsonData = JSON.parse(data.text); } catch { return; }
        if (!jsonData || typeof jsonData !== 'object' || Array.isArray(jsonData)) return;
        const isBoundedStringArray = (value, maxItems, maxLength) =>
          Array.isArray(value) && value.length <= maxItems &&
          value.every((item) => typeof item === 'string' && item.length <= maxLength);
        // Index comparé par valeur : selon la version du client, l'index du
        // jour voyage en nombre ou en chaîne.
        const sameIndex = g.index !== null && g.index !== undefined &&
          (typeof jsonData.index === 'number' || typeof jsonData.index === 'string') &&
          String(jsonData.index) === String(g.index);

        if (jsonData.songIndex !== undefined && jsonData.startTime) {
          const songIndex = Number(jsonData.songIndex);
          const startTime = Number(jsonData.startTime);
          if (Number.isFinite(songIndex) && Number.isFinite(startTime) &&
              Math.abs(startTime - Date.now()) < 5 * 60 * 1000) {
            dispatch({ type: 'MULTIPLAYER_PATCH', changes: { fightIndex: songIndex, battleStartTime: startTime } });
          }
        } else if (jsonData.songResult === 'victory' && ['fighting', 'ready'].includes(m.battleState)) {
          dispatch({ type: 'GAME_STATE_CHANGED', gameState: `defeat_normal_${sender}` });
        } else if (jsonData.wantsTie === true && !m.wantsTie) {
          dispatch({ type: 'MULTIPLAYER_PATCH', changes: { tieRequestOpen: true } });
        } else if (isValidFoundWords(jsonData.foundWords)) {
          dispatch({ type: 'OTHER_PLAYER_FOUND_WORDS', sender, foundWords: jsonData.foundWords });
        } else if (typeof jsonData.guess === 'string' && jsonData.guess.length <= 100) {
          if (sameIndex && g.mode !== 'battle') {
            dispatch({ type: 'REMOTE_GUESS', sender, word: jsonData.guess });
          }
        } else if (isBoundedStringArray(jsonData.guessList, 1000, 100) && sameIndex) {
          dispatch({ type: 'REMOTE_GUESS_LIST', words: jsonData.guessList });
        }
      },
    };
  }, [dispatch]);

  return (
    <AppDispatchContext.Provider value={dispatch}>
      <AppActionsContext.Provider value={actions}>
        <AppStateContext.Provider value={state}>
          {children}
        </AppStateContext.Provider>
      </AppActionsContext.Provider>
    </AppDispatchContext.Provider>
  );
}

function useRequiredContext(context, hookName) {
  const value = useContext(context);
  if (value === null) throw new Error(`${hookName} doit être utilisé dans <AppStateProvider>`);
  return value;
}

export const useAppState = () => useRequiredContext(AppStateContext, 'useAppState');
export const useAppDispatch = () => useRequiredContext(AppDispatchContext, 'useAppDispatch');
export const useAppActions = () => useRequiredContext(AppActionsContext, 'useAppActions');
