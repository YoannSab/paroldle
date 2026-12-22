import seedrandom from 'seedrandom';
import generateQuiz, { getRandomYears, shuffleArray } from './generate_quiz';
import { stringToList, matchWord, isAlphanumeric } from './lyricsUtils';
import { isValidRoomId, isValidPlayerName } from './utils/validation';
import { appReducer } from './state/appReducer';
import { loadModeSlice } from './state/persistence';
import { claimPlayerNode, releaseOwnNode, updateOwnNode } from './utils/presence';
import { resources } from './i18n';
import { isValidFoundWords } from './state/AppStateContext';
import { computeDailyStats } from './utils/dailyStats';
import { finalWordsFromResults } from './hooks/useVoiceRecognition';

describe('getRandomYears', () => {
  const currentYear = new Date().getFullYear();

  test('termine pour une chanson de l’année courante', () => {
    const years = getRandomYears(currentYear, 5, seedrandom('test'));
    expect(years).toHaveLength(5);
    expect(new Set(years).size).toBe(5);
    expect(years).toContain(currentYear);
    years.forEach((y) => expect(Number.isFinite(y)).toBe(true));
  });

  test('termine pour l’année précédente', () => {
    const years = getRandomYears(currentYear - 1, 5, seedrandom('test'));
    expect(years).toHaveLength(5);
    expect(new Set(years).size).toBe(5);
    expect(years).toContain(currentYear - 1);
  });

  test('accepte une année en chaîne et la normalise en nombre', () => {
    const years = getRandomYears('1999', 5, seedrandom('test'));
    expect(years).toContain(1999);
    years.forEach((y) => expect(typeof y).toBe('number'));
  });

  test('retourne un tableau vide pour une année invalide', () => {
    expect(getRandomYears(undefined, 5)).toEqual([]);
    expect(getRandomYears('pas une année', 5)).toEqual([]);
    expect(getRandomYears(NaN, 5)).toEqual([]);
  });
});

describe('shuffleArray', () => {
  test('est déterministe avec un générateur seedé et ne mute pas l’entrée', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = shuffleArray(input, seedrandom('graine'));
    const b = shuffleArray(input, seedrandom('graine'));
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('generateQuiz', () => {
  const songs = {
    42: { title: 'Titre', author: 'Artiste', album: 'Album', year: '2020' },
  };
  const artists = {
    Artiste: {
      type: 'Person',
      birth_date: '1980',
      country: 'FR',
      albums: [
        { title: 'Album', image: 'album.png' },
        { title: 'Autre', image: 'autre.png' },
      ],
      top_tracks: ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'],
      similar_artists: ['Voisin1', 'Voisin2'],
    },
    Voisin1: { top_tracks: ['A1', 'A2', 'A3'] },
    Voisin2: { top_tracks: ['B1', 'B2', 'B3'] },
  };

  beforeEach(() => {
    global.fetch = jest.fn((url) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(url.includes('artists') ? artists : songs),
    }));
  });

  afterEach(() => {
    delete global.fetch;
  });

  test('est déterministe pour une même chanson le même jour', async () => {
    const first = await generateQuiz('42');
    const second = await generateQuiz('42');
    expect(second).toEqual(first);
  });

  test('normalise l’année de sortie en nombre, comme les options', async () => {
    const { quiz } = await generateQuiz('42');
    const yearQuestion = quiz.questions.find((q) => q.type === 'year');
    expect(typeof yearQuestion.correctAnswer).toBe('number');
    expect(yearQuestion.correctAnswer).toBe(2020);
    expect(yearQuestion.options).toContain(2020);
    yearQuestion.options.forEach((y) => expect(typeof y).toBe('number'));
  });

  test('rejette proprement une chanson inconnue', async () => {
    await expect(generateQuiz('inconnue')).rejects.toThrow();
  });
});

describe('stringToList / matchWord', () => {
  test('tokenise le français avec apostrophes', () => {
    expect(stringToList("l'amour toujours", 'french')).toEqual(["l'", 'amour', 'toujours', '\n']);
  });

  test('normalise l’apostrophe typographique', () => {
    expect(stringToList('l’amour', 'french')).toEqual(["l'", 'amour', '\n']);
    expect(matchWord('l’amour', "l'amour", 'french').match).toBe(true);
  });

  test('tokenise les contractions anglaises', () => {
    expect(stringToList("don't stop", 'english')).toEqual(["don't", 'stop', '\n']);
  });

  test('matchWord ignore les accents et la casse', () => {
    expect(matchWord('ete', 'Été', 'french').match).toBe(true);
    expect(matchWord('bonjour', 'bonsoir', 'french').match).toBe(false);
  });

  test('isAlphanumeric', () => {
    expect(isAlphanumeric('mot')).toBe(true);
    expect(isAlphanumeric(',')).toBe(false);
  });
});

describe('validation des identifiants Firebase', () => {
  test('roomId', () => {
    expect(isValidRoomId('salle-1_2')).toBe(true);
    expect(isValidRoomId('../autre')).toBe(false);
    expect(isValidRoomId('a/b')).toBe(false);
    expect(isValidRoomId('')).toBe(false);
    expect(isValidRoomId('x'.repeat(33))).toBe(false);
  });

  test('playerName', () => {
    expect(isValidPlayerName('Yoann')).toBe(true);
    expect(isValidPlayerName('a/b')).toBe(false);
    expect(isValidPlayerName('../admin')).toBe(false);
    expect(isValidPlayerName('nom.avec.point')).toBe(false);
    expect(isValidPlayerName('')).toBe(false);
    expect(isValidPlayerName('x'.repeat(31))).toBe(false);
  });
});

describe('i18n', () => {
  // Les ressources sont imbriquées par domaine : on aplatit en clés pointées.
  const flattenKeys = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' ? flattenKeys(value, path) : [path];
  });

  test('parité des clés FR / EN, clés sémantiques (jamais de phrases)', () => {
    const frKeys = flattenKeys(resources.fr.translation).sort();
    const enKeys = flattenKeys(resources.en.translation).sort();
    expect(frKeys).toEqual(enKeys);
    for (const key of frKeys) {
      expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$/);
    }
  });
});

