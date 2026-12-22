import React, { memo, useCallback, useEffect, useMemo, useReducer } from "react";
import { Box, Text, IconButton, Heading, Flex, Button, Switch } from "@chakra-ui/react";
import { FaLightbulb } from "react-icons/fa";
import {
  stringToList,
  isAlphanumeric,
  matchWord,
  dictionariesReady,
} from "../lyricsUtils";

import { N_CLUES, CLUE_COST_COUNT, CLUE_COST_TROPHIES, N_CLUE_BUY } from "../constants";
import Loading from "./Loading";
import LyricWords from "./LyricWords";
import { useTranslation } from "react-i18next";
import useColors from "../hooks/useColors";
import { getLocalStorageItem, setLocalStorageItem } from '../hooks/useLocalStorage';
import { useAppState, useAppDispatch, useAppActions } from '../state/AppStateContext';

// Sous-composants optimisés
const LyricsTitle = memo(({ 
  title, 
  found, 
  currentFound, 
  showAllSong, 
  gameState, 
  showSemanticPartial, 
  semanticPartial,
  partial,
  otherPlayersFound
}) => (
  <Heading as="h1" fontSize={["xl", "2xl", "4xl"]}>
    {title.map((word, i) => (
      <LyricWords
        key={`title-${i}`}
        prevWord={title[i - 1]}
        word={word}
        isCurrentGuess={currentFound.title.has(i)}
        found={found.title.has(i) || showAllSong}
        partialMatch={showSemanticPartial ? (semanticPartial.title[i] || null) : partial.title[i] ? partial.title[i][0] : null}
        otherPlayersFound={otherPlayersFound.title.has(i)}
        fontSize="inherit"
      />
    ))}
  </Heading>
));

const LyricsArtist = memo(({ 
  artist, 
  found, 
  currentFound, 
  showAllSong, 
  gameState, 
  showSemanticPartial, 
  semanticPartial,
  partial,
  otherPlayersFound
}) => (
  <Heading as="h2" fontSize={["lg", "xl", "2xl"]}>
    {artist.map((word, i) => 
      <LyricWords
        key={`artist-${i}`}
        prevWord={artist[i - 1]}
        word={word}
        isCurrentGuess={currentFound.artist.has(i)}
        found={found.artist.has(i) || showAllSong}
        partialMatch={showSemanticPartial ? (semanticPartial.artist[i] || null) : partial.artist[i] ? partial.artist[i][0] : null}
        otherPlayersFound={otherPlayersFound.artist.has(i)}
        fontSize="inherit"
      />
    )}
  </Heading>
));

const LyricsYear = memo(({ song, gameMode }) => {
  if (!song || gameMode === 'daily') return null;
  
  return (
    <Box textAlign="center" mb={2}>
      <Heading as="h3" fontSize={["md", "lg", "xl"]}>
        <LyricWords
          word={String(song.year ?? "")}
          found={true}
          fontSize="inherit"
        />
      </Heading>
    </Box>
  );
});

const YoutubEmbed = memo(({ song, gameState, autoplay }) => {
  const { t } = useTranslation();
  if (gameState.startsWith("guessing") || !song?.video_id) return null;
  
  return (
    <Box mt={3} mb={3} mx="auto" maxW={["250px", "300px"]}>
      <iframe
        width="100%"
        height={["150px", "170px"]}
        src={`https://www.youtube.com/embed/${song.video_id}?autoplay=${autoplay ? 1 : 0}`}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        title={t("game.musicPlayback")}
      />
    </Box>
  );
});

