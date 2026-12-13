import React, { useCallback, useEffect, useRef, memo } from 'react';
import { Container, Grid, GridItem, Box, Text, useBreakpointValue } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { ref, update } from 'firebase/database';
import { database } from '../firebase';
import { getSong } from '../lyrics';
import { generateDateBasedIndex } from '../generate_quiz';
import { setLocalStorageItem, getLocalStorageItem } from '../hooks/useLocalStorage';
import { isValidRoomId, isValidPlayerName } from '../utils/validation';
import { todayString } from '../state/appReducer';
import { loadSongSlice, cleanupObsoleteKeys } from '../state/persistence';
import { AppStateProvider, useAppState, useAppDispatch, useAppActions } from '../state/AppStateContext';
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

// L'état global vit dans AppStateProvider (src/state/AppStateContext.js) :
// reducer racine, persistance, dispatch et actions accessibles partout
// par hooks, sans prop drilling. AppShell ne garde que les vrais effets
// de démarrage/chargement/présence et la mise en page.
const AppShell = () => {
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const isMobile = useBreakpointValue({ base: true, xl: false });
  const { game, daily, multiplayer } = useAppState();
  const dispatch = useAppDispatch();
  const { submitWords } = useAppActions();
  const songRequestRef = useRef(0);
  // Index du jour au premier rendu, pour l'effet de démarrage.
  const initialDailyIndexRef = useRef(daily.index);

  // Démarrage : langue, nettoyage des clés obsolètes, index du jour si absent.
  useEffect(() => {
    const storedLanguage = getLocalStorageItem('paroldle_language');
    if (storedLanguage === 'fr' || storedLanguage === 'en') {
      i18n.changeLanguage(storedLanguage);
    } else {
      const userLang = navigator.language || navigator.userLanguage || 'fr';
      i18n.changeLanguage(userLang.startsWith('fr') ? 'fr' : 'en');
    }
    cleanupObsoleteKeys(initialDailyIndexRef.current);
    if (initialDailyIndexRef.current !== null) return undefined;
    let cancelled = false;
    generateDateBasedIndex()
      .then((index) => {
        if (cancelled) return;
        setLocalStorageItem(`paroldle_daily_index_${todayString()}`, index);
        dispatch({ type: 'DAILY_INDEX_RESOLVED', index, resetView: true, game: loadSongSlice('daily', index) });
      })
      .catch((error) => console.error('Error generating daily index', error));
    return () => { cancelled = true; };
  }, [i18n, dispatch]);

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
  }, [game.index, game.mode, dispatch]);

  // Présence bataille dans Firebase (vrai effet externe).
  useEffect(() => {
    const { isConnected, roomId, playerName, battleState, wantsTie } = multiplayer;
    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName)) {
      update(ref(database, `rooms/${roomId}/players/${playerName}`), { battleState, wantsTie })
        .catch((error) => console.error('Error updating battle presence', error));
    }
  }, [multiplayer.isConnected, multiplayer.roomId, multiplayer.playerName, multiplayer.battleState, multiplayer.wantsTie]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleVoiceGuess = useCallback((voiceWord) => {
    const trimmed = voiceWord.trim();
    if (trimmed) submitWords([trimmed]);
  }, [submitWords]);

  const { isListening, toggleListening } = useVoiceRecognition({
    onResult: handleVoiceGuess,
    lang: game.song ? (game.song.lang === 'french' ? 'fr-FR' : 'en-US') : 'fr-FR',
  });

  const inQuiz = game.mode === 'daily' && daily.view === 'quiz';

  return (
    <>
      <TieRequestDialog />
      <FirebaseSignalingModal />
      <FestiveModal />
      <HardcorePromptModal />
      <InfoModal />
      {isMobile && <MobileSidebar />}
      <Container maxW="full" bg={colors.background} centerContent p={isMobile ? 2 : 10} minH="100vh">
        <Grid templateColumns={isMobile ? '1fr' : 'repeat(12, 1fr)'} gap={isMobile ? 2 : 4} w="100%">
          {!isMobile && (
            <GridItem colSpan={4}>
              <Sidebar />
            </GridItem>
          )}
          <GridItem colSpan={isMobile ? 12 : 8}>
            <Box bg={colors.primary} p={isMobile ? 2 : 4} borderRadius="3xl" shadow="xl"
              h="100%" minH={isMobile ? '400px' : '600px'}>
              <Header />
              {!inQuiz && (
                <ControlBar
                  isListening={isListening} toggleListening={toggleListening}
                  isMobile={isMobile}
                />
              )}
              <Box bg={colors.lyricsBg} p={isMobile ? 2 : 4} borderRadius="md"
                boxShadow="inset 4px 4px 8px rgba(0,0,0,0.3), inset -4px -4px 8px rgba(255,255,255,0.7)"
                mt={inQuiz ? 20 : 0} fontSize={isMobile ? 'sm' : 'md'}>
                {inQuiz ? (
                  <DailyQuiz />
                ) : (
                  <LyricsComponent key={`${game.mode}-${game.index}`} />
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

const App = () => (
  <AppStateProvider>
    <AppShell />
  </AppStateProvider>
);

export default memo(App);
