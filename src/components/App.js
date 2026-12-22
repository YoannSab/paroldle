import React, { useCallback, useEffect, useRef, useState, memo } from 'react';
import { Container, Grid, GridItem, Box, Text, Button, HStack, useBreakpointValue } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { ref, runTransaction } from 'firebase/database';
import { database } from '../firebase';
import { getSong } from '../lyrics';
import { generateDateBasedIndex } from '../generate_quiz';
import { setLocalStorageItem, getLocalStorageItem } from '../hooks/useLocalStorage';
import { isValidPlayerName } from '../utils/validation';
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
  const { game, daily } = useAppState();
  const dispatch = useAppDispatch();
  const { submitWords } = useAppActions();
  const songRequestRef = useRef(0);
  // Index du jour au premier rendu, pour l'effet de démarrage.
  const initialDailyIndexRef = useRef(daily.index);
  // Réessais manuels après échec de chargement (review Copilot #1).
  const [songReloadKey, setSongReloadKey] = useState(0);
  const [dailyAttempt, setDailyAttempt] = useState(0);
  const [dailyLoadError, setDailyLoadError] = useState(false);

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
  }, [i18n]);

  // Index de la chanson du jour : au démarrage, après un échec réessayé,
  // et après la bascule de journée (daily.index repasse à null).
  useEffect(() => {
    if (daily.index !== null) return undefined;
    let cancelled = false;
    generateDateBasedIndex()
      .then((index) => {
        if (cancelled) return;
        setDailyLoadError(false);
        setLocalStorageItem(`paroldle_daily_index_${todayString()}`, index);
        dispatch({ type: 'DAILY_INDEX_RESOLVED', index, resetView: true, game: loadSongSlice('daily', index) });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Error generating daily index', error);
        setDailyLoadError(true);
      });
    return () => { cancelled = true; };
  }, [daily.index, dailyAttempt, dispatch]);

  // Bascule de journée, onglet resté ouvert après minuit UTC ou revenu au
  // premier plan le lendemain : sans cela points et résultats continuaient
  // d'être attribués à la veille (review Copilot #12).
  useEffect(() => {
    const checkDay = () => {
      const today = todayString();
      if (today !== daily.date) {
        cleanupObsoleteKeys(null);
        dispatch({ type: 'DAY_ROLLED_OVER', date: today });
      }
    };
    const now = new Date();
    const nextMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const timer = setTimeout(checkDay, nextMidnightUtc - now.getTime() + 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') checkDay(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkDay);
    };
  }, [daily.date, dispatch]);

  // Chargement de la chanson sélectionnée.
  useEffect(() => {
    if (game.index === null || !game.mode) return undefined;
    const requestId = ++songRequestRef.current;
    getSong(game.index)
      .then((data) => {
        if (songRequestRef.current !== requestId) return;
        if (data) dispatch({ type: 'SONG_LOADED', song: data });
        else dispatch({ type: 'SONG_LOAD_FAILED' });
      })
      .catch((error) => {
        if (songRequestRef.current !== requestId) return;
        console.error('Error loading song', error);
        dispatch({ type: 'SONG_LOAD_FAILED' });
      });
    // Invalider la requête en cours dès que la sélection change ou
    // disparaît (index=null) : sa réponse ne doit pas arriver dans le
    // nouveau mode (review Copilot #2). round : nouvelle manche de bataille
    // sur la même chanson, rechargée elle aussi.
    return () => { songRequestRef.current += 1; };
  }, [game.index, game.mode, game.round, songReloadKey, dispatch]);

  // Score du Daily déjà publié au classement puis augmenté (bonus hardcore
  // gagné après la sauvegarde) : on reporte la hausse sur l'entrée publiée,
  // sinon classement et historique divergent. Jamais de baisse.
  const todayEntry = daily.scores[daily.date];
  const todayScore = Number(todayEntry?.quiz?.score);
  const lastSyncedScoreRef = useRef(todayScore);
  useEffect(() => {
    if (!Number.isFinite(todayScore) || todayScore === lastSyncedScoreRef.current) return;
    lastSyncedScoreRef.current = todayScore;
    const savedName = getLocalStorageItem(`paroldle_daily_savedName_${daily.date}`);
    if (!isValidPlayerName(savedName)) return;
    runTransaction(ref(database, `daily_scores/${daily.date}/${savedName}`), (current) => {
      if (!current || typeof current !== 'object') return undefined;
      if ((Number(current.quiz?.score) || 0) >= todayScore) return undefined;
      return { ...current, ...todayEntry };
    }).catch((error) => console.error('Error syncing daily score', error));
  }, [todayScore]); // eslint-disable-line react-hooks/exhaustive-deps

  // La présence bataille (battleState, wantsTie) est publiée par
  // FirebaseSignalingModal, sur notre nœud uniquement.

  const handleVoiceGuess = useCallback((voiceWord) => {
    const trimmed = voiceWord.trim();
    if (trimmed) submitWords([trimmed]);
  }, [submitWords]);

  const { isListening, toggleListening } = useVoiceRecognition({
    onResult: handleVoiceGuess,
    lang: game.song ? (game.song.lang === 'french' ? 'fr-FR' : 'en-US') : 'fr-FR',
  });

  const inQuiz = game.mode === 'daily' && daily.view === 'quiz';
  // L'index du jour ne concerne que le mode daily : pas de bannière ailleurs.
  const showDailyError = game.mode === 'daily' && dailyLoadError && daily.index === null;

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
              {(game.loadError || showDailyError) && (
                <HStack justify="center" spacing={3} py={3} role="alert">
                  <Text fontSize={isMobile ? 'sm' : 'md'}>
                    {showDailyError ? t('game.dailyLoadError') : t('game.loadError')}
                  </Text>
                  <Button size="sm" colorScheme="teal" onClick={() => {
                    if (showDailyError) {
                      setDailyLoadError(false);
                      setDailyAttempt((n) => n + 1);
                    } else {
                      setSongReloadKey((n) => n + 1);
                    }
                  }}>
                    {t('common.retry')}
                  </Button>
                </HStack>
              )}
              <Box bg={colors.lyricsBg} p={isMobile ? 2 : 4} borderRadius="md"
                boxShadow="inset 4px 4px 8px rgba(0,0,0,0.3), inset -4px -4px 8px rgba(255,255,255,0.7)"
                mt={inQuiz ? 20 : 0} fontSize={isMobile ? 'sm' : 'md'}>
                {inQuiz ? (
                  <DailyQuiz key={daily.date} />
                ) : (
                  <LyricsComponent key={`${game.mode}-${game.index}-${game.round || 0}`} />
                )}
              </Box>
            </Box>
          </GridItem>
        </Grid>
        <Box mt={4}><DBManager /></Box>
        <footer>
          <Text textAlign="center" mt={4} color="white" mb={5} fontSize={isMobile ? 'xs' : 'sm'}>
            © 2024 Paroldle. {t('footer.madeWithLove')}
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