const LyricsColumn = memo(({ 
  columnLines, 
  position, 
  currentFound, 
  found, 
  showAllSong, 
  showSemanticPartial, 
  semanticPartial,
  partial,
  otherPlayersFound
}) => (
  <Box 
    textAlign={["center", "center", position === "left" ? "left" : "left"]}
    pr={position === "left" ? [2, 4] : 0}
    pl={position === "right" ? [2, 4] : 0}
    fontSize={["xs", "sm", "md"]}
    mb={position === "left" ? [4, 0] : 0}
  >
    {columnLines.map((line, lineIndex) => (
      <Box key={`${position}-line-${lineIndex}`}>
        {line.map((item, wordIndex) => (
          <LyricWords
            key={`${position}-${lineIndex}-${wordIndex}`}
            prevWord={wordIndex === 0 ? null : line[wordIndex - 1].word}
            word={item.word}
            isCurrentGuess={currentFound.lyrics.has(item.index)}
            found={found.lyrics.has(item.index) || showAllSong}
            partialMatch={showSemanticPartial 
              ? (semanticPartial.lyrics[item.index] || null) 
              : partial.lyrics[item.index] ? partial.lyrics[item.index][0] : null}
            otherPlayersFound={otherPlayersFound.lyrics.has(item.index)}
          />
        ))}
        <br />
      </Box>
    ))}
  </Box>
));

