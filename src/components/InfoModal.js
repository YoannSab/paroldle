import React, { memo, useCallback, useMemo } from 'react';
import {
    Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton,
    ModalBody, ModalFooter, Text, Switch,
    HStack, Button, VStack, Icon, useColorMode,
    Divider, IconButton, useBreakpointValue
} from "@chakra-ui/react";
import { FaMoon, FaSun, FaTrophy } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import useColors from "../hooks/useColors";
import { setLocalStorageItem } from "../hooks/useLocalStorage";
import { useAppState, useAppActions } from "../state/AppStateContext";

// Sous-composants mémorisés pour éviter les re-renders inutiles
const GameModeDescription = memo(({ title, icon, description, colors, padding, spacing, textSize }) => (
  <VStack spacing={spacing} align="start" p={padding} borderRadius="md" bg={colors.backgroundLight} boxShadow="md">
    <Text fontWeight="bold" fontSize={textSize}>
      {icon} {title}
    </Text>
    <Text fontSize={textSize}>
      {description}
    </Text>
  </VStack>
));

const SettingsControls = memo(({ 
  t, 
  colorMode, 
  toggleColorMode, 
  i18n, 
  handleSwitchLanguage, 
  spacing, 
  textSize, 
  buttonSize 
}) => {
  const { ui: { autoplay } } = useAppState();
  const { patchUi } = useAppActions();
  const setAutoplay = (autoplay) => patchUi({ autoplay });
  return (
  <VStack spacing={spacing} align="center">
    <HStack spacing={spacing}>
      <Text fontSize={textSize} fontWeight="medium">🎧 {t("settings.autoplay")}</Text>
      <Switch
        aria-label={t("settings.autoplay")}
        id="autoplay"
        isChecked={autoplay}
        onChange={(e) => setAutoplay(e.target.checked)}
        colorScheme="blue"
        size={buttonSize}
      />
    </HStack>

    <HStack spacing={spacing}>
      <Text fontSize={textSize} fontWeight="medium">🎨 {t("settings.theme")}</Text>
      <IconButton
        aria-label={t("settings.theme")}
        icon={<Icon as={colorMode === "light" ? FaMoon : FaSun} />}
        onClick={toggleColorMode}
        colorScheme={colorMode === "light" ? "purple" : "yellow"}
        size={buttonSize}
      />
    </HStack>

    <HStack spacing={spacing}>
      <Text fontSize={textSize} fontWeight="medium">🌍 {t("settings.language")}</Text>
      <Button onClick={handleSwitchLanguage} colorScheme="blue" size={buttonSize}>
        {i18n.language === "fr" ? "🇬🇧 English" : "🇫🇷 Français"}
      </Button>
    </HStack>
  </VStack>
  );
});

