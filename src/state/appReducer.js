import { NORMAL_VICTORY_BASE_POINTS, HARDCORE_VICTORY_BONUS } from '../constants';

// État global regroupé par domaine. Un seul reducer racine : les transitions
// qui touchent plusieurs domaines (victoire = partie + trophées + Daily + UI)
// sont atomiques, au lieu d'être chorégraphiées par des useEffect qui se
// synchronisent entre états éclatés (famille du bug « points qui disparaissent »).
//
// game        : partie courante (mode, chanson, guesses, progression)
// daily       : chanson + quiz du jour, scores, points (source unique)
// multiplayer : salle, joueurs, bataille
// ui          : modales, saisie, préférences d'affichage

export const todayString = (date = new Date()) => date.toISOString().split('T')[0];

const DEFEAT_PREFIX = 'defeat_normal_';

const patch = (slice, changes) => ({ ...slice, ...changes });

function applyGameStateTransition(state, nextGameState) {
  const { game, daily, multiplayer, ui } = state;
  if (nextGameState === game.gameState) return state;
  let next = { ...state, game: patch(game, { gameState: nextGameState }) };
  const { mode, index, song } = game;
  if (!song || index === null || !mode) return next;

  const foundSongs = { ...game.foundSongs };
  let inProgressSongs = [...game.inProgressSongs];
  let trophies = game.trophies;
  let showVictory = ui.showVictory;
  let showHardcorePrompt = ui.showHardcorePrompt;
  const removeInProgress = () => { inProgressSongs = inProgressSongs.filter((i) => i !== index); };

  if (mode === 'classic') {
    if (nextGameState === 'victory_normal' && !Object.hasOwn(foundSongs, index)) {
      showVictory = true; showHardcorePrompt = true;
      trophies += NORMAL_VICTORY_BASE_POINTS; removeInProgress();
      foundSongs[index] = 'normal';
    } else if (nextGameState === 'victory_hardcore' && foundSongs[index] === 'normal') {
      showVictory = true; trophies += HARDCORE_VICTORY_BONUS; removeInProgress();
      foundSongs[index] = 'hardcore';
    } else if (nextGameState === 'abandonned_normal' && !Object.hasOwn(foundSongs, index)) {
      showVictory = true; removeInProgress(); foundSongs[index] = 'abandonned';
    } else if (nextGameState === 'abandonned_hardcore' && foundSongs[index] === 'normal') {
      removeInProgress();
    } else if (nextGameState === 'guessing_hardcore' && !inProgressSongs.includes(index)) {
      inProgressSongs.push(index);
    }
  } else if (mode === 'NOPLP') {
    if (nextGameState === 'victory_hardcore' && !Object.hasOwn(foundSongs, index)) {
      showVictory = true; trophies += HARDCORE_VICTORY_BONUS; removeInProgress();
      foundSongs[index] = 'hardcore';
    }
  } else if (mode === 'battle') {
    const fighting = Object.keys(multiplayer.otherPlayersInfo)
      .filter((p) => multiplayer.otherPlayersInfo[p]?.battleState === 'fighting');
    const players = [multiplayer.playerName, ...fighting];
    // Un seul résultat par manche (la partie doit être en cours), et non
    // « un seul résultat par chanson » : une même chanson peut être
    // retirée au sort dans une bataille ultérieure.
    const roundOpen = game.gameState.startsWith('guessing');
    if (nextGameState === 'victory_normal' && roundOpen) {
      showVictory = true; trophies += NORMAL_VICTORY_BASE_POINTS;
      foundSongs[index] = { status: 'victory', winner: multiplayer.playerName, players };
    } else if (nextGameState.startsWith(DEFEAT_PREFIX) && roundOpen) {
      showVictory = true;
      // Le nom du gagnant peut contenir « _ » : tout ce qui suit le préfixe.
      foundSongs[index] = { status: 'defeat', winner: nextGameState.slice(DEFEAT_PREFIX.length), players };
    } else if (nextGameState === 'tie_normal' && roundOpen) {
      showVictory = true;
      foundSongs[index] = { status: 'tie', players };
    }
  }

  next = {
    ...next,
    game: patch(next.game, { foundSongs, inProgressSongs, trophies }),
    ui: patch(ui, { showVictory, showHardcorePrompt }),
  };

  if (mode === 'daily') {
    next = { ...next, daily: dailySongTransition(daily, nextGameState, game) };
    if (['victory_normal', 'victory_hardcore', 'abandonned_normal'].includes(nextGameState)) {
      next = { ...next, ui: patch(next.ui, { showVictory: true }) };
    }
  }
  return next;
}