// Composant principal
const LyricsComponent = memo(() => {
  const { game, ui, multiplayer } = useAppState();
  const dispatch = useAppDispatch();
  const { patchGame, sendToBattlePlayers, submitWords, consumePendingGuesses } = useAppActions();
  const { song, index, gameState, pendingGuesses, showAllSong, isReady, trophies, loadError } = game;
  const gameMode = game.mode;
  const autoplay = ui.autoplay;
  const { otherPlayersInfo, battleState } = multiplayer;
  const setGameState = useCallback((gameState) =>
    dispatch({ type: 'GAME_STATE_CHANGED', gameState }), [dispatch]);
  const setGuessFeedback = useCallback((guessFeedback) => patchGame({ guessFeedback }), [patchGame]);
  const setIsReady = useCallback((isReady) => patchGame({ isReady }), [patchGame]);
  const colors = useColors();
  const { t } = useTranslation();

  // Mémoriser les données transformées pour éviter des recalculs inutiles
  const title = useMemo(() => (song ? stringToList(song.title, song.lang) : []), [song]);
  const lyrics = useMemo(() => (song ? stringToList(song.lyrics, song.lang) : []), [song]);
  const artist = useMemo(() => (song ? stringToList(song.author, song.lang) : []), [song]);


  // Utiliser des Sets pour une recherche d'inclusion optimisée O(1) au lieu de O(n)
  const initialFound = useMemo(() => {
    const computeFound = (list) => {
      const foundSet = new Set();
      list.forEach((word, i) => {
        if (!isAlphanumeric(word)) foundSet.add(i);
      });
      return foundSet;
    };
    return {
      title: computeFound(title),
      lyrics: computeFound(lyrics),
      artist: computeFound(artist),
    };
  }, [title, lyrics, artist]);

  // Progression regroupée en un objet (patch), au lieu de six useState
  // synchronisés par quatre effets de persistance séparés.
  const [progress, setProgress] = useReducer(
    (state, changes) => ({ ...state, ...changes }),
    {
      found: { title: new Set(), lyrics: new Set(), artist: new Set() },
      partial: { title: {}, lyrics: {}, artist: {} },
      semanticPartial: { title: {}, lyrics: {}, artist: {} },
      currentFound: { title: new Set(), lyrics: new Set(), artist: new Set() },
      clues: N_CLUES,
      showSemanticPartial: false,
      // Vrai seulement après chargement de la progression stockée : la file
      // de tentatives n'est traitée qu'ensuite, jamais contre des Sets vides
      // qui écraseraient la progression (review Copilot #8).
      hydrated: false,
      // Les tentatives attendent le chargement des dictionnaires (lemmes,
      // synonymes) : comparées en mode dégradé, elles rataient des mots et
      // persistaient des correspondances partielles fausses.
      dictsReady: false,
    }
  );
  const { found, partial, semanticPartial, currentFound, clues, showSemanticPartial, hydrated, dictsReady } = progress;

  useEffect(() => {
    let cancelled = false;
    dictionariesReady().then(() => { if (!cancelled) setProgress({ dictsReady: true }); });
    return () => { cancelled = true; };
  }, []);

  // Condition de victoire, calculée là où found change (chargement ou guess)
  // plutôt que par un effet qui surveille found/gameState.
  const victoryFor = useCallback((foundSets) => {
    if (!gameState.startsWith("guessing") || !gameMode || title.length === 0) return null;
    const allFound = (words, set) => words.every((word, i) => !isAlphanumeric(word) || set.has(i));
    const everything = allFound(title, foundSets.title) && allFound(lyrics, foundSets.lyrics) && allFound(artist, foundSets.artist);
    if (gameMode === "classic" || gameMode === "daily") {
      if (gameState === "guessing_hardcore") return everything ? "victory_hardcore" : null;
      return allFound(title, foundSets.title) ? "victory_normal" : null;
    }
    if (gameMode === "NOPLP") return everything ? "victory_hardcore" : null;
    if (gameMode === "battle") return allFound(title, foundSets.title) ? "victory_normal" : null;
    return null;
  }, [gameState, gameMode, title, lyrics, artist]);

  // Chargement initial de la progression depuis localStorage
  useEffect(() => {
    if (!song || index === null || gameMode === "") return;
    setIsReady(false);
    const emptySections = () => ({ title: {}, lyrics: {}, artist: {} });
    let loaded;
    if (gameMode !== "battle") {
      const asIndexSet = (value, fallback) => new Set(
        (Array.isArray(value) ? value : [...fallback]).filter((i) => Number.isFinite(i))
      );
      const asSectionObject = (value) => (
        value && typeof value === 'object' && !Array.isArray(value)
          ? { title: value.title || {}, lyrics: value.lyrics || {}, artist: value.artist || {} }
          : emptySections()
      );
      const storedFound = getLocalStorageItem(`paroldle_${gameMode}_found_${index}`);
      const parsedClues = parseInt(getLocalStorageItem(`paroldle_${gameMode}_clues_${index}`), 10);
      loaded = {
        found: {
          title: asIndexSet(storedFound?.title, initialFound.title),
          lyrics: asIndexSet(storedFound?.lyrics, initialFound.lyrics),
          artist: asIndexSet(storedFound?.artist, initialFound.artist),
        },
        partial: asSectionObject(getLocalStorageItem(`paroldle_${gameMode}_partial_${index}`)),
        semanticPartial: asSectionObject(getLocalStorageItem(`paroldle_${gameMode}_semanticPartial_${index}`)),
        clues: Number.isFinite(parsedClues) && parsedClues >= 0 ? parsedClues : N_CLUES,
      };
    } else {
      loaded = {
        found: {
          title: new Set(initialFound.title),
          lyrics: new Set(initialFound.lyrics),
          artist: new Set(initialFound.artist),
        },
        partial: emptySections(), semanticPartial: emptySections(), clues: N_CLUES,
      };
    }
    setProgress({ ...loaded, hydrated: true, currentFound: { title: new Set(), lyrics: new Set(), artist: new Set() } });
    setGuessFeedback({ perfect_match: 0, partial_match: 0 });
    setIsReady(true);
    const victory = victoryFor(loaded.found);
    if (victory) setGameState(victory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song, index, gameMode]);

  // Persistance unique de la progression (mêmes clés qu'avant).
  useEffect(() => {
    if (!isReady || !song || index === null || gameMode === "" || gameMode === "battle") return;
    setLocalStorageItem(`paroldle_${gameMode}_found_${index}`, {
      title: Array.from(found.title), lyrics: Array.from(found.lyrics), artist: Array.from(found.artist),
    });
    setLocalStorageItem(`paroldle_${gameMode}_partial_${index}`, partial);
    setLocalStorageItem(`paroldle_${gameMode}_clues_${index}`, clues);
    setLocalStorageItem(`paroldle_${gameMode}_semanticPartial_${index}`, semanticPartial);
  }, [isReady, song, index, gameMode, found, partial, clues, semanticPartial]);

  // Fonction pour mettre à jour les mots trouvés dans une section
  const updateSectionFound = useCallback((word, wordList, currentFoundSet, currentFoundPartial, currentSemanticPartial) => {
    const newFoundIndices = [];
    const newPartial = {};
    const newSemanticPartial = {};
    
    if (!word) return { newFoundIndices, newPartial, newSemanticPartial };
    
    // Optimisation: vérifier seulement les mots non trouvés
    for (let i = 0; i < wordList.length; i++) {
      if (currentFoundSet.has(i)) continue;
      
      const { match, syntaxicSim, semanticPartialMatch } = matchWord(word, wordList[i], song?.lang);

      if (match) {
        newFoundIndices.push(i);
        continue;
      }
      
      if (syntaxicSim >= 0.7) {
        if (!currentFoundPartial[i] || currentFoundPartial[i][1] < syntaxicSim) {
          newPartial[i] = [word, syntaxicSim.toFixed(2)];
        }
      }

      if (semanticPartialMatch) {
        if (!currentSemanticPartial[i]) {
          newSemanticPartial[i] = word;
        }
      }
    }
    
    return { newFoundIndices, newPartial, newSemanticPartial };
  }, [song]);

  // Traiter la file des tentatives en attente, dans l'ordre de soumission :
  // chaque token d'un envoi multi-mots, d'une rafale vocale ou d'une liste
  // reçue est matché (review Copilot #14). La file n'existe qu'en mémoire :
  // au retour du quiz ou après rechargement, aucune ancienne tentative
  // n'est rejouée contre la progression hydratée (review Copilot #8).
  useEffect(() => {
    if (!hydrated || !dictsReady || !song || !pendingGuesses?.length) return;
    const words = pendingGuesses;
    // Ne retirer que ce qui est traité ici : une tentative arrivée entre le
    // rendu et cet effet reste en file et sera traitée au passage suivant.
    consumePendingGuesses(words);

    const sections = { title, lyrics, artist };
    const acc = {
      found: { title: new Set(found.title), lyrics: new Set(found.lyrics), artist: new Set(found.artist) },
      partial: { ...partial }, semanticPartial: { ...semanticPartial },
      currentFound: { title: new Set(), lyrics: new Set(), artist: new Set() },
    };
    let totalNewMatches = 0;
    let totalPartialMatches = 0;

    words.forEach((word) => {
      Object.keys(sections).forEach((section) => {
        const result = updateSectionFound(
          word, sections[section], acc.found[section],
          acc.partial[section], acc.semanticPartial[section]
        );
        result.newFoundIndices.forEach((i) => {
          acc.found[section].add(i);
          acc.currentFound[section].add(i);
        });
        acc.partial[section] = { ...acc.partial[section], ...result.newPartial };
        acc.semanticPartial[section] = { ...acc.semanticPartial[section], ...result.newSemanticPartial };
        totalNewMatches += result.newFoundIndices.length;
        totalPartialMatches += Object.keys(result.newPartial).length +
                               Object.keys(result.newSemanticPartial).length;
      });
    });

    if (gameMode === "battle" && battleState === "fighting") {
      sendToBattlePlayers(JSON.stringify({ foundWords: {
        title: [...acc.currentFound.title],
        lyrics: [...acc.currentFound.lyrics],
        artist: [...acc.currentFound.artist],
      } }));
    }

    setProgress({
      found: acc.found, partial: acc.partial,
      semanticPartial: acc.semanticPartial, currentFound: acc.currentFound,
    });
    setGuessFeedback({ perfect_match: totalNewMatches, partial_match: totalPartialMatches });
    const victory = victoryFor(acc.found);
    if (victory) setGameState(victory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingGuesses, hydrated, dictsReady, song]);

  // Entrer en hardcore avec tout déjà trouvé doit déclencher la victoire
  // hardcore, pas laisser une chanson résolue en guessing_hardcore
  // (review Copilot #7).
  useEffect(() => {
    if (!hydrated || gameState !== "guessing_hardcore") return;
    const victory = victoryFor(found);
    if (victory) setGameState(victory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState, hydrated]);

  // Statistiques et fonctions pour les indices
  const totalLyricsAlpha = useMemo(() => 
    lyrics.filter(word => isAlphanumeric(word)).length, 
    [lyrics]
  );

  const foundLyricsAlpha = useMemo(() => {
    let count = 0;
    found.lyrics.forEach(i => {
      if (isAlphanumeric(lyrics[i])) count++;
    });
    return count;
  }, [found.lyrics, lyrics]);

  // Fonction pour obtenir un indice
  const handleHelp = useCallback(() => {
    if (!song || clues <= 0) return;
    
    // Trouver les mots candidats pour l'indice
    const candidateIndices = [];
    const titleLower = title.map(w => w.toLowerCase());
    
    for (let i = 0; i < lyrics.length; i++) {
      if (
        isAlphanumeric(lyrics[i]) &&
        !found.lyrics.has(i) &&
        !titleLower.includes(lyrics[i].toLowerCase())
      ) {
        candidateIndices.push(i);
      }
    }

    if (candidateIndices.length === 0) return;

    // Privilégier les mots les plus longs
    const maxLength = Math.max(...candidateIndices.map(i => lyrics[i].length));
    const filteredCandidates = candidateIndices.filter(i => lyrics[i].length === maxLength);
    
    const randomIndex = filteredCandidates[Math.floor(Math.random() * filteredCandidates.length)];
    
    submitWords([lyrics[randomIndex]], { mine: true });
    setProgress({ clues: clues - 1 });
  }, [song, lyrics, found.lyrics, clues, title, submitWords]);

  // Fonction pour acheter des indices
  const handleBuyClues = useCallback(() => {
    if (trophies < CLUE_COST_TROPHIES) {
      alert(t("game.clue.notEnoughTrophies"));
      return;
    }
    
    patchGame((prev) => ({ trophies: prev.trophies - CLUE_COST_TROPHIES }));
    setProgress({ clues: clues + CLUE_COST_COUNT });
  }, [trophies, patchGame, t, clues]);

  // Mémoriser la structure des paroles pour éviter des recalculs coûteux
  const { leftColumn, rightColumn } = useMemo(() => {
    const lines = [];
    let currentLine = [];
    
    lyrics.forEach((word, i) => {
      if (word === "\n") {
        lines.push(currentLine);
        currentLine = [];
      } else {
        currentLine.push({ word, index: i });
      }
    });
    
    if (currentLine.length > 0) lines.push(currentLine);
    
    const midLine = Math.ceil(lines.length / 2);
    
    return {
      lyricLines: lines,
      leftColumn: lines.slice(0, midLine),
      rightColumn: lines.slice(midLine)
    };
  }, [lyrics]);

  const otherPlayersFound = useMemo(() => {
    const otherPlayersFound = {title: new Set(), lyrics: new Set(), artist: new Set()};

    if (gameMode !== "battle") return otherPlayersFound;

    Object.keys(otherPlayersInfo).forEach(player => {
      const playerFound = otherPlayersInfo[player]?.foundWords || {};
      ['title', 'lyrics', 'artist'].forEach(section => {
        const indices = playerFound[section];
        if (indices && typeof indices.forEach === 'function') {
          indices.forEach(i => { if (Number.isFinite(i)) otherPlayersFound[section].add(i); });
        }
      });
    });
    return otherPlayersFound;
  }, [otherPlayersInfo, gameMode]);


  // Préparer les props communs pour améliorer les performances
  const commonProps = useMemo(() => ({
    found,
    currentFound,
    showAllSong,
    gameState,
    showSemanticPartial,
    semanticPartial,
    partial,
    otherPlayersFound
  }), [found, currentFound, showAllSong, gameState, showSemanticPartial, semanticPartial, partial, otherPlayersFound]);

  
  // Gérer les cas particuliers
  if (index === null) {
    return (
      <Box minHeight={300}>
        {gameMode === "battle" ? (
          <Text>{t("game.readyUp")}...</Text>
        ) : (
          <Text>{t("game.chooseSong")}...</Text>
        )}
      </Box>
    );
  }

  // Échec de chargement : la bannière « Réessayer » d'App suffit, pas de
  // grille vide (0 / 0, indices) pour une chanson absente.
  if (!song && loadError) {
    return <Box minHeight={300} />;
  }

  if (!isReady || !song) {
    return (
      <Box minHeight={300}>
        <Loading />
      </Box>
    );
  }

  return (
    <Box position="relative" p={[2, 4]} fontFamily="Montserrat, sans-serif">
      {/* Contrôle pour basculer entre similarité syntaxique et sémantique */}
      <Box position="absolute" top={[2, 4]} left={[2, 4]} zIndex={10}>
        <Flex
          align="center"
          gap={[1, 4]}
          bg={colors.guessBg}
          p={[1, 3]}
          borderRadius="md"
          boxShadow="md"
          fontSize={["xs", "md"]}
        >
          <Text fontWeight="bold" fontSize={["xs", "md"]}>
            {t("game.clue.syntactic")}
          </Text>
          <Box display="flex" alignItems="center">
            <Box
              w={["25px", "35px"]}
              h={["15px", "20px"]}
              bg={showSemanticPartial ? "teal.500" : "red.500"}
              borderRadius="full"
              position="absolute"
              transition="background-color 0.2s ease-in-out"
            />
            <Switch
              isChecked={showSemanticPartial}
              onChange={() => setProgress({ showSemanticPartial: !showSemanticPartial })}
              size={["sm", "md"]}
              sx={{
                "span.chakra-switch__track": {
                  bg: "transparent",
                },
                "span.chakra-switch__thumb": {
                  bg: "white",
                },
              }}
            />
          </Box>
          <Text fontWeight="bold" fontSize={["xs", "md"]}>
            {t("game.clue.semantic")}
          </Text>
        </Flex>
      </Box>

      {/* Compteur et contrôle des indices */}
      <Box position="absolute" top={[1, 2]} right={[2, 4]} zIndex={10}>
        <Flex
          align="center"
          gap={[1, 4]}
          bg={colors.guessBg}
          p={[1, 3]}
          borderRadius="md"
          boxShadow="md"
          fontSize={["xs", "md"]}
        >
          <Text fontWeight="bold" fontSize={["xs", "md"]}>
            {foundLyricsAlpha} / {totalLyricsAlpha}
          </Text>
          <Box position="relative">
            <IconButton
              icon={<FaLightbulb />}
              onClick={handleHelp}
              variant="outline"
              size={["xs", "md"]}
              colorScheme="teal"
              aria-label={t("game.clue.get")}
              isDisabled={clues <= 0}
            />
            <Box
              position="absolute"
              top={-1}
              right={-1}
              bg="teal.500"
              color="white"
              borderRadius="full"
              w={[3, 5]}
              h={[3, 5]}
              display="flex"
              alignItems="center"
              justifyContent="center"
              fontSize="2xs"
            >
              {clues}
            </Box>
          </Box>
          {clues === 0 && (
            <Button
              size="xs"
              bgColor={colors.tealButtonBg}
              _hover={{ bgColor: colors.tealButtonBgHover }}
              onClick={handleBuyClues}
              isDisabled={trophies < CLUE_COST_TROPHIES}
              variant="solid"
              fontSize={["2xs", "xs", "sm"]}
            >
              {t("game.clue.buy")}{" "} {N_CLUE_BUY} 💡{" "}{CLUE_COST_TROPHIES}🏆
            </Button>
          )}
        </Flex>
      </Box>

      {/* Titre de la chanson */}
      <Box mb={2} textAlign="center" mt={[14, 20]}>
        <LyricsTitle 
          title={title}
          {...commonProps}
        />
      </Box>

      {/* Artiste */}
      <Box mb={3} textAlign="center">
        <LyricsArtist 
          artist={artist}
          {...commonProps}
        />
      </Box>

      {/* Année de sortie */}
      <LyricsYear song={song} gameMode={gameMode} />

      {/* Lecture YouTube */}
      <YoutubEmbed song={song} gameState={gameState} autoplay={autoplay} />

      {/* Paroles */}
      <Flex 
        justifyContent="center" 
        mt={3} 
        flexDirection={["column", "column", "row"]}
      >
        <LyricsColumn 
          columnLines={leftColumn} 
          position="left" 
          {...commonProps}
        />
        <LyricsColumn 
          columnLines={rightColumn} 
          position="right" 
          {...commonProps}
        />
      </Flex>
    </Box>
  );
});

export default LyricsComponent;