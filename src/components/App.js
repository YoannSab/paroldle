import React, { useCallback, useEffect, useRef, useState, memo, useMemo } from 'react';
import {
  Container,
  Grid,
  GridItem,
  Box,
  Text,
  Button,
  Input,
  HStack,
  IconButton,
  useBreakpointValue,
} from '@chakra-ui/react';

import { FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import { ViewIcon, ViewOffIcon } from '@chakra-ui/icons';
import { getSong } from '../lyrics';
import LyricsComponent from './LyricsComponent';
import FestiveModal from './FestiveModal';
import Sidebar from './Sidebar';
import HardcorePromptModal from './HardcorePromptModal';
import MobileSidebar from './MobileSidebar';

import { NORMAL_VICTORY_BASE_POINTS, HARDCORE_VICTORY_BONUS } from '../constants';
import InfoModal from './InfoModal';
import Header from './Header';
import { useTranslation } from 'react-i18next';
import useVoiceRecognition from '../hooks/useVoiceRecognition';
import DBManager from './DBManager';
import useColors from '../hooks/useColors';
import FirebaseSignalingModal from './FirebaseSignalingModal';
import { ref, update } from 'firebase/database';
import { database } from '../firebase';
import TieRequestDialog from './TieRequestDialog';
import DailyQuiz from './DailyQuiz';
import { generateDateBasedIndex } from '../generate_quiz';
import { setLocalStorageItem, getLocalStorageItem } from '../hooks/useLocalStorage';
import { isValidRoomId, isValidPlayerName } from '../utils/validation';

// Composant principal App
const App = () => {
  const { t, i18n } = useTranslation();
  const colors = useColors();

  // Utilise useBreakpointValue pour éviter les re-renders pendant le redimensionnement
  const isMobile = useBreakpointValue({ base: true, xl: false });

  // États principaux
  const [song, setSong] = useState(null);
  const [inputWord, setInputWord] = useState('');
  const [lastWord, setLastWord] = useState('');
  const [showVictory, setShowVictory] = useState(false);
  const [showAllSong, setShowAllSong] = useState(false);
  const [guess, setGuess] = useState('');
  const [guessList, setGuessList] = useState([]);
  const [index, setIndex] = useState(null);

  const [guessFeedback, setGuessFeedback] = useState({});
  const [isReady, setIsReady] = useState(false);
  const [foundSongs, setFoundSongs] = useState({});
  const [autoplay, setAutoplay] = useState(false);
  const [gameState, setGameState] = useState("");
  const [gameMode, setGameMode] = useState(""); // daily, classic, NOPLP, battle
  const [showHardcorePrompt, setShowHardcorePrompt] = useState(false);
  const [trophies, setTrophies] = useState(0);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [sideBarLoading, setSideBarLoading] = useState(false);
  const [inProgressSongs, setInProgressSongs] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [myGuess, setMyGuess] = useState("");

  const [roomPlayers, setRoomPlayers] = useState([]);
  const [roomId, setRoomId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [otherPlayersInfo, setOtherPlayersInfo] = useState({});

  // États pour la connexion RTC
  const [rtcModalOpen, setRtcModalOpen] = useState(false);
  const [sendToPlayers, setSendToPlayers] = useState(null);

  const [battleState, setBattleState] = useState("waiting");
  const [battleStartTime, setBattleStartTime] = useState(null);
  const [fightIndex, setFightIndex] = useState(null);
  const [wantsTie, setWantsTie] = useState(false);
  const [tieRequestOpen, setTieRequestOpen] = useState(false);
  const storedProfilPicture = useMemo(() => getLocalStorageItem('paroldle_profilePicture'), []);
  const [selectedImage, setSelectedImage] = useState(storedProfilPicture || 'pdp1');

  const [dailyIndex, setDailyIndex] = useState(null);
  const [dailyScores, setDailyScores] = useState({});
  const [dailySongOrQuiz, setDailySongOrQuiz] = useState("song");
  const [dailyTotalPoints, setDailyTotalPoints] = useState(0);

  // Utilisation de useRef pour éviter les re-renders
  const isConnectedRef = useRef(isConnected);
  const indexRef = useRef(index);
  const guessListRef = useRef(guessList);
  const gameModeRef = useRef(gameMode);
  const battleStateRef = useRef(battleState);
  const otherPlayersInfoRef = useRef(otherPlayersInfo);
  // Évite d'écraser le localStorage avec les valeurs par défaut avant
  // la fin du chargement initial (états vides compris).
  const [isHydrated, setIsHydrated] = useState(false);
  const songRequestRef = useRef(0);

  // Suppression de l'onglet actif au démarrage (une seule fois)
  useEffect(() => {
    localStorage.removeItem("paroldle_activeTab");
  }, []);

  // Initialisation des indices quotidiens
  useEffect(() => {
    const fetchDailyIndex = async () => {
      const today = new Date();
      const todayString = today.toISOString().split('T')[0];
      const storedDailyIndex = parseInt(getLocalStorageItem(`paroldle_daily_index_${todayString}`), 10);

      if (Number.isFinite(storedDailyIndex)) {
        setDailyIndex(storedDailyIndex);
        if (gameModeRef.current === "daily") {
          setIndex(storedDailyIndex);
        }
      }
      else {
        try {
          const index = await generateDateBasedIndex();
          setDailyIndex(index);
          setDailySongOrQuiz("song");
          setLocalStorageItem(`paroldle_daily_index_${todayString}`, index);
          if (gameModeRef.current === "daily") {
            setIndex(index);
          }
        } catch (error) {
          console.error("Error generating daily index", error);
        }
      }
    };
    fetchDailyIndex();
  }, []);

  // Nettoyage des valeurs du localStorage obsolètes (une seule fois quand dailyIndex change)
  useEffect(() => {
    if (dailyIndex === null) return;

    setTimeout(() => {
      const todayString = new Date().toISOString().split('T')[0];
      Object.keys(localStorage)
        .filter((key) =>
          key.startsWith('paroldle_daily') &&
          !(key.endsWith(todayString) || key.endsWith(String(dailyIndex))) &&
          !key.endsWith("scores") &&
          key !== 'paroldle_daily_songOrQuiz')
        .forEach((key) => {
          localStorage.removeItem(key);
        });
    }, 1000);  // Délai pour ne pas bloquer le rendu initial
  }, [dailyIndex]);

  // Nettoyage des valeurs du localStorage de bataille (une seule fois)
  useEffect(() => {
    setTimeout(() => {
      Object.keys(localStorage)
        .filter((key) =>
          key.startsWith('paroldle_battle') &&
          !(key.endsWith("foundSongs") || key.endsWith("inProgressSongs")))
        .forEach((key) => {
          localStorage.removeItem(key);
        });
    }, 1000);  // Délai pour ne pas bloquer le rendu initial
  }, []);

  // Définir la langue en fonction du navigateur (une seule fois)
  useEffect(() => {
    const storedLanguage = getLocalStorageItem('paroldle_language');
    if (storedLanguage === 'fr' || storedLanguage === 'en') {
      i18n.changeLanguage(storedLanguage);
    } else {
      const userLang = navigator.language || navigator.userLanguage || 'fr';
      i18n.changeLanguage(userLang.startsWith("fr") ? "fr" : "en");
    }
  }, [i18n]);

  // Chargement initial depuis le localStorage (une seule fois)
  useEffect(() => {
    const storedGameMode = getLocalStorageItem('paroldle_gameMode');
    if (typeof storedGameMode === 'string' && storedGameMode) {
      setGameMode(storedGameMode);
      setGameState(storedGameMode === "NOPLP" ? "guessing_hardcore" : "guessing_normal");
    }

    const storedAutoplay = getLocalStorageItem('paroldle_autoplay');
    if (storedAutoplay !== null && storedAutoplay !== undefined) {
      setAutoplay(storedAutoplay === true || storedAutoplay === 'true');
    }

    const storedTrophies = parseInt(getLocalStorageItem('paroldle_trophies'), 10);
    if (Number.isFinite(storedTrophies)) {
      setTrophies(storedTrophies);
    }

    const storedDailyScores = getLocalStorageItem('paroldle_daily_scores');
    if (storedDailyScores && typeof storedDailyScores === 'object' && !Array.isArray(storedDailyScores)) {
      setDailyScores(storedDailyScores);
    }
    setIsHydrated(true);
  }, []);

  // Synchronisation des données en fonction du gameMode
  useEffect(() => {
    if (gameMode === "") return;

    setIsReady(false);
    setLocalStorageItem('paroldle_gameMode', gameMode);

    const storedFoundSongs = getLocalStorageItem(`paroldle_${gameMode}_foundSongs`, {});
    setFoundSongs(storedFoundSongs && typeof storedFoundSongs === 'object' && !Array.isArray(storedFoundSongs) ? storedFoundSongs : {});

    if (gameMode === "battle") {
      setIndex(null);
      setGameState("guessing_normal");
    }
    else if (gameMode !== "daily") {
      const storedInProgressSongs = getLocalStorageItem(`paroldle_${gameMode}_inProgressSongs`, []);
      setInProgressSongs(Array.isArray(storedInProgressSongs) ? storedInProgressSongs : []);

      const storedIndex = parseInt(getLocalStorageItem(`paroldle_${gameMode}_index`), 10);
      if (Number.isFinite(storedIndex)) {
        setIndex(storedIndex);
      } else {
        setIndex(null);
        setGameState("");
        setGuessList([]);
      }
    }
    else if (gameMode === "daily") {
      setIndex(dailyIndex);
      const storedDailySongOrQuiz = getLocalStorageItem(`paroldle_daily_songOrQuiz`);
      setDailySongOrQuiz(storedDailySongOrQuiz === "quiz" ? "quiz" : "song");
      const todayString = new Date().toISOString().split('T')[0];
      const storedTotalPoints = parseInt(getLocalStorageItem(`paroldle_daily_total_points_${todayString}`), 10);
      if (Number.isFinite(storedTotalPoints)) {
        setDailyTotalPoints(storedTotalPoints);
      }
    }

    setIsReady(true);
    setSideBarLoading(false);
  }, [gameMode, dailyIndex]);

  // Charger les données spécifiques à un index
  useEffect(() => {
    if (index == null || gameModeRef.current === "") return;

    setIsReady(false);
    setLocalStorageItem(`paroldle_${gameModeRef.current}_index`, index);

    const storedGuessList = getLocalStorageItem(`paroldle_${gameModeRef.current}_guessList_${index}`, []);
    setGuessList(Array.isArray(storedGuessList) ? storedGuessList.filter((g) => typeof g === 'string') : []);

    const storedGameState = getLocalStorageItem(`paroldle_${gameModeRef.current}_gameState_${index}`);
    setGameState(typeof storedGameState === 'string' && storedGameState ? storedGameState : (gameModeRef.current === "NOPLP" ? "guessing_hardcore" : "guessing_normal"));

    setShowAllSong(false);
    setGuess('');
    setLastWord('');
    setSong(null);

    // Jeton de séquence : une réponse lente pour une ancienne chanson ne
    // doit pas écraser la chanson courante.
    const requestId = ++songRequestRef.current;
    getSong(index).then((data) => {
      if (songRequestRef.current !== requestId) return;
      if (!data) {
        setIndex(null);
        setGameState("");
        setGuessList([]);
      }
      else {
        setSong(data);
        setIsReady(true);
      }
    }).catch((error) => {
      if (songRequestRef.current !== requestId) return;
      console.error("Error loading song", error);
      setIsReady(true);
    });
  }, [index]);

  // Enregistrer les points quotidiens dans localStorage
  useEffect(() => {
    if (isHydrated && gameMode === "daily") {
      const todayString = new Date().toISOString().split('T')[0];
      setLocalStorageItem(`paroldle_daily_total_points_${todayString}`, dailyTotalPoints);
    }
  }, [dailyTotalPoints, gameMode, isHydrated]);

  // Enregistrer le mode chanson/quiz dans localStorage
  useEffect(() => {
    if (!isHydrated) return;
    setLocalStorageItem(`paroldle_daily_songOrQuiz`, dailySongOrQuiz);
  }, [dailySongOrQuiz, isHydrated]);

  // Enregistrer les scores quotidiens dans localStorage
  useEffect(() => {
    if (isHydrated) {
      setLocalStorageItem("paroldle_daily_scores", dailyScores);
    }
  }, [dailyScores, isHydrated]);

  // Save guessList to localStorage with debounce
  useEffect(() => {
    if (!isHydrated || indexRef.current === null || gameModeRef.current === "") return;

    setLocalStorageItem(`paroldle_${gameModeRef.current}_guessList_${indexRef.current}`, guessList);
  }, [guessList, isHydrated]);

  // Enregistrer foundSongs dans localStorage
  useEffect(() => {
    if (!isHydrated || gameModeRef.current === "" || gameModeRef.current === "daily") return;

    setLocalStorageItem(`paroldle_${gameModeRef.current}_foundSongs`, foundSongs);
  }, [foundSongs, isHydrated]);

  // Enregistrer inProgressSongs dans localStorage
  useEffect(() => {
    if (!isHydrated || gameModeRef.current === "" || gameModeRef.current === "daily") return;

    setLocalStorageItem(`paroldle_${gameModeRef.current}_inProgressSongs`, inProgressSongs);
  }, [inProgressSongs, isHydrated]);

  // Enregistrer l'autoplay dans localStorage
  useEffect(() => {
    if (!isHydrated) return;
    setLocalStorageItem('paroldle_autoplay', autoplay);
  }, [autoplay, isHydrated]);

  // Enregistrer les trophées dans localStorage
  useEffect(() => {
    if (isHydrated) {
      setLocalStorageItem('paroldle_trophies', trophies);
    }
  }, [trophies, isHydrated]);

  // Enregistrer le gameState dans localStorage
  useEffect(() => {
    if (indexRef.current == null || gameModeRef.current === "" || !gameState) return;

    setLocalStorageItem(`paroldle_${gameModeRef.current}_gameState_${indexRef.current}`, gameState);
  }, [gameState]);

  // Mise à jour de foundSongs selon le gameState
  useEffect(() => {
    if (!isReady || !song || index === null || gameModeRef.current === "") return;

    setFoundSongs((prev) => {
      let newFoundSongs = { ...prev };
      let shouldShowVictory = false;
      let shouldUpdateTrophies = false;
      let trophyAmount = 0;
      let shouldShowHardcorePrompt = false;
      let newInProgressSongs = [...inProgressSongs];

      if (gameModeRef.current === "classic") {
        if (gameState === "victory_normal" && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          shouldUpdateTrophies = true;
          trophyAmount = NORMAL_VICTORY_BASE_POINTS;
          shouldShowHardcorePrompt = true;
          newInProgressSongs = newInProgressSongs.filter((i) => i !== indexRef.current);
          newFoundSongs[indexRef.current] = "normal";
        } else if (gameState === "victory_hardcore" && prev[indexRef.current] === "normal") {
          shouldShowVictory = true;
          shouldUpdateTrophies = true;
          trophyAmount = HARDCORE_VICTORY_BONUS;
          newInProgressSongs = newInProgressSongs.filter((i) => i !== indexRef.current);
          newFoundSongs[indexRef.current] = "hardcore";
        } else if (gameState === "abandonned_normal" && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          newInProgressSongs = newInProgressSongs.filter((i) => i !== indexRef.current);
          newFoundSongs[indexRef.current] = "abandonned";
        } else if (gameState === "abandonned_hardcore" && prev[indexRef.current] === "normal") {
          newInProgressSongs = newInProgressSongs.filter((i) => i !== indexRef.current);
        } else if (gameState === "guessing_hardcore" && !newInProgressSongs.includes(indexRef.current)) {
          newInProgressSongs.push(indexRef.current);
        }
      } else if (gameModeRef.current === "NOPLP") {
        if (gameState === "victory_hardcore" && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          shouldUpdateTrophies = true;
          trophyAmount = HARDCORE_VICTORY_BONUS;
          newInProgressSongs = newInProgressSongs.filter((i) => i !== indexRef.current);
          newFoundSongs[indexRef.current] = "hardcore";
        }
      } else if (gameModeRef.current === "battle") {
        if (gameState === "victory_normal" && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          shouldUpdateTrophies = true;
          trophyAmount = NORMAL_VICTORY_BASE_POINTS;
          newFoundSongs[indexRef.current] = {
            status: "victory",
            winner: playerName,
            players: [playerName, ...Object.keys(otherPlayersInfo).filter((player) => otherPlayersInfo[player].battleState === "fighting")]
          };
        }
        else if (gameState.startsWith("defeat_normal") && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          const winner = gameState.split("_")[2];
          newFoundSongs[indexRef.current] = {
            status: "defeat",
            winner: winner,
            players: [playerName, ...Object.keys(otherPlayersInfo).filter((player) => otherPlayersInfo[player].battleState === "fighting")]
          };
        }
        else if (gameState === "tie_normal" && !Object.hasOwn(prev, indexRef.current)) {
          shouldShowVictory = true;
          newFoundSongs[indexRef.current] = {
            status: "tie",
            players: [playerName, ...Object.keys(otherPlayersInfo).filter((player) => otherPlayersInfo[player].battleState === "fighting")]
          };
        }
      }

      // Mise à jour des états en dehors de la fonction de mise à jour des états
      if (shouldShowVictory) {
        setShowVictory(true);
      }

      if (shouldUpdateTrophies && trophyAmount > 0) {
        setTrophies((prevTrophies) => prevTrophies + trophyAmount);
      }

      if (shouldShowHardcorePrompt) {
        setShowHardcorePrompt(true);
      }

      if (JSON.stringify(newInProgressSongs) !== JSON.stringify(inProgressSongs)) {
        setInProgressSongs(newInProgressSongs);
      }

      return newFoundSongs;
    });

    if (gameModeRef.current === "daily") {
      const todayString = new Date().toISOString().split('T')[0];

      if (gameState === "victory_normal" && !Object.hasOwn(dailyScores, todayString)) {
        setShowVictory(true);
        setDailyTotalPoints((prev) => prev + Math.max(0, 200 - guessListRef.current.length));
        setDailyScores((prev) => ({
          ...prev,
          [todayString]: {
            song: {
              nGuesses: guessListRef.current.length,
              status: "victory_normal",
              title: song.title,
              artist: song.author
            }
          }
        }));
      }
      else if (gameState === "victory_hardcore" && dailyScores[todayString]?.song?.status === "victory_normal") {
        setShowVictory(true);
        setDailyTotalPoints((prev) => prev + 100);
        setDailyScores((prev) => ({
          ...prev,
          [todayString]: {
            ...prev[todayString],
            song: {
              ...prev[todayString].song,
              status: "victory_hardcore"
            }
          }
        }));
      }
      else if (gameState === "abandonned_normal") {
        setShowVictory(true);
        setDailyScores((prev) => ({
          ...prev,
          [todayString]: {
            song: {
              nGuesses: "∞",
              status: "abandonned",
              title: song.title,
              artist: song.author
            }
          }
        }));
      }
    }
  }, [gameState]);

  // Gestion du mot reconnu par la voix
  const handleVoiceGuess = useCallback((voiceWord) => {
    const trimmed = voiceWord.trim();
    if (trimmed && trimmed !== guess && gameState.startsWith("guessing")) {
      if (!inProgressSongs.includes(index) && gameState.startsWith("guessing")) {
        setInProgressSongs((prev) => [...prev, index]);
      }
      setGuessList((prev) => {
        if (prev.includes(trimmed)) return prev;
        return [trimmed, ...prev];
      });
      setGuess(trimmed);
      setLastWord(trimmed);
    }
  }, [guess, gameState, inProgressSongs, index]);

  // Utilisation du hook de reconnaissance vocale
  const { isListening, toggleListening } = useVoiceRecognition({
    onResult: handleVoiceGuess,
    lang: song ? (song.lang === "french" ? "fr-FR" : "en-US") : "fr-FR"
  });

  // Gestion de la soumission par champ texte
  const handleClickEnter = useCallback(() => {
    if (!inputWord) return;
    const trimmed = inputWord.trim();
    if (trimmed && trimmed !== guess && gameState.startsWith("guessing")) {
      if (!inProgressSongs.includes(indexRef.current)) {
        setInProgressSongs((prev) => [...prev, indexRef.current]);
      }
      // Découpage sur tout espace, ponctuation de bord retirée :
      // « bonjour, » doit matcher « bonjour ».
      const parts = trimmed.split(/\s+/)
        .map((part) => part.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
        .filter(Boolean);
      parts.forEach((part) => {
        setTimeout(() => {
          setGuessList((prev) => {
            if (prev.includes(part)) return prev;
            return [part, ...prev];
          });
          setGuess(part);
          setLastWord(part);
          setMyGuess(part);

          if (isConnected && gameModeRef.current !== "battle" && sendToPlayers) {
            sendToPlayers(JSON.stringify({ guess: part, index: indexRef.current }));
          }
        }, 1);
      });
    }
    setInputWord('');
  }, [inputWord, guess, inProgressSongs, gameState, sendToPlayers, isConnected]);

  const handleClickShowSong = useCallback(() => {
    if (!gameState.startsWith("guessing")) {
      setShowAllSong((prev) => !prev);
    }
  }, [gameState]);

  const handleAbandon = useCallback(() => {
    if (gameState === "guessing_normal") {
      setGameState("abandonned_normal");
    } else if (gameState === "guessing_hardcore") {
      setGameState("abandonned_hardcore");
    }
  }, [gameState]);

  // Callbacks pour RTC multi-peer
  const handleRtcConnected = useCallback((sendFn) => {
    setSendToPlayers(() => sendFn);
  }, []);

  const handleRtcDisconnected = useCallback(() => {
    setSendToPlayers(null);
    setOtherPlayersInfo({});
  }, []);

  const sendToBattlePlayers = useCallback((data) => {
    Object.keys(otherPlayersInfo).forEach(player => {
      if ((otherPlayersInfo[player].battleState === "ready" || otherPlayersInfo[player].battleState === "fighting") && otherPlayersInfo[player].sendFunc) {
        otherPlayersInfo[player].sendFunc(data);
      }
    });
  }, [otherPlayersInfo]);

  const handleRtcMessage = useCallback((data) => {
    if (!isConnectedRef.current || !data || data.type !== "game_data") return;
    // L'émetteur est dérivé de la connexion PeerJS par le modal de
    // signalisation (data.sender), jamais du contenu du message.
    // On ne traite que les messages de joueurs connus de la salle,
    // dans le même mode de jeu, avec un schéma et des tailles bornés.
    const sender = data.sender;
    if (typeof sender !== 'string' || !Object.hasOwn(otherPlayersInfoRef.current, sender)) return;
    if (data.gameMode !== gameModeRef.current) return;
    if (typeof data.text !== 'string' || data.text.length > 20000) return;
    let jsonData;
    try {
      jsonData = JSON.parse(data.text);
    } catch {
      return;
    }
    if (!jsonData || typeof jsonData !== 'object' || Array.isArray(jsonData)) return;
    const isBoundedStringArray = (value, maxItems, maxLength) =>
      Array.isArray(value) && value.length <= maxItems &&
      value.every((item) => typeof item === 'string' && item.length <= maxLength);
      if (jsonData.songIndex !== undefined && jsonData.startTime) {
        const songIndex = Number(jsonData.songIndex);
        const startTime = Number(jsonData.startTime);
        if (Number.isFinite(songIndex) && Number.isFinite(startTime) &&
            Math.abs(startTime - Date.now()) < 5 * 60 * 1000) {
          setFightIndex(songIndex);
          setBattleStartTime(startTime);
        }
      }
      else if (jsonData.songResult) {
        if (jsonData.songResult === "victory" && ["fighting", "ready"].includes(battleStateRef.current)) {
          setGameState("defeat_normal_" + sender);
        }
      }
      else if (jsonData.wantsTie) {
        if (jsonData.wantsTie === true && !wantsTie) {
          setTieRequestOpen(true);
        }
      }
      else if (jsonData.foundWords && typeof jsonData.foundWords === 'object' &&
               isBoundedStringArray(jsonData.foundWords.title || [], 100, 100) &&
               isBoundedStringArray(jsonData.foundWords.artist || [], 100, 100) &&
               isBoundedStringArray(jsonData.foundWords.lyrics || [], 1000, 100)) {
          setOtherPlayersInfo((prev) => {
            if (Object.hasOwn(prev, sender)) {
              // Create new Sets from existing arrays (or empty arrays) and new words
              const titleSet = new Set([
                ...(prev[sender].foundWords?.title || []),
                ...(jsonData.foundWords.title || [])
              ]);
              const artistSet = new Set([
                ...(prev[sender].foundWords?.artist || []),
                ...(jsonData.foundWords.artist || [])
              ]);
              const lyricsSet = new Set([
                ...(prev[sender].foundWords?.lyrics || []),
                ...(jsonData.foundWords.lyrics || [])
              ]);

              // Convert Sets back to arrays for React state update
              return {
                ...prev,
                [sender]: {
                  ...prev[sender],
                  foundWords: {
                    title: titleSet,
                    artist: artistSet,
                    lyrics: lyricsSet
                  }
                }
              };
            }
            return prev;
          });
      }
      else if (typeof jsonData.guess === 'string' && jsonData.guess.length <= 100) {
        if (jsonData.index === indexRef.current && gameModeRef.current !== "battle") {
          setGuessList((prev) => {
            if (prev.includes(jsonData.guess)) return prev;
            setGuess(jsonData.guess);
            return [jsonData.guess, ...prev];
          });
          setOtherPlayersInfo((prev) => {
            if (Object.hasOwn(prev, sender)) {
              return { ...prev, [sender]: { ...prev[sender], guess: jsonData.guess } };
            }
            return prev;
          });
        }
      }
      else if (isBoundedStringArray(jsonData.guessList, 1000, 100) && jsonData.index === indexRef.current) {
        const uniqueGuesses = jsonData.guessList.filter(guess => !guessListRef.current.includes(guess));
        if (uniqueGuesses.length > 0) {
          setGuessList((prev) => [...uniqueGuesses, ...prev]);
          uniqueGuesses.forEach((guess) => {
            setTimeout(() => {
              setGuess(guess);
            }
              , 1);
          });
        }
      }
  }, [wantsTie]);

  useEffect(() => {
    if (wantsTie) {
      // do all other players want a tie?
      const allPlayers = Object.keys(otherPlayersInfo).filter((player) => otherPlayersInfo[player].battleState === "fighting");
      if (allPlayers.length !== 0) {
        const allWantTie = allPlayers.every((player) => otherPlayersInfo[player]?.wantsTie === true);
        if (allWantTie) {
          setGameState("tie_normal");
        }
      }
    }
  }, [wantsTie, otherPlayersInfo]);

  useEffect(() => {
    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName)) {
      const playerRef = ref(database, `rooms/${roomId}/players/${playerName}`);
      update(playerRef, { battleState: battleState }).catch((error) =>
        console.error("Error updating battleState", error));
    }
  }, [battleState, isConnected, roomId, playerName]);

  useEffect(() => {
    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName)) {
      const playerRef = ref(database, `rooms/${roomId}/players/${playerName}`);
      update(playerRef, { wantsTie: wantsTie }).catch((error) =>
        console.error("Error updating wantsTie", error));
    }
  }, [wantsTie, isConnected, roomId, playerName]);

  const handleSendGuessList = useCallback((player) => {
    if (otherPlayersInfo[player]?.sendFunc) {
      otherPlayersInfo[player].sendFunc(JSON.stringify({ guessList: guessListRef.current, index: indexRef.current }));
    }
  }, [otherPlayersInfo]);

  // Mise à jour des références pour éviter les dépendances circulaires dans les effets
  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    guessListRef.current = guessList;
  }, [guessList]);

  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);

  useEffect(() => {
    battleStateRef.current = battleState;
  }, [battleState]);

  useEffect(() => {
    otherPlayersInfoRef.current = otherPlayersInfo;
  }, [otherPlayersInfo]);

  // Memoize les props pour éviter des re-renders inutiles
  const sidebarProps = useMemo(() => ({
    index,
    guessList,
    setIndex,
    foundSongs,
    trophies,
    setGameMode,
    gameMode,
    sideBarLoading,
    setSideBarLoading,
    inProgressSongs,
    isConnected,
    roomPlayers,
    otherPlayersInfo,
    setOtherPlayersInfo,
    setRtcModalOpen,
    playerName,
    sendGuessListCallback: handleSendGuessList,
    setIsReady,
    battleState,
    setBattleState,
    guess: myGuess,
    battleStartTime,
    setBattleStartTime,
    fightIndex,
    setFightIndex,
    gameState,
    setWantsTie,
    roomId,
    selectedImage,
    setGameState,
    dailyIndex,
    dailyScores,
    setDailySongOrQuiz,
    dailyTotalPoints,
  }), [
    index, guessList, foundSongs, trophies, gameMode, sideBarLoading, inProgressSongs,
    isConnected, roomPlayers, otherPlayersInfo, playerName, battleState, myGuess,
    battleStartTime, fightIndex, gameState, roomId, selectedImage, dailyIndex,
    dailyScores, dailyTotalPoints, handleSendGuessList
  ]);

  // Memoize les props du control bar pour éviter des re-renders inutiles
  const controlBarProps = useMemo(() => ({
    isListening,
    toggleListening,
    inputWord,
    setInputWord,
    handleClickEnter,
    lastWord,
    guessList,
    guessFeedback,
    gameState,
    gameMode,
    showAllSong,
    handleClickShowSong,
    handleAbandon,
    showHardcorePrompt,
    setShowHardcorePrompt
  }), [
    isListening, inputWord, handleClickEnter, lastWord, guessList,
    guessFeedback, gameState, gameMode, showAllSong, handleClickShowSong,
    handleAbandon, showHardcorePrompt
  ]);

  return (
    <>
      <TieRequestDialog
        isOpen={tieRequestOpen}
        onClose={() => setTieRequestOpen(false)}
        onAccept={() => {
          setWantsTie(true);
          setTieRequestOpen(false);
        }}
      />

      <FirebaseSignalingModal
        isOpen={rtcModalOpen}
        onClose={() => setRtcModalOpen(false)}
        onConnected={handleRtcConnected}
        onDisconnected={handleRtcDisconnected}
        onMessage={handleRtcMessage}
        roomPlayers={roomPlayers}
        setRoomPlayers={setRoomPlayers}
        playerName={playerName}
        setPlayerName={setPlayerName}
        setOtherPlayersInfo={setOtherPlayersInfo}
        song={song}
        gameMode={gameMode}
        gameModeRef={gameModeRef}
        isConnected={isConnected}
        setIsConnected={setIsConnected}
        roomId={roomId}
        setRoomId={setRoomId}
        selectedImage={selectedImage}
        setSelectedImage={setSelectedImage}
      />
      <FestiveModal isOpen={showVictory} onClose={() => setShowVictory(false)} state={gameState} />
      <HardcorePromptModal
        isOpen={showHardcorePrompt}
        onConfirm={() => {
          setGameState("guessing_hardcore");
          setShowHardcorePrompt(false);
        }}
        onDecline={() => {
            setShowHardcorePrompt(false);
          }}
          />
          <InfoModal
          isOpen={showInfoModal}
          onClose={() => setShowInfoModal(false)}
          autoplay={autoplay}
          setAutoplay={setAutoplay}
          />

          {/* MobileSidebar conditionnellement rendu uniquement sur mobile */}
          {isMobile && (
          <MobileSidebar
            {...sidebarProps}
            isMobile={true}
          />
          )}

          <Container maxW="full" bg={colors.background} centerContent p={isMobile ? 2 : 10} minH="100vh">
          <Grid
            templateColumns={isMobile ? "1fr" : "repeat(12, 1fr)"}
            gap={isMobile ? 2 : 4}
            w="100%"
          >
            {/* Sidebar desktop, affichée uniquement sur écran large */}
            {!isMobile && (
            <GridItem colSpan={4}>
            <Sidebar
              {...sidebarProps}
              isMobile={false}
            />
            </GridItem>
            )}

            {/* Main content area - full width on mobile */}
            <GridItem colSpan={isMobile ? 12 : 8}>
            <Box
              bg={colors.primary}
              p={isMobile ? 2 : 4}
              borderRadius="3xl"
              shadow="xl"
              h="100%"
              minH={isMobile ? "400px" : "600px"}
            >
              <Header
              onInfoClick={() => setShowInfoModal(true)}
              trophies={trophies}
              setAutoplay={setAutoplay}
              autoplay={autoplay}
              />

              {!(gameMode === "daily" && dailySongOrQuiz === "quiz") && (
              <ControlBar {...controlBarProps} isMobile={isMobile} />
              )}

              <Box
              bg={colors.lyricsBg}
              p={isMobile ? 2 : 4}
              borderRadius="md"
              boxShadow="inset 4px 4px 8px rgba(0,0,0,0.3), inset -4px -4px 8px rgba(255,255,255,0.7)"
              mt={(gameMode === "daily" && dailySongOrQuiz === "quiz") ? 20 : 0}
              fontSize={isMobile ? "sm" : "md"}
              >
              {gameMode === "daily" && dailySongOrQuiz === "quiz" ? (
                <DailyQuiz
                songId={dailyIndex}
                dailyScores={dailyScores}
                setDailyScores={setDailyScores}
                totalPoints={dailyTotalPoints}
                setTotalPoints={setDailyTotalPoints}
                />
              ) : (
                <LyricsComponent
                key={`${gameMode}-${index}`}
                song={song}
                index={index}
                gameState={gameState}
                gameMode={gameMode}
                gameModeRef={gameModeRef}
                setGameState={setGameState}
                guess={guess}
                setGuess={setGuess}
                showAllSong={showAllSong}
                setGuessFeedback={setGuessFeedback}
                isReady={isReady}
                setIsReady={setIsReady}
                autoplay={autoplay}
                trophies={trophies}
                setTrophies={setTrophies}
                sendToBattlePlayers={sendToBattlePlayers}
                otherPlayersInfo={otherPlayersInfo}
                battleStateRef={battleStateRef}
                />
              )}
              </Box>
            </Box>
            </GridItem>
          </Grid>

          <Box mt={4}>
            <DBManager />
          </Box>
          <footer>
            <Text textAlign="center" mt={4} color="white" mb={5} fontSize={isMobile ? "xs" : "sm"}>
            © 2024 Paroldle. {t("Made with ❤️ for Charline")}
            </Text>
          </footer>
          </Container>
        </>
        );
      };

      // Memoize le ControlBar pour éviter des re-renders inutiles
      const ControlBar = memo(({
        isListening,
        toggleListening,
        inputWord,
        setInputWord,
        handleClickEnter,
        lastWord,
        guessList,
        guessFeedback,
        gameState,
        gameMode,
        showAllSong,
        handleClickShowSong,
        handleAbandon,
        showHardcorePrompt,
        setShowHardcorePrompt,
        isMobile
      }) => {
        const { t } = useTranslation();
        const colors = useColors();

        return (
        <Box position="sticky" top={isMobile ? 10 : 0} zIndex={900} bg={colors.primary} p={isMobile ? 2 : 4}>
          <HStack spacing={isMobile ? 2 : 4} flexWrap="wrap" justifyContent="center">
          <IconButton
            size={isMobile ? "sm" : "md"}
            icon={isListening ? <FaMicrophoneSlash /> : <FaMicrophone />}
            bgColor={colors.pinkButtonBg}
            _hover={{ bgColor: colors.pinkButtonBgHover }}
            onClick={toggleListening}
            aria-label={isListening ? t("Click to stop singing") : t("Click to sing the song")}
            aria-pressed={isListening}
            title={(window.SpeechRecognition || window.webkitSpeechRecognition)
            ? isListening ? t("Click to stop singing") : t("Click to sing the song")
            : t("Voice recognition not supported")}
            disabled={!(window.SpeechRecognition || window.webkitSpeechRecognition)}
          />
          <Input
            aria-label={t("Guess a word")}
            placeholder={lastWord}
            maxW={isMobile ? "120px" : "300px"}
            size={isMobile ? "sm" : "md"}
            colorScheme="pink"
            value={inputWord}
            onChange={(e) => setInputWord(e.target.value)}
            onKeyDown={(e) => {
            if (e.key === 'Enter') handleClickEnter();
            }}
          />
          <Button
            size={isMobile ? "sm" : "md"}
            bgColor={colors.pinkButtonBg}
            _hover={{ bgColor: colors.pinkButtonBgHover }}
            onClick={handleClickEnter}
          >
            {t("Try")}
          </Button>
          <Box>
            {((gameState.startsWith('guessing')) && (gameMode === "classic" || gameMode === "daily")) && (
            <Button
              size={isMobile ? "sm" : "md"}
              bgColor={colors.orangeButtonBg}
              _hover={{ bgColor: colors.orangeButtonBgHover }}
              onClick={() => {
                const confirmed = window.confirm(t("Are you sure you want to give up?"));
                if (confirmed) {
                  handleAbandon();
                }
              }}
              mt={{ base: 1, xl: 0 }}
            >
              {t("Give up")} {gameState === "guessing_hardcore" ? " " + t("HC") : ""}
            </Button>
            )}
            {gameState === "victory_normal" && (gameMode === "classic" || gameMode === "daily") && (
            <Button
              size={isMobile ? "sm" : "md"}
              bgColor={colors.blueButtonBg}
              onClick={() => setShowHardcorePrompt(true)}
              _hover={{ bgColor: colors.blueButtonBgHover }}
              mt={isMobile ? 1 : 0}
            >
              {t("Let's go Hardcore")}
            </Button>
            )}
          </Box>
          {!gameState.startsWith("guessing") && gameState && (
            <IconButton
              size={isMobile ? "sm" : "md"}
              variant="ghost"
              icon={showAllSong ? <ViewOffIcon boxSize={isMobile ? 5 : 7} /> : <ViewIcon boxSize={isMobile ? 5 : 7} />}
              onClick={handleClickShowSong}
              aria-label={showAllSong ? t("Hide the song") : t("Show the song")}
              aria-pressed={showAllSong}
            />
          )}
          </HStack>

          <HStack mt={2} justify="space-between">
          {guessList.length > 0 && (
            <Text fontSize={isMobile ? "sm" : "md"} role="status" aria-live="polite">
            {guessFeedback.perfect_match > 0 || guessFeedback.partial_match > 0
              ? '🟩'.repeat(guessFeedback.perfect_match) +
              '🟧'.repeat(guessFeedback.partial_match)
              : '🟥'}
            </Text>
          )}
          </HStack>
        </Box>
        );
      });

      export default memo(App);