describe('appReducer — Daily (régression : points du jour qui disparaissent)', () => {
  const baseState = (overrides = {}) => ({
    game: {
      mode: 'daily', index: 7, song: { title: 'Titre', author: 'Artiste' },
      gameState: 'guessing_normal', guessList: Array(30).fill('mot'),
      foundSongs: {}, inProgressSongs: [], trophies: 0, ...overrides.game,
    },
    daily: { date: '2026-12-13', index: 7, scores: {}, view: 'song', totalPoints: 0, ...overrides.daily },
    multiplayer: { otherPlayersInfo: {}, playerName: 'Yoann', wantsTie: false, ...overrides.multiplayer },
    ui: { showVictory: false, showHardcorePrompt: false, ...overrides.ui },
  });

  test('SONG_WON via GAME_STATE_CHANGED : points calculés dans la transition', () => {
    const next = appReducer(baseState(), { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    expect(next.daily.totalPoints).toBe(170); // 200 - 30 mots
    expect(next.daily.scores['2026-12-13'].song).toMatchObject({ nGuesses: 30, status: 'victory_normal' });
    expect(next.ui.showVictory).toBe(true);
  });

  test('le quiz ne peut plus écraser le total : il ne fait qu’ajouter', () => {
    let state = appReducer(baseState(), { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    state = appReducer(state, { type: 'QUIZ_ANSWERED', points: 80, completed: false });
    expect(state.daily.totalPoints).toBe(250);
    state = appReducer(state, { type: 'QUIZ_ANSWERED', points: 0, completed: true });
    expect(state.daily.totalPoints).toBe(250);
    expect(state.daily.scores['2026-12-13'].quiz.score).toBe(250);
    // Points négatifs ignorés, jamais de recul du total.
    state = appReducer(state, { type: 'QUIZ_ANSWERED', points: -50, completed: false });
    expect(state.daily.totalPoints).toBe(250);
  });

  test('hardcore après victoire normale : +100, une seule fois', () => {
    let state = appReducer(baseState(), { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    state = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'guessing_hardcore' });
    state = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'victory_hardcore' });
    expect(state.daily.totalPoints).toBe(270);
    expect(state.daily.scores['2026-12-13'].song.status).toBe('victory_hardcore');
  });

  test('abandon : score enregistré sans points, quiz débloqué (entrée du jour)', () => {
    const next = appReducer(baseState(), { type: 'GAME_STATE_CHANGED', gameState: 'abandonned_normal' });
    expect(next.daily.totalPoints).toBe(0);
    expect(next.daily.scores['2026-12-13'].song.status).toBe('abandonned');
  });

  test('DAY_ROLLED_OVER réinitialise le jour sans toucher à l’historique', () => {
    const state = baseState({ daily: { totalPoints: 400, scores: { '2026-12-13': { quiz: { score: 400 } } } } });
    const next = appReducer(state, { type: 'DAY_ROLLED_OVER', date: '2026-12-14' });
    expect(next.daily).toMatchObject({ date: '2026-12-14', totalPoints: 0, view: 'song', index: null });
    expect(next.daily.scores['2026-12-13'].quiz.score).toBe(400);
  });

  test('victoire classic atomique : foundSongs + trophées + prompt hardcore', () => {
    const state = baseState({ game: { mode: 'classic' } });
    const next = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    expect(next.game.foundSongs[7]).toBe('normal');
    expect(next.game.trophies).toBeGreaterThan(0);
    expect(next.ui.showHardcorePrompt).toBe(true);
    // Rejouer la même transition ne double pas les trophées.
    const again = appReducer(
      { ...next, game: { ...next.game, gameState: 'guessing_normal' } },
      { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' }
    );
    expect(again.game.trophies).toBe(next.game.trophies);
  });

  test('GUESSES_ADDED déduplique et marque la chanson en cours', () => {
    const state = baseState({ game: { guessList: ['déjà'] } });
    const next = appReducer(state, { type: 'GUESSES_ADDED', words: ['nouveau', 'déjà'], mine: true });
    expect(next.game.guessList).toEqual(['nouveau', 'déjà']);
    expect(next.game.inProgressSongs).toContain(7);
    expect(next.game.guess).toBe('déjà');
  });
});


describe('review Copilot PR #6 — correctifs', () => {
  const baseState = (overrides = {}) => ({
    game: {
      mode: 'daily', index: 7, song: { title: 'Titre', author: 'Artiste' },
      gameState: 'guessing_normal', guessList: [], pendingGuesses: [],
      foundSongs: {}, inProgressSongs: [], trophies: 0, ...overrides.game,
    },
    daily: { date: '2026-12-13', index: 7, scores: {}, view: 'song', totalPoints: 0, ...overrides.daily },
    multiplayer: { otherPlayersInfo: {}, playerName: 'Yoann', wantsTie: false, ...overrides.multiplayer },
    ui: { showVictory: false, showHardcorePrompt: false, ...overrides.ui },
  });

  test('#14 multi-mots : chaque token entre dans la file de traitement, dans l’ordre', () => {
    const next = appReducer(baseState(), { type: 'GUESSES_ADDED', words: ['shake', 'it', 'off', 'it'], mine: true });
    expect(next.game.pendingGuesses).toEqual(['shake', 'it', 'off']);
    expect(next.game.guessList).toEqual(['off', 'it', 'shake']);
    const remote = appReducer(baseState(), { type: 'REMOTE_GUESS_LIST', words: ['off', 'it', 'shake'] });
    expect(remote.game.pendingGuesses).toEqual(['shake', 'it', 'off']);
  });

  test('#13 bonus hardcore aussi dans le score enregistré du quiz complété', () => {
    let state = appReducer(baseState(), { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    state = appReducer(state, { type: 'QUIZ_ANSWERED', points: 50, completed: true });
    const before = state.daily.scores['2026-12-13'].quiz.score;
    state = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'guessing_hardcore' });
    state = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'victory_hardcore' });
    expect(state.daily.scores['2026-12-13'].quiz.score).toBe(before + 100);
  });

  test('#12 bascule de jour : la partie daily de la veille est réinitialisée', () => {
    const state = baseState({ game: { guessList: ['mot'], pendingGuesses: ['mot'] } });
    const next = appReducer(state, { type: 'DAY_ROLLED_OVER', date: '2026-12-14' });
    expect(next.daily.date).toBe('2026-12-14');
    expect(next.game).toMatchObject({ index: null, song: null, guessList: [], pendingGuesses: [] });
  });

  test('#1 échec de chargement visible, sélection conservée pour réessayer', () => {
    const next = appReducer(baseState(), { type: 'SONG_LOAD_FAILED' });
    expect(next.game.loadError).toBe(true);
    expect(next.game.index).toBe(7);
    const loaded = appReducer(next, { type: 'SONG_LOADED', song: { title: 'T', author: 'A' } });
    expect(loaded.game.loadError).toBe(false);
  });

  test('#11 foundWords : indices numériques acceptés, chaînes et abus rejetés', () => {
    expect(isValidFoundWords({ title: [0, 2], artist: [], lyrics: [1, 5, 9] })).toBe(true);
    expect(isValidFoundWords({ title: ['mot'], artist: [], lyrics: [] })).toBe(false);
    expect(isValidFoundWords({ title: [-1], artist: [], lyrics: [] })).toBe(false);
    expect(isValidFoundWords({ title: [1.5], artist: [], lyrics: [] })).toBe(false);
    expect(isValidFoundWords({ lyrics: Array(1001).fill(0) })).toBe(false);
    expect(isValidFoundWords(null)).toBe(false);
  });

  test('#9 dates invalides importées ignorées par les statistiques', () => {
    const stats = computeDailyStats({
      'not-a-date': { quiz: { score: 999 } },
      '2026-02-30': { quiz: { score: 999 } },
      '2026-12-12': { song: { nGuesses: 10 }, quiz: { score: 100 } },
      '2026-12-13': { song: { nGuesses: 20 }, quiz: { score: 200 } },
    });
    expect(stats.totalDays).toBe(2);
    expect(stats.maxStreak).toBe(2);
    expect(stats.maxScore).toBe(200);
  });

  test('#10 voix : correction finalisée sans mot en plus soumise une fois', () => {
    const sent = new Set();
    const interim = [{ isFinal: false, 0: { transcript: 'rain' } }];
    expect(finalWordsFromResults(interim, 0, sent, 'en-US')).toEqual([]);
    const corrected = [{ isFinal: true, 0: { transcript: 'brain' } }];
    expect(finalWordsFromResults(corrected, 0, sent, 'en-US')).toEqual(['brain']);
    expect(finalWordsFromResults(corrected, 0, sent, 'en-US')).toEqual([]);
  });
});

describe('revue PR #6 — second passage', () => {
  const battleState = (overrides = {}) => ({
    game: {
      mode: 'battle', index: 12, song: { title: 'T', author: 'A' }, round: 0,
      gameState: 'guessing_normal', guessList: ['mot'], pendingGuesses: [],
      foundSongs: {}, inProgressSongs: [], trophies: 0, ...overrides.game,
    },
    daily: { date: '2026-12-13', index: 7, scores: {}, view: 'song', totalPoints: 0 },
    multiplayer: {
      playerName: 'Yoann', wantsTie: false,
      otherPlayersInfo: { jean_luc: { battleState: 'fighting' }, partiel: {} },
      ...overrides.multiplayer,
    },
    ui: { showVictory: false, showHardcorePrompt: false },
  });

  test('défaite : nom du gagnant avec « _ » conservé, joueur sans info ignoré', () => {
    const next = appReducer(battleState(), { type: 'GAME_STATE_CHANGED', gameState: 'defeat_normal_jean_luc' });
    expect(next.game.foundSongs[12]).toMatchObject({ status: 'defeat', winner: 'jean_luc', players: ['Yoann', 'jean_luc'] });
  });

  test('bataille rejouée sur la même chanson : manche neuve et nouveau résultat', () => {
    let state = appReducer(battleState(), { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    const trophiesAfterFirst = state.game.trophies;
    state = appReducer(state, { type: 'BATTLE_STARTED', index: 12 });
    expect(state.game).toMatchObject({ index: 12, song: null, gameState: 'guessing_normal', guessList: [], round: 1 });
    state = appReducer(state, { type: 'SONG_LOADED', song: { title: 'T', author: 'A' } });
    state = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'defeat_normal_jean_luc' });
    expect(state.game.foundSongs[12].status).toBe('defeat');
    expect(state.game.trophies).toBe(trophiesAfterFirst);
    // Un seul résultat par manche : une victoire tardive est ignorée.
    const late = appReducer(state, { type: 'GAME_STATE_CHANGED', gameState: 'victory_normal' });
    expect(late.game.foundSongs[12].status).toBe('defeat');
    expect(late.game.trophies).toBe(trophiesAfterFirst);
  });

  test('file de tentatives : seules les tentatives traitées sont retirées', () => {
    let state = battleState({ game: { pendingGuesses: ['a', 'b'] } });
    state = appReducer(state, { type: 'REMOTE_GUESS', sender: 'jean_luc', word: 'c' });
    state = appReducer(state, { type: 'PENDING_GUESSES_CONSUMED', words: ['a', 'b'] });
    expect(state.game.pendingGuesses).toEqual(['c']);
    // File remplacée entre-temps (changement de chanson) : rien n'est retiré.
    const reset = appReducer(state, { type: 'PENDING_GUESSES_CONSUMED', words: ['x'] });
    expect(reset.game.pendingGuesses).toEqual(['c']);
  });

  test('changement de mode : aucune donnée de partie ne fuit du mode précédent', () => {
    localStorage.clear();
    localStorage.setItem('paroldle_battle_inProgressSongs', '[]');
    const battle = loadModeSlice('battle', 7);
    expect(battle).toMatchObject({ guessList: [], pendingGuesses: [], inProgressSongs: [], loadError: false, index: null });
    const daily = loadModeSlice('daily', 7);
    expect(daily).toMatchObject({ inProgressSongs: [], loadError: false, index: 7 });
    localStorage.clear();
  });

  test('présence : réservation atomique liée au clientId', () => {
    const data = { name: 'Yoann', clientId: 'moi', peerId: 'p2' };
    expect(claimPlayerNode('moi', data)(null)).toEqual(data);
    expect(claimPlayerNode('moi', data)({ clientId: 'moi', peerId: 'p1', battleState: 'ready' }))
      .toEqual({ ...data, battleState: 'ready' });
    expect(claimPlayerNode('moi', data)({ clientId: 'autre', peerId: 'p9' })).toBeUndefined();
    expect(claimPlayerNode('moi', data)({ peerId: 'ancien' })).toBeUndefined();
    expect(releaseOwnNode('moi')({ clientId: 'autre' })).toBeUndefined();
    expect(releaseOwnNode('moi')({ clientId: 'moi' })).toBeNull();
    // Jamais de nœud partiel recréé, jamais le nœud d'un autre modifié.
    expect(updateOwnNode('moi', { battleState: 'ready' })(null)).toBeUndefined();
    expect(updateOwnNode('moi', { battleState: 'ready' })({ clientId: 'autre' })).toBeUndefined();
    expect(updateOwnNode('moi', { battleState: 'ready' })({ clientId: 'moi', name: 'Yoann' }))
      .toEqual({ clientId: 'moi', name: 'Yoann', battleState: 'ready' });
  });

  test('index du jour numérique (comparé strictement en multijoueur)', async () => {
    global.fetch = jest.fn((url) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(url.includes('artists')
        ? { Artiste: {} }
        : { 351: { title: 'T', author: 'Artiste' } }),
    }));
    let freshGenerateDateBasedIndex;
    // Module isolé : les catalogues sont mis en cache par les tests précédents.
    jest.isolateModules(() => {
      freshGenerateDateBasedIndex = require('./generate_quiz').generateDateBasedIndex;
    });
    const index = await freshGenerateDateBasedIndex();
    expect(index).toBe(351);
    delete global.fetch;
  });
});
