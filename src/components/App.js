import React, { useCallback, useEffect, useMemo, useReducer, useRef, memo } from 'react';
import { Container, Grid, GridItem, Box, Text, useBreakpointValue } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { ref, update } from 'firebase/database';
import { database } from '../firebase';
import { getSong } from '../lyrics';
import { generateDateBasedIndex } from '../generate_quiz';
import { setLocalStorageItem, getLocalStorageItem } from '../hooks/useLocalStorage';
import { isValidRoomId, isValidPlayerName } from '../utils/validation';
import { appReducer, todayString } from '../state/appReducer';
import { createInitialState, loadModeSlice, loadSongSlice, persistState, cleanupObsoleteKeys } from '../state/persistence';
import useVoiceRecognition from '../hooks/useVoiceRecognition';
import useColors from '../hooks/useColors';
import LyricsComponent from './LyricsComponent';
import DailyQuiz from './DailyQuiz';
import Sidebar from './Sidebar';
import MobileSidebar from './MobileSidebar';
import Header from './Header';
import ControlBar from './ControlBar';
import FestiveModal from './FestiveModal';
import HardcorePromptModal from './HardcorePromptModal';
import InfoModal from './InfoModal';
import DBManager from './DBManager';
import FirebaseSignalingModal from './FirebaseSignalingModal';
import TieRequestDialog from './TieRequestDialog';