// Points et score de la chanson du jour, calculés dans la transition.
function dailySongTransition(daily, gameState, game) {
  const today = daily.date;
  const entry = daily.scores[today];
  if (gameState === 'victory_normal' && !entry) {
    return {
      ...daily,
      totalPoints: daily.totalPoints + Math.max(0, 200 - game.guessList.length),
      scores: {
        ...daily.scores,
        [today]: { song: { nGuesses: game.guessList.length, status: 'victory_normal', title: game.song.title, artist: game.song.author } },
      },
    };
  }
  if (gameState === 'victory_hardcore' && entry?.song?.status === 'victory_normal') {
    // Le bonus va aussi dans le score enregistré du quiz déjà complété,
    // sinon historique et classement l'ignorent (review Copilot #13).
    const quiz = entry.quiz && Number.isFinite(entry.quiz.score)
      ? { ...entry.quiz, score: entry.quiz.score + 100 } : entry.quiz;
    return {
      ...daily,
      totalPoints: daily.totalPoints + 100,
      scores: { ...daily.scores, [today]: { ...entry, ...(quiz ? { quiz } : {}),
        song: { ...entry.song, status: 'victory_hardcore' } } },
    };
  }
  if (gameState === 'abandonned_normal' && entry?.song?.status !== 'abandonned') {
    return {
      ...daily,
      scores: {
        ...daily.scores,
        [today]: { ...entry, song: { nGuesses: '∞', status: 'abandonned', title: game.song.title, artist: game.song.author } },
      },
    };
  }
  return daily;
}

function maybeTie(state) {
  const { multiplayer, game } = state;
  if (!multiplayer.wantsTie || game.mode !== 'battle') return state;
  const fighting = Object.keys(multiplayer.otherPlayersInfo)
    .filter((p) => multiplayer.otherPlayersInfo[p]?.battleState === 'fighting');
  if (fighting.length && fighting.every((p) => multiplayer.otherPlayersInfo[p]?.wantsTie === true)) {
    return applyGameStateTransition(state, 'tie_normal');
  }
  return state;
}

