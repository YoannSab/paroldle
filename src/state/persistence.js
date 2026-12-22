import { getLocalStorageItem, setLocalStorageItem } from '../hooks/useLocalStorage';
import { todayString } from './appReducer';

// Hydratation synchrone + persistance unique, aux clés et formats historiques
// (paroldle_<mode>_foundSongs, guessList_<index>, daily_scores, …) : les
// joueurs gardent scores et historiques, aucun format ne change.

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asArray = (v) => (Array.isArray(v) ? v : []);
const asInt = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

// État de partie stocké pour un mode donné (lecture seule, hors reducer).
// Chaque mode repart d'une tranche complète : rien ne fuit du mode
// précédent (tentatives, file, erreur de chargement, chansons en cours).
export function loadModeSlice(mode, dailyIndex) {
  const foundSongs = asObject(getLocalStorageItem(`paroldle_${mode}_foundSongs`, {}));
  const blank = {
    mode, foundSongs, song: null, isReady: false, loadError: false,
    guessList: [], pendingGuesses: [], guess: '', lastWord: '', showAllSong: false, guessFeedback: {},
  };
  if (mode === 'battle') {
    return { ...blank, index: null, gameState: 'guessing_normal',
      inProgressSongs: asArray(getLocalStorageItem('paroldle_battle_inProgressSongs', [])) };
  }
  if (mode === 'daily') {
    // Le daily ne persiste pas de chansons en cours.
    return { ...blank, index: dailyIndex, inProgressSongs: [], ...loadSongSlice(mode, dailyIndex) };
  }
  const index = asInt(getLocalStorageItem(`paroldle_${mode}_index`));
  return {
    ...blank, index,
    inProgressSongs: asArray(getLocalStorageItem(`paroldle_${mode}_inProgressSongs`, [])),
    ...(index === null ? { gameState: '' } : loadSongSlice(mode, index)),
  };
}

export function loadSongSlice(mode, index) {
  if (index === null || index === undefined) return { guessList: [], pendingGuesses: [], loadError: false, gameState: mode === 'NOPLP' ? 'guessing_hardcore' : 'guessing_normal' };
  const storedGameState = getLocalStorageItem(`paroldle_${mode}_gameState_${index}`);
  return {
    guessList: asArray(getLocalStorageItem(`paroldle_${mode}_guessList_${index}`, []))
      .filter((g) => typeof g === 'string'),
    gameState: typeof storedGameState === 'string' && storedGameState
      ? storedGameState
      : (mode === 'NOPLP' ? 'guessing_hardcore' : 'guessing_normal'),
    showAllSong: false, guess: '', lastWord: '', song: null, isReady: false, pendingGuesses: [], loadError: false,
  };
}

export function createInitialState() {
  const date = todayString();
  const dailyIndex = asInt(getLocalStorageItem(`paroldle_daily_index_${date}`));
  const storedMode = getLocalStorageItem('paroldle_gameMode');
  const mode = typeof storedMode === 'string' && storedMode ? storedMode : 'daily';
  // Migration douce du bug des points : si un ancien snapshot de quiz détient
  // un total supérieur à la clé dédiée, on le conserve (fusion monotone, une
  // seule fois à l'hydratation ; ensuite le reducer est la seule source).
  const storedTotal = asInt(getLocalStorageItem(`paroldle_daily_total_points_${date}`)) || 0;
  const snapshotTotal = asInt(getLocalStorageItem(`paroldle_daily_quiz_${date}`)?.totalPoints) || 0;

  return {
    game: {
      mode, index: null, song: null, gameState: '', guess: '', lastWord: '', myGuess: '',
      guessList: [], pendingGuesses: [], loadError: false, guessFeedback: {}, foundSongs: {}, inProgressSongs: [],
      trophies: asInt(getLocalStorageItem('paroldle_trophies')) || 0,
      isReady: false, showAllSong: false,
      ...loadModeSlice(mode, dailyIndex),
    },
    daily: {
      date, index: dailyIndex,
      scores: asObject(getLocalStorageItem('paroldle_daily_scores')),
      view: getLocalStorageItem('paroldle_daily_songOrQuiz') === 'quiz' ? 'quiz' : 'song',
      totalPoints: Math.max(storedTotal, snapshotTotal, 0),
    },
    multiplayer: {
      isConnected: false, roomPlayers: [], roomId: '', playerName: '',
      otherPlayersInfo: {}, rtcModalOpen: false, sendToPlayers: null,
      battleState: 'waiting', battleStartTime: null, fightIndex: null,
      wantsTie: false, tieRequestOpen: false,
      selectedImage: getLocalStorageItem('paroldle_profilePicture') || 'pdp1',
    },
    ui: {
      inputWord: '', showVictory: false, showHardcorePrompt: false,
      showInfoModal: false, sideBarLoading: false,
      autoplay: [true, 'true'].includes(getLocalStorageItem('paroldle_autoplay')),
    },
  };
}

// Écriture unique de tout l'état persisté, mêmes clés qu'avant le refactor.
export function persistState(state) {
  const { game, daily, ui } = state;
  setLocalStorageItem('paroldle_autoplay', ui.autoplay);
  setLocalStorageItem('paroldle_trophies', game.trophies);
  setLocalStorageItem('paroldle_daily_scores', daily.scores);
  setLocalStorageItem('paroldle_daily_songOrQuiz', daily.view);
  setLocalStorageItem(`paroldle_daily_total_points_${daily.date}`, daily.totalPoints);
  if (!game.mode) return;
  setLocalStorageItem('paroldle_gameMode', game.mode);
  if (game.mode !== 'daily') {
    setLocalStorageItem(`paroldle_${game.mode}_foundSongs`, game.foundSongs);
    setLocalStorageItem(`paroldle_${game.mode}_inProgressSongs`, game.inProgressSongs);
  }
  if (game.index !== null && game.index !== undefined) {
    setLocalStorageItem(`paroldle_${game.mode}_index`, game.index);
    setLocalStorageItem(`paroldle_${game.mode}_guessList_${game.index}`, game.guessList);
    if (game.gameState) {
      setLocalStorageItem(`paroldle_${game.mode}_gameState_${game.index}`, game.gameState);
    }
  }
}

export function cleanupObsoleteKeys(dailyIndex) {
  const date = todayString();
  Object.keys(localStorage)
    .filter((key) => key.startsWith('paroldle_daily')
      && !(key.endsWith(date) || key.endsWith(String(dailyIndex)))
      && !key.endsWith('scores')
      && key !== 'paroldle_daily_songOrQuiz')
    .forEach((key) => localStorage.removeItem(key));
  Object.keys(localStorage)
    .filter((key) => key.startsWith('paroldle_battle')
      && !(key.endsWith('foundSongs') || key.endsWith('inProgressSongs')))
    .forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem('paroldle_activeTab');
}