// App ne détient plus que le reducer racine (voir src/state/appReducer.js) :
// état regroupé par domaine, hydratation synchrone, persistance unique,
// transitions atomiques. Les seuls useEffect restants sont de vrais effets :
// démarrage (langue, index du jour, nettoyage), chargement de chanson,
// persistance, et synchronisation Firebase de la présence en bataille.
const App = () => {
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const isMobile = useBreakpointValue({ base: true, xl: false });
  const [state, rawDispatch] = useReducer(appReducer, undefined, createInitialState);
  const { game, daily, multiplayer, ui } = state;

  // Un seul ref « dernier état » pour les callbacks externes (PeerJS, voix),
  // au lieu de six refs miroirs synchronisés par six effets.
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  // Dispatch synchrone vis-à-vis du ref : des appels enchaînés
  // (setGameMode puis setIndex) voient l'état à jour, comme avant.
  const dispatch = useCallback((action) => {
    stateRef.current = appReducer(stateRef.current, action);
    rawDispatch(action);
  }, []);
  const songRequestRef = useRef(0);

  // Adaptateurs stables pour les composants enfants (mêmes noms qu'avant,
  // y compris les mises à jour fonctionnelles là où elles étaient utilisées).
  const adapters = useMemo(() => {
    const patch = (type, key) => (value) => dispatch({
      type,
      changes: { [key]: typeof value === 'function' ? value(stateRef.current[type === 'GAME_PATCH' ? 'game' : type === 'UI_PATCH' ? 'ui' : 'multiplayer'][key]) : value },
    });
    return {
      setIndex: (index) => {
        const { game: g } = stateRef.current;
        if (index === g.index && g.song) return;
        dispatch({ type: 'INDEX_SELECTED', game: { index, ...loadSongSlice(g.mode, index) } });
      },
      setGameMode: (mode) => {
        if (mode === stateRef.current.game.mode) return;
        dispatch({ type: 'MODE_LOADED', game: loadModeSlice(mode, stateRef.current.daily.index) });
      },
      setGameState: (gameState) => dispatch({ type: 'GAME_STATE_CHANGED', gameState }),
      setGuess: patch('GAME_PATCH', 'guess'),
      setGuessFeedback: patch('GAME_PATCH', 'guessFeedback'),
      setIsReady: patch('GAME_PATCH', 'isReady'),
      setTrophies: patch('GAME_PATCH', 'trophies'),
      setDailySongOrQuiz: (view) => dispatch({ type: 'DAILY_VIEW_CHANGED', view }),
      setSideBarLoading: patch('UI_PATCH', 'sideBarLoading'),
      setAutoplay: patch('UI_PATCH', 'autoplay'),
      setShowHardcorePrompt: patch('UI_PATCH', 'showHardcorePrompt'),
      setInputWord: patch('UI_PATCH', 'inputWord'),
      setOtherPlayersInfo: patch('MULTIPLAYER_PATCH', 'otherPlayersInfo'),
      setRoomPlayers: patch('MULTIPLAYER_PATCH', 'roomPlayers'),
      setPlayerName: patch('MULTIPLAYER_PATCH', 'playerName'),
      setRoomId: patch('MULTIPLAYER_PATCH', 'roomId'),
      setIsConnected: patch('MULTIPLAYER_PATCH', 'isConnected'),
      setRtcModalOpen: patch('MULTIPLAYER_PATCH', 'rtcModalOpen'),
      setBattleState: patch('MULTIPLAYER_PATCH', 'battleState'),
      setBattleStartTime: patch('MULTIPLAYER_PATCH', 'battleStartTime'),
      setFightIndex: patch('MULTIPLAYER_PATCH', 'fightIndex'),
      setWantsTie: patch('MULTIPLAYER_PATCH', 'wantsTie'),
      setSelectedImage: patch('MULTIPLAYER_PATCH', 'selectedImage'),
    };
  }, [dispatch]);

  // Démarrage : langue, nettoyage des clés obsolètes, index du jour si absent.
  useEffect(() => {
    const storedLanguage = getLocalStorageItem('paroldle_language');
    if (storedLanguage === 'fr' || storedLanguage === 'en') {
      i18n.changeLanguage(storedLanguage);
    } else {
      const userLang = navigator.language || navigator.userLanguage || 'fr';
      i18n.changeLanguage(userLang.startsWith('fr') ? 'fr' : 'en');
    }
    cleanupObsoleteKeys(stateRef.current.daily.index);
    if (stateRef.current.daily.index !== null) return undefined;
    let cancelled = false;
    generateDateBasedIndex()
      .then((index) => {
        if (cancelled) return;
        setLocalStorageItem(`paroldle_daily_index_${todayString()}`, index);
        dispatch({ type: 'DAILY_INDEX_RESOLVED', index, resetView: true, game: loadSongSlice('daily', index) });
      })
      .catch((error) => console.error('Error generating daily index', error));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n]);

  // Persistance unique (clés historiques, voir src/state/persistence.js).
  useEffect(() => { persistState(state); }, [game, daily, ui.autoplay]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chargement de la chanson sélectionnée.
  useEffect(() => {
    if (game.index === null || !game.mode) return undefined;
    const requestId = ++songRequestRef.current;
    getSong(game.index)
      .then((data) => {
        if (songRequestRef.current !== requestId) return;
        if (data) dispatch({ type: 'SONG_LOADED', song: data });
        else dispatch({ type: 'SONG_LOAD_FAILED', clearSelection: true });
      })
      .catch((error) => {
        if (songRequestRef.current !== requestId) return;
        console.error('Error loading song', error);
        dispatch({ type: 'SONG_LOAD_FAILED' });
      });
    return undefined;
  }, [game.index, game.mode]);

  // Présence bataille dans Firebase (vrai effet externe).
  useEffect(() => {
    const { isConnected, roomId, playerName, battleState, wantsTie } = multiplayer;
    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName)) {
      update(ref(database, `rooms/${roomId}/players/${playerName}`), { battleState, wantsTie })
        .catch((error) => console.error('Error updating battle presence', error));
    }
  }, [multiplayer.isConnected, multiplayer.roomId, multiplayer.playerName, multiplayer.battleState, multiplayer.wantsTie]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitWords = useCallback((words, { mine = false, broadcast = false } = {}) => {
    const { game: g, multiplayer: m } = stateRef.current;
    const fresh = words.filter((w) => w && w !== g.guess);
    if (!fresh.length || !g.gameState.startsWith('guessing')) return;
    dispatch({ type: 'GUESSES_ADDED', words: fresh, mine });
    if (broadcast && m.isConnected && g.mode !== 'battle' && m.sendToPlayers) {
      fresh.forEach((word) => m.sendToPlayers(JSON.stringify({ guess: word, index: g.index })));
    }
  }, []);

  const handleVoiceGuess = useCallback((voiceWord) => {
    const trimmed = voiceWord.trim();
    if (trimmed) submitWords([trimmed]);
  }, [submitWords, dispatch]);

  const { isListening, toggleListening } = useVoiceRecognition({
    onResult: handleVoiceGuess,
    lang: game.song ? (game.song.lang === 'french' ? 'fr-FR' : 'en-US') : 'fr-FR',
  });

  const handleClickEnter = useCallback(() => {
    const trimmed = stateRef.current.ui.inputWord.trim();
    if (trimmed) {
      // Découpage sur tout espace, ponctuation de bord retirée :
      // « bonjour, » doit matcher « bonjour ».
      const parts = trimmed.split(/\s+/)
        .map((part) => part.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
        .filter(Boolean);
      submitWords(parts, { mine: true, broadcast: true });
    }
    dispatch({ type: 'UI_PATCH', changes: { inputWord: '' } });
  }, [submitWords]);

  const handleClickShowSong = useCallback(() => {
    const { game: g } = stateRef.current;
    if (!g.gameState.startsWith('guessing')) {
      dispatch({ type: 'GAME_PATCH', changes: { showAllSong: !g.showAllSong } });
    }
  }, []);

  const handleAbandon = useCallback(() => {
    const { gameState } = stateRef.current.game;
    if (gameState === 'guessing_normal') adapters.setGameState('abandonned_normal');
    else if (gameState === 'guessing_hardcore') adapters.setGameState('abandonned_hardcore');
  }, [adapters]);

  const handleRtcConnected = useCallback((sendFn) => {
    dispatch({ type: 'MULTIPLAYER_PATCH', changes: { sendToPlayers: sendFn } });
  }, [dispatch]);

  const handleRtcDisconnected = useCallback(() => {
    dispatch({ type: 'MULTIPLAYER_PATCH', changes: { sendToPlayers: null, otherPlayersInfo: {} } });
  }, []);

  const sendToBattlePlayers = useCallback((data) => {
    Object.values(stateRef.current.multiplayer.otherPlayersInfo).forEach((info) => {
      if ((info.battleState === 'ready' || info.battleState === 'fighting') && info.sendFunc) {
        info.sendFunc(data);
      }
    });
  }, []);

  const handleSendGuessList = useCallback((player) => {
    const { game: g, multiplayer: m } = stateRef.current;
    if (m.otherPlayersInfo[player]?.sendFunc) {
      m.otherPlayersInfo[player].sendFunc(JSON.stringify({ guessList: g.guessList, index: g.index }));
    }
  }, []);

  const handleRtcMessage = useCallback((data) => {
    const { game: g, multiplayer: m } = stateRef.current;
    if (!m.isConnected || !data || data.type !== 'game_data') return;
    // L'émetteur est dérivé de la connexion PeerJS par le modal de
    // signalisation (data.sender), jamais du contenu du message.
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

    if (jsonData.songIndex !== undefined && jsonData.startTime) {
      const songIndex = Number(jsonData.songIndex);
      const startTime = Number(jsonData.startTime);
      if (Number.isFinite(songIndex) && Number.isFinite(startTime) &&
          Math.abs(startTime - Date.now()) < 5 * 60 * 1000) {
        dispatch({ type: 'MULTIPLAYER_PATCH', changes: { fightIndex: songIndex, battleStartTime: startTime } });
      }
    } else if (jsonData.songResult === 'victory' && ['fighting', 'ready'].includes(m.battleState)) {
      adapters.setGameState(`defeat_normal_${sender}`);
    } else if (jsonData.wantsTie === true && !m.wantsTie) {
      dispatch({ type: 'MULTIPLAYER_PATCH', changes: { tieRequestOpen: true } });
    } else if (jsonData.foundWords && typeof jsonData.foundWords === 'object' &&
               isBoundedStringArray(jsonData.foundWords.title || [], 100, 100) &&
               isBoundedStringArray(jsonData.foundWords.artist || [], 100, 100) &&
               isBoundedStringArray(jsonData.foundWords.lyrics || [], 1000, 100)) {
      dispatch({ type: 'OTHER_PLAYER_FOUND_WORDS', sender, foundWords: jsonData.foundWords });
    } else if (typeof jsonData.guess === 'string' && jsonData.guess.length <= 100) {
      if (jsonData.index === g.index && g.mode !== 'battle') {
        dispatch({ type: 'REMOTE_GUESS', sender, word: jsonData.guess });
      }
    } else if (isBoundedStringArray(jsonData.guessList, 1000, 100) && jsonData.index === g.index) {
      dispatch({ type: 'REMOTE_GUESS_LIST', words: jsonData.guessList });
    }
  }, [adapters]);

  const sidebarProps = {
    index: game.index, guessList: game.guessList, foundSongs: game.foundSongs,
    trophies: game.trophies, gameMode: game.mode, sideBarLoading: ui.sideBarLoading,
    inProgressSongs: game.inProgressSongs, isConnected: multiplayer.isConnected,
    roomPlayers: multiplayer.roomPlayers, otherPlayersInfo: multiplayer.otherPlayersInfo,
    playerName: multiplayer.playerName, sendGuessListCallback: handleSendGuessList,
    battleState: multiplayer.battleState, guess: game.myGuess, myGuess: game.myGuess,
    battleStartTime: multiplayer.battleStartTime, fightIndex: multiplayer.fightIndex,
    gameState: game.gameState, roomId: multiplayer.roomId,
    selectedImage: multiplayer.selectedImage, dailyIndex: daily.index,
    dailyScores: daily.scores, dailyTotalPoints: daily.totalPoints,
    ...adapters,
  };

  const inQuiz = game.mode === 'daily' && daily.view === 'quiz';

  return (
    <>
      <TieRequestDialog
        isOpen={multiplayer.tieRequestOpen}
        onClose={() => dispatch({ type: 'MULTIPLAYER_PATCH', changes: { tieRequestOpen: false } })}
        onAccept={() => dispatch({ type: 'MULTIPLAYER_PATCH', changes: { wantsTie: true, tieRequestOpen: false } })}
      />
      <FirebaseSignalingModal
        isOpen={multiplayer.rtcModalOpen}
        onClose={() => adapters.setRtcModalOpen(false)}
        onConnected={handleRtcConnected}
        onDisconnected={handleRtcDisconnected}
        onMessage={handleRtcMessage}
        roomPlayers={multiplayer.roomPlayers}
        setRoomPlayers={adapters.setRoomPlayers}
        playerName={multiplayer.playerName}
        setPlayerName={adapters.setPlayerName}
        setOtherPlayersInfo={adapters.setOtherPlayersInfo}
        song={game.song}
        gameMode={game.mode}
        isConnected={multiplayer.isConnected}
        setIsConnected={adapters.setIsConnected}
        roomId={multiplayer.roomId}
        setRoomId={adapters.setRoomId}
        selectedImage={multiplayer.selectedImage}
        setSelectedImage={adapters.setSelectedImage}
      />
      <FestiveModal
        isOpen={ui.showVictory}
        onClose={() => dispatch({ type: 'UI_PATCH', changes: { showVictory: false } })}
        state={game.gameState}
      />
      <HardcorePromptModal
        isOpen={ui.showHardcorePrompt}
        onConfirm={() => {
          adapters.setGameState('guessing_hardcore');
          adapters.setShowHardcorePrompt(false);
        }}
        onDecline={() => adapters.setShowHardcorePrompt(false)}
      />
      <InfoModal
        isOpen={ui.showInfoModal}
        onClose={() => dispatch({ type: 'UI_PATCH', changes: { showInfoModal: false } })}
        autoplay={ui.autoplay}
        setAutoplay={adapters.setAutoplay}
      />
      {isMobile && <MobileSidebar {...sidebarProps} isMobile />}
      <Container maxW="full" bg={colors.background} centerContent p={isMobile ? 2 : 10} minH="100vh">
        <Grid templateColumns={isMobile ? '1fr' : 'repeat(12, 1fr)'} gap={isMobile ? 2 : 4} w="100%">
          {!isMobile && (
            <GridItem colSpan={4}>
              <Sidebar {...sidebarProps} isMobile={false} />
            </GridItem>
          )}
          <GridItem colSpan={isMobile ? 12 : 8}>
            <Box bg={colors.primary} p={isMobile ? 2 : 4} borderRadius="3xl" shadow="xl"
              h="100%" minH={isMobile ? '400px' : '600px'}>
              <Header
                onInfoClick={() => dispatch({ type: 'UI_PATCH', changes: { showInfoModal: true } })}
                trophies={game.trophies}
                setAutoplay={adapters.setAutoplay}
                autoplay={ui.autoplay}
              />
              {!inQuiz && (
                <ControlBar
                  isListening={isListening} toggleListening={toggleListening}
                  inputWord={ui.inputWord} setInputWord={adapters.setInputWord}
                  handleClickEnter={handleClickEnter} lastWord={game.lastWord}
                  guessList={game.guessList} guessFeedback={game.guessFeedback}
                  gameState={game.gameState} gameMode={game.mode}
                  showAllSong={game.showAllSong} handleClickShowSong={handleClickShowSong}
                  handleAbandon={handleAbandon} showHardcorePrompt={ui.showHardcorePrompt}
                  setShowHardcorePrompt={adapters.setShowHardcorePrompt}
                  isMobile={isMobile}
                />
              )}
              <Box bg={colors.lyricsBg} p={isMobile ? 2 : 4} borderRadius="md"
                boxShadow="inset 4px 4px 8px rgba(0,0,0,0.3), inset -4px -4px 8px rgba(255,255,255,0.7)"
                mt={inQuiz ? 20 : 0} fontSize={isMobile ? 'sm' : 'md'}>
                {inQuiz ? (
                  <DailyQuiz
                    songId={daily.index}
                    dailyScores={daily.scores}
                    totalPoints={daily.totalPoints}
                    onQuizAnswer={(points, completed) => dispatch({ type: 'QUIZ_ANSWERED', points, completed })}
                  />
                ) : (
                  <LyricsComponent
                    key={`${game.mode}-${game.index}`}
                    song={game.song} index={game.index} gameState={game.gameState}
                    gameMode={game.mode} setGameState={adapters.setGameState}
                    guess={game.guess} setGuess={adapters.setGuess}
                    showAllSong={game.showAllSong} setGuessFeedback={adapters.setGuessFeedback}
                    isReady={game.isReady} setIsReady={adapters.setIsReady}
                    autoplay={ui.autoplay} trophies={game.trophies} setTrophies={adapters.setTrophies}
                    sendToBattlePlayers={sendToBattlePlayers}
                    otherPlayersInfo={multiplayer.otherPlayersInfo}
                    battleState={multiplayer.battleState}
                  />
                )}
              </Box>
            </Box>
          </GridItem>
        </Grid>
        <Box mt={4}><DBManager /></Box>
        <footer>
          <Text textAlign="center" mt={4} color="white" mb={5} fontSize={isMobile ? 'xs' : 'sm'}>
            © 2024 Paroldle. {t('Made with ❤️ for Charline')}
          </Text>
        </footer>
      </Container>
    </>
  );
};

export default memo(App);