export function appReducer(state, action) {
  switch (action.type) {
    case 'GAME_PATCH':
      return { ...state, game: patch(state.game, action.changes) };
    case 'UI_PATCH':
      return { ...state, ui: patch(state.ui, action.changes) };
    case 'MULTIPLAYER_PATCH':
      return maybeTie({ ...state, multiplayer: patch(state.multiplayer, action.changes) });
    case 'MODE_LOADED':
      // payload préparé par l'action creator (lecture localStorage hors reducer)
      return {
        ...state,
        game: patch(state.game, action.game),
        daily: patch(state.daily, action.daily || {}),
        ui: patch(state.ui, { sideBarLoading: false }),
      };
    case 'INDEX_SELECTED':
      return { ...state, game: patch(state.game, action.game) };
    case 'BATTLE_STARTED':
      // Nouvelle manche : partie remise à zéro même si la chanson tirée a
      // déjà été jouée (selectIndex ignorait le même index, ou rechargeait
      // un état de victoire persisté). round force rechargement et remontage.
      return { ...state, game: patch(state.game, {
        index: action.index, song: null, isReady: false, loadError: false,
        gameState: 'guessing_normal', guessList: [], pendingGuesses: [],
        guess: '', lastWord: '', myGuess: '', showAllSong: false, guessFeedback: {},
        round: (state.game.round || 0) + 1,
      }) };
    case 'PENDING_GUESSES_CONSUMED': {
      // Retire uniquement les tentatives traitées : une tentative arrivée
      // entre le rendu et l'effet de traitement reste dans la file.
      const pending = state.game.pendingGuesses || [];
      const consumed = action.words;
      const isPrefix = consumed.length <= pending.length && consumed.every((w, i) => pending[i] === w);
      if (!isPrefix) return state;
      return { ...state, game: patch(state.game, { pendingGuesses: pending.slice(consumed.length) }) };
    }
    case 'SONG_LOADED':
      return { ...state, game: patch(state.game, { song: action.song, isReady: true, loadError: false }) };
    case 'SONG_LOAD_FAILED':
      // L'échec est visible et réessayable (review Copilot #1) : on garde
      // la sélection pour que « Réessayer » relance la même chanson.
      return { ...state, game: patch(state.game, action.clearSelection
        ? { song: null, index: null, gameState: '', guessList: [], pendingGuesses: [], isReady: true, loadError: true }
        : { isReady: true, loadError: true }) };
    case 'GAME_STATE_CHANGED':
      return applyGameStateTransition(state, action.gameState);
    case 'GUESSES_ADDED': {
      const { game } = state;
      const fresh = [...new Set(action.words.filter((w) => w && !game.guessList.includes(w)))];
      const guessList = [...[...fresh].reverse(), ...game.guessList];
      // File des tentatives à traiter, dans l'ordre de soumission : chaque
      // token d'un envoi multi-mots est matché, pas seulement le dernier
      // (review Copilot #14). Non persistée : au rechargement, les anciennes
      // tentatives ne sont pas rejouées (review Copilot #8).
      const pendingGuesses = [...(game.pendingGuesses || []), ...fresh];
      const inProgressSongs = game.index !== null && !game.inProgressSongs.includes(game.index)
        ? [...game.inProgressSongs, game.index] : game.inProgressSongs;
      const last = action.words[action.words.length - 1] || game.guess;
      return { ...state, game: patch(game, {
        guessList, pendingGuesses, inProgressSongs,
        guess: last, lastWord: last,
        myGuess: action.mine ? last : game.myGuess,
      }) };
    }
    case 'REMOTE_GUESS': {
      const { game, multiplayer } = state;
      const isNew = !game.guessList.includes(action.word);
      const guessList = isNew ? [action.word, ...game.guessList] : game.guessList;
      return {
        ...state,
        game: patch(game, { guessList, guess: action.word,
          pendingGuesses: isNew ? [...(game.pendingGuesses || []), action.word] : (game.pendingGuesses || []) }),
        multiplayer: patch(multiplayer, { otherPlayersInfo: {
          ...multiplayer.otherPlayersInfo,
          ...(Object.hasOwn(multiplayer.otherPlayersInfo, action.sender)
            ? { [action.sender]: { ...multiplayer.otherPlayersInfo[action.sender], guess: action.word } } : {}),
        } }),
      };
    }
    case 'REMOTE_GUESS_LIST': {
      const fresh = action.words.filter((w) => !state.game.guessList.includes(w));
      if (!fresh.length) return state;
      // guessList reçu = plus récent d'abord ; la file de traitement veut
      // l'ordre chronologique de soumission.
      return { ...state, game: patch(state.game, {
        guessList: [...fresh, ...state.game.guessList],
        pendingGuesses: [...(state.game.pendingGuesses || []), ...[...fresh].reverse()],
        guess: fresh[0],
      }) };
    }
    case 'OTHER_PLAYER_FOUND_WORDS': {
      const info = state.multiplayer.otherPlayersInfo[action.sender];
      if (!info) return state;
      const merge = (section) => new Set([...(info.foundWords?.[section] || []), ...(action.foundWords[section] || [])]);
      return { ...state, multiplayer: patch(state.multiplayer, { otherPlayersInfo: {
        ...state.multiplayer.otherPlayersInfo,
        [action.sender]: { ...info, foundWords: { title: merge('title'), artist: merge('artist'), lyrics: merge('lyrics') } },
      } }) };
    }
    case 'DAILY_INDEX_RESOLVED':
      return {
        ...state,
        daily: patch(state.daily, { index: action.index, ...(action.resetView ? { view: 'song' } : {}) }),
        game: state.game.mode === 'daily' && state.game.index === null
          ? patch(state.game, { index: action.index, ...(action.game || {}) }) : state.game,
      };
    case 'DAILY_VIEW_CHANGED':
      return { ...state, daily: patch(state.daily, { view: action.view }) };
    case 'QUIZ_ANSWERED': {
      // Une seule source de vérité pour les points : le snapshot du quiz
      // ne restaure plus jamais de total, il ne fait qu'ajouter ses points ici.
      const totalPoints = state.daily.totalPoints + Math.max(0, action.points || 0);
      const daily = patch(state.daily, { totalPoints });
      if (action.completed) {
        const today = daily.date;
        daily.scores = { ...daily.scores, [today]: { ...daily.scores[today], quiz: { score: totalPoints } } };
      }
      return { ...state, daily };
    }
    case 'DAY_ROLLED_OVER': {
      // Nouvelle journée : la partie daily de la veille ne doit pas continuer
      // à recevoir points et résultats (review Copilot #12).
      const daily = patch(state.daily, {
        date: action.date, index: null, view: 'song', totalPoints: action.totalPoints || 0,
      });
      const game = state.game.mode === 'daily'
        ? patch(state.game, { index: null, song: null, gameState: 'guessing_normal',
            guessList: [], pendingGuesses: [], guess: '', lastWord: '',
            isReady: false, loadError: false, showAllSong: false })
        : state.game;
      return { ...state, daily, game };
    }
    default:
      return state;
  }
}