// Composant principal
const ParoldleModal = memo(() => {
  const { ui } = useAppState();
  const { patchUi } = useAppActions();
  const isOpen = ui.showInfoModal;
  const onClose = () => patchUi({ showInfoModal: false });
  const { colorMode, toggleColorMode } = useColorMode();
  const colors = useColors();
  const { t, i18n } = useTranslation();
    
  // Utiliser directement des arrays pour les breakpoints
  const modalSize = useBreakpointValue(["sm", "md", "lg"]);
  const headerSize = useBreakpointValue(["xl", "2xl", "3xl"]);
  const textSize = useBreakpointValue(["sm", "md", "md"]);
  const titleSize = useBreakpointValue(["md", "lg", "xl"]);
  const spacing = useBreakpointValue([2, 3, 4]);
  const padding = useBreakpointValue([2, 3, 4]);
  const buttonSize = useBreakpointValue(["sm", "md", "md"]);

  // Mémoriser la fonction de changement de langue
  const handleSwitchLanguage = useCallback(() => {
    const newLanguage = i18n.language === "fr" ? "en" : "fr";
    i18n.changeLanguage(newLanguage);
    setLocalStorageItem('paroldle_language', newLanguage);
  }, [i18n]);

  // Mémoriser les descriptions des modes de jeu avec composants spécialisés
  const gameModeProps = useMemo(() => ({
    colors,
    padding,
    spacing,
    textSize
  }), [colors, padding, spacing, textSize]);

  // Mémoriser les props pour les contrôles de paramètres
  const settingsProps = useMemo(() => ({
    t,
    colorMode,
    toggleColorMode,
    i18n,
    handleSwitchLanguage,
    spacing,
    textSize,
    buttonSize
  }), [t, colorMode, toggleColorMode, i18n, handleSwitchLanguage, spacing, textSize, buttonSize]);

  // Mémoriser le contenu enrichi des descriptions
  const dailyDescription = useMemo(() => (
    <>
      {t("modes.dailyDescription.findSong")} !{" "}
      {t("modes.dailyDescription.quiz")} 🎯.{" "}
      {t("modes.dailyDescription.leaderboard")} 🏆.
    </>
  ), [t]);

  const classicDescription = useMemo(() => (
    <>
      {t("modes.classicDescription.findThe")} <Text as="span" fontWeight="bold" color="blue.300">{t("home.intro.songTitles")}</Text> {t("home.intro.fromTheLyrics")}.{" "}
      {t("modes.classicDescription.switchTo")} <Text as="span" fontWeight="bold" color="red.400">{t("modes.hardcore")} 🔥</Text> {t("modes.classicDescription.guessLyrics")}.
    </>
  ), [t]);

  const noplpDescription = useMemo(() => (
    <>
      {t("modes.noplpDescription.selectSong")} {t("modes.noplpDescription.tryToFind")} <Text as="span" fontWeight="bold" color="blue.300">{t("modes.noplpDescription.allLyrics")}</Text> !{" "}
    </>
  ), [t]);

  const battleDescription = useMemo(() => (
    <>
      {t("modes.battleDescription.duel")} !{" "}
      {t("modes.battleDescription.beFirst")} <Text as="span" fontWeight="bold" color="blue.300">{t("home.intro.songTitles")}</Text>{" "}
      {t("modes.battleDescription.winAndSteal")} 🏆
    </>
  ), [t]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={modalSize} isCentered>
      <ModalOverlay />
      <ModalContent borderRadius="lg" boxShadow="2xl" mx={2}>
        <ModalHeader textAlign="center" fontSize={headerSize} fontWeight="bold">
          🎵 {t("home.hero.welcome")} <Text as="span" color="blue.300">Paroldle</Text> 🎶
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack spacing={spacing} align="stretch">
            <Text fontSize={textSize}>
              {t("home.intro.guessThe")} <Text as="span" fontWeight="bold" color="blue.300">{t("home.intro.songTitles")}</Text> {t("home.intro.fromTheLyrics")} !{" "}
              {t("home.intro.moreTitles")}, {t("home.intro.moreTrophies")} <Icon as={FaTrophy} color="yellow.400" /> {t("home.intro.unlockSongs")} ! 🏆
            </Text>
            <Text fontSize={textSize}>
              {t("home.intro.inviteFriends")} <Text as="span" fontWeight="bold" color="blue.300">{t("home.intro.helpYouOut")}</Text> 🤝 {t("home.intro.playTogether")} !{" "}
              {t("home.intro.challengeIn")} <Text as="span" fontWeight="bold" color="blue.300">{t("modes.battle")}</Text> {t("home.intro.stealTrophies")} 🏆
            </Text>

            <Text fontWeight="bold" fontSize={titleSize} textAlign="center" color="blue.400">
              🎮 {t("home.modesTitle")}
            </Text>

            {/* Modes de jeu */}
            <GameModeDescription 
              title={t("modes.daily")}
              icon="📅"
              description={dailyDescription}
              {...gameModeProps}
            />

            <GameModeDescription 
              title={t("modes.classic")}
              icon="🎼"
              description={classicDescription}
              {...gameModeProps}
            />

            <GameModeDescription 
              title={t("modes.noplp")}
              icon="⚔️"
              description={noplpDescription}
              {...gameModeProps}
            />

            <GameModeDescription 
              title={t("modes.battle")}
              icon="🎵"
              description={battleDescription}
              {...gameModeProps}
            />

            <Divider borderWidth={2} borderColor={colors.text} width="80%" mx="auto" my={spacing} />

            {/* Paramètres */}
            <VStack spacing={spacing} align="stretch">
              <Text fontWeight="bold" fontSize={titleSize} textAlign="center">
                ⚙️ {t("settings.title")}
              </Text>

              <SettingsControls {...settingsProps} />
            </VStack>
          </VStack>
        </ModalBody>
        <ModalFooter justifyContent="center">
          <Button onClick={onClose} colorScheme="blue" borderRadius="full" size={buttonSize}>
            🎶 {t("home.playNow")} !
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
});

export default ParoldleModal;