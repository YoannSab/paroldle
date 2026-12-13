import React, { memo } from 'react';
import { Box, Text, Button, Input, HStack, IconButton } from '@chakra-ui/react';
import { FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import { ViewIcon, ViewOffIcon } from '@chakra-ui/icons';
import { useTranslation } from 'react-i18next';
import useColors from '../hooks/useColors';
import { useAppState, useAppDispatch, useAppActions } from '../state/AppStateContext';

// Memoize le ControlBar pour éviter des re-renders inutiles
const ControlBar = memo(({ isListening, toggleListening, isMobile }) => {
  const { t } = useTranslation();
  const colors = useColors();
  const { game, ui } = useAppState();
  const dispatch = useAppDispatch();
  const { patchGame, patchUi, submitWords } = useAppActions();
  const { lastWord, guessList, guessFeedback, gameState, showAllSong } = game;
  const gameMode = game.mode;
  const inputWord = ui.inputWord;
  const setInputWord = (inputWord) => patchUi({ inputWord });
  const setShowHardcorePrompt = (showHardcorePrompt) => patchUi({ showHardcorePrompt });

  const handleClickEnter = () => {
    const trimmed = inputWord.trim();
    if (trimmed) {
      // Découpage sur tout espace, ponctuation de bord retirée :
      // « bonjour, » doit matcher « bonjour ».
      const parts = trimmed.split(/\s+/)
        .map((part) => part.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
        .filter(Boolean);
      submitWords(parts, { mine: true, broadcast: true });
    }
    patchUi({ inputWord: '' });
  };

  const handleClickShowSong = () => {
    if (!gameState.startsWith('guessing')) {
      patchGame({ showAllSong: !showAllSong });
    }
  };

  const handleAbandon = () => {
    if (gameState === 'guessing_normal') {
      dispatch({ type: 'GAME_STATE_CHANGED', gameState: 'abandonned_normal' });
    } else if (gameState === 'guessing_hardcore') {
      dispatch({ type: 'GAME_STATE_CHANGED', gameState: 'abandonned_hardcore' });
    }
  };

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

export default ControlBar;
