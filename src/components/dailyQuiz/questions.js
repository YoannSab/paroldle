import React, { memo, useCallback, useMemo, useReducer } from 'react';
import { Box, Button, Text, Input, Flex, useToast, Icon, Tag, Alert, AlertIcon, HStack, Image, useBreakpointValue } from '@chakra-ui/react';
import { CheckIcon, CloseIcon } from '@chakra-ui/icons';
import { PiMagnifyingGlassBold } from 'react-icons/pi';
import { useTranslation } from 'react-i18next';
import { isAlphanumeric, matchWord, stringToList } from '../../lyricsUtils';

export const POINTS_CONFIG = {
    qcm: { base: 100, penalty: 30 },
    intruder: { selection: 80, artist: 80 },
    songs: { perSong: 80 },
    general: { skipPenalty: 20 }
};

// État local regroupé en un objet (patch), au lieu de useState éclatés.
const useObjectState = (initial) => useReducer((state, changes) => ({ ...state, ...changes }), initial);

// Constantes - définies en dehors du composant pour éviter des recréations inutiles
const BUTTON_STYLES = {
    variant: 'outline',
    size: ['sm', 'md', 'lg'],
    _hover: { transform: 'scale(1.02)', shadow: 'md' },
    fontSize: ['xs', 'sm', 'md'],
    px: [2, 3, 4],
    py: [1, 2, 3],
    minW: ['60px', '80px', '100px'],
};


// ======================
// MultipleChoiceQuestion
// ======================
export const MultipleChoiceQuestion = memo(({ options, correctAnswer, onAnswer, userAnswer, questionType }) => {
    const toast = useToast();
    const [{ attempts, triedOptions, selectedOption, showFeedback }, setState] =
        useObjectState({ attempts: 0, triedOptions: [], selectedOption: null, showFeedback: false });
    const { t } = useTranslation();

    // Utiliser directement les arrays pour les breakpoints
    const gapSize = useBreakpointValue({ base: 2, md: 3, lg: 4 });
    const flagSize = useBreakpointValue({ base: 4, md: 5, lg: 6 });


    const handleOptionClick = useCallback((option) => {
        if (userAnswer || triedOptions.includes(option)) return;
        const isCorrect = option === correctAnswer;
        const newAttempts = attempts + 1;
        setState({ triedOptions: [...triedOptions, option], selectedOption: option, attempts: newAttempts, showFeedback: true });
        
        let points = 0;
        if (isCorrect) {
            points = POINTS_CONFIG.qcm.base - (attempts * POINTS_CONFIG.qcm.penalty);
            onAnswer(option, points, 1);
        } else if (!isCorrect && attempts >= 2) {
            onAnswer(option, 0, -1);
        }
        
        setTimeout(() => setState({ showFeedback: false }), 1500);
        toast({
            title: isCorrect
                ? t("quiz.feedback.correctWithPoints", { points })
                : t("quiz.feedback.wrongWithAttempts", { count: 3 - newAttempts }),
            status: isCorrect ? 'success' : attempts >= 2 ? 'error' : 'warning',
            duration: 2000,
            isClosable: true,
        });
    }, [attempts, triedOptions, correctAnswer, onAnswer, toast, userAnswer, t, setState]);

    const customCountryFlag = useCallback((code) =>
        <Image src={`https://flagsapi.com/${code}/flat/64.png`} alt="" boxSize={flagSize} mr={1} />,
        [flagSize]
    );

    return (
        <Flex wrap="wrap" gap={gapSize} justify="center" width="100%">
            {options.map((option, idx) => {
                const isSelected = userAnswer === option;
                const isCorrect = option === correctAnswer;
                let colorScheme = 'gray';
                
                if (userAnswer) {
                    colorScheme = isCorrect ? 'green' : isSelected ? 'red' : 'gray';
                } else if (showFeedback) {
                    colorScheme = option === selectedOption && !isCorrect ? 'red' : 'gray';
                }
                
                return (
                    <Button
                        key={idx}
                        {...BUTTON_STYLES}
                        colorScheme={colorScheme}
                        onClick={() => handleOptionClick(option)}
                        isDisabled={!!userAnswer}
                        leftIcon={questionType === 'country' ? customCountryFlag(option) : null}
                    >
                        {option}
                    </Button>
                );
            })}
        </Flex>
    );
});

// =================
// ImageQuestion
// =================
export const ImageQuestion = memo(({ options, correctAnswer, onAnswer, userAnswer }) => {
    const toast = useToast();
    const [{ attempts, triedTitles, selectedOption, showFeedback }, setState] =
        useObjectState({ attempts: 0, triedTitles: [], selectedOption: null, showFeedback: false });
    const { t } = useTranslation();

    // Utiliser directement les arrays pour les breakpoints
    const imageSize = useBreakpointValue({ base: "100px", sm: "120px", md: "150px" });
    const gapSize = useBreakpointValue({ base: 2, sm: 4, md: 6 });
    const padding = useBreakpointValue({ base: 2, sm: 3, md: 4 });
    const borderWidth = useBreakpointValue({ base: "2px", sm: "2px", md: "3px" });
    const iconSize = useBreakpointValue({ base: 4, sm: 5, md: 6 });
    const fontSize = useBreakpointValue({ base: "xs", sm: "sm", md: "md" });
    const boxPadding = useBreakpointValue({ base: 1, sm: 1.5, md: 2 });

    const handleSelect = useCallback((option) => {
        if (userAnswer || triedTitles.includes(option.title)) return;
        const isCorrect = option.title === correctAnswer.title;
        const newAttempts = attempts + 1;
        setState({ triedTitles: [...triedTitles, option.title], selectedOption: option, attempts: newAttempts, showFeedback: true });
        
        let points = 0;
        if (isCorrect) {
            points = POINTS_CONFIG.qcm.base - (attempts * POINTS_CONFIG.qcm.penalty);
            onAnswer(option, points, 1);
        } else if (!isCorrect && attempts >= 2) {
            onAnswer(option, 0, -1);
        }
        
        toast({
            title: isCorrect
                ? t("quiz.feedback.correctWithPoints", { points })
                : t("quiz.feedback.wrongWithAttempts", { count: 3 - newAttempts }),
            status: isCorrect ? 'success' : attempts >= 2 ? 'error' : 'warning',
            duration: 2000,
        });

        setTimeout(() => setState({ showFeedback: false }), 1500);
    }, [attempts, triedTitles, correctAnswer, onAnswer, toast, userAnswer, t, setState]);

    return (
        <Flex
            wrap="wrap"
            gap={gapSize}
            justify="center"
            p={padding}
            width="100%"
        >
            {options.map((option, idx) => {
                const isCorrect = option.title === correctAnswer.title;
                const isSelected = selectedOption?.title === option.title;
                let borderColor = 'gray.200';
                
                if (userAnswer) {
                    borderColor = isCorrect ? 'green.500' : isSelected ? 'red.500' : 'gray.200';
                } else if (showFeedback) {
                    borderColor = option.title === selectedOption?.title && !isCorrect ? 'red.500' : 'gray.200';
                }
                
                return (
                    <Box
                        as="button"
                        type="button"
                        aria-label={option.title}
                        aria-pressed={isSelected}
                        key={idx}
                        borderWidth={borderWidth}
                        borderColor={borderColor}
                        borderRadius="lg"
                        p={boxPadding}
                        onClick={() => handleSelect(option)}
                        cursor={userAnswer ? 'default' : 'pointer'}
                        _hover={{ shadow: userAnswer ? 'none' : 'md' }}
                        position="relative"
                        width={["45%", "40%", "auto"]}
                        minWidth={["130px", "150px", "170px"]}
                    >
                        <Image
                            src={option.image}
                            alt={option.title}
                            boxSize={imageSize}
                            objectFit="cover"
                            borderRadius="md"
                            opacity={userAnswer && !isCorrect ? 0.5 : 1}
                            mx="auto"
                        />
                        {isCorrect && userAnswer && (
                            <Icon
                                as={CheckIcon}
                                position="absolute"
                                top={1}
                                right={1}
                                bg="green.500"
                                color="white"
                                borderRadius="full"
                                p={1}
                                boxSize={iconSize}
                            />
                        )}
                        <Text
                            mt={1}
                            textAlign="center"
                            fontWeight="semibold"
                            fontSize={fontSize}
                            noOfLines={2}
                        >
                            {option.title}
                        </Text>
                    </Box>
                );
            })}
        </Flex>
    );
});

// ===================================
// WordByWordLyricsInput (free-text)
// ===================================
export const WordByWordLyricsInput = memo(({ correctAnswers, labels, onComplete, userAnswer, isVictorious }) => {
    const toast = useToast();
    const { t } = useTranslation();

    // Calculer l'état initial une seule fois
    const initialTitlesState = useMemo(() => (
        userAnswer ? userAnswer.titlesState :
            correctAnswers.map(title =>
                stringToList(title)
                    .filter(w => w !== '\n')
                    .map(w => ({
                        word: w,
                        found: !isAlphanumeric(w),
                        partial: '',
                        isAlphanumeric: isAlphanumeric(w)
                    }))
            )
    ), [correctAnswers, userAnswer]);

    const [{ titlesState, input }, setState] = useObjectState({ titlesState: initialTitlesState, input: '' });
    // Hook appelé au niveau du composant, jamais dans le JSX.
    const inputPlaceholder = useBreakpointValue({ base: t("game.wordPlaceholderShort"), md: t("quiz.enterWord") });
    const setInput = useCallback((input) => setState({ input }), [setState]);
    // Dérivé, pas un état synchronisé par effet.
    const titlesFound = useMemo(
        () => titlesState.map(titleWords => titleWords.every(item => item.found)),
        [titlesState]
    );

    const handleSubmit = useCallback((e) => {
        e?.preventDefault();
        const guess = input.trim();
        if (!guess) return;

        let foundAny = false;
        let updatedState = [...titlesState];

        guess.split(' ').forEach(word => {
            updatedState = updatedState.map(titleWords =>
                titleWords.map(item => {
                    if (item.found) return item;
                    const res = matchWord(word, item.word);
                    if (res.match) {
                        foundAny = true;
                        return { ...item, found: true, partial: '' };
                    }
                    if (res.syntaxicSim >= 0.7) {
                        foundAny = true;
                        return { ...item, partial: word };
                    }
                    return item;
                })
            );
        });
        
        setState({ titlesState: updatedState, input: '' });
        toast({
            title: foundAny ? t("quiz.feedback.correctWord") : t("quiz.feedback.wrong"),
            status: foundAny ? "success" : "error",
            duration: 1000,
        });

        // Complétion calculée dans le handler (avant : un useEffect sur
        // titlesState, avec titlesFound synchronisé à la main).
        const newTitlesFound = updatedState.map(titleWords => titleWords.every(item => item.found));
        const newlyFoundCount = newTitlesFound.filter((found, i) => !titlesFound[i] && found).length;
        if (newlyFoundCount > 0 && !userAnswer?.isFinished) {
            const pointsWon = newlyFoundCount * POINTS_CONFIG.songs.perSong;
            toast({
                title: t(labels ? "quiz.feedback.artistFound" : "quiz.feedback.titleFound", { points: pointsWon }),
                status: "success",
                duration: 2000,
            });
            const allFound = newTitlesFound.every(Boolean);
            onComplete(
                { titlesState: updatedState, isFinished: allFound },
                pointsWon,
                allFound ? (isVictorious !== undefined ? (isVictorious ? 1 : -2) : 1) : 0
            );
        }
    }, [input, titlesState, titlesFound, labels, onComplete, isVictorious, toast, t, userAnswer, setState]);

    const handleSkip = useCallback(() => {
        const status = isVictorious 
            ? -2 
            : titlesFound.every(found => !found) ? -1 : -2;
            
        onComplete({ titlesState, isFinished: true }, 0, status);
    }, [onComplete, titlesState, titlesFound, isVictorious]);

    return (
        <Box textAlign="center">
            <Box display="inline-block" textAlign="left" maxWidth="100%">
                <Flex direction="column" gap={[2, 4]}>
                    {titlesState.map((title, i) => (
                        <HStack spacing={[2, 4]} key={i}>
                            <Icon
                                as={titlesFound[i] 
                                    ? CheckIcon 
                                    : userAnswer?.isFinished ? CloseIcon : PiMagnifyingGlassBold}
                                boxSize={[3, 4]}
                                color={titlesFound[i] 
                                    ? 'green.500' 
                                    : userAnswer?.isFinished ? 'red.500' : 'gray.500'}
                            />
                            <Text fontSize={['sm', 'lg']} fontWeight={['normal', 'bold']}>
                                {i + 1}.
                            </Text>
                            {labels && labels[i] && (
                                <Text fontSize={['sm', 'lg']} fontWeight={['normal', 'bold']}>
                                    {labels[i]} :
                                </Text>
                            )}
                            <Flex wrap="wrap" gap={2}>
                                {title.map((word, j) => (
                                    word.isAlphanumeric ? (
                                        <Tag
                                            key={j}
                                            colorScheme={userAnswer?.isFinished 
                                                ? (word.found ? 'green' : 'red') 
                                                : word.found ? 'green' : word.partial ? 'orange' : 'cyan'}
                                            width={word.partial && !word.found && !userAnswer?.isFinished 
                                                ? `${Math.max(word.partial.length + 2, word.word.length + 1)}ch` 
                                                : `${(word.word.length + 2)}ch`}
                                            justifyContent="center"
                                            fontSize={['sm', 'lg']}
                                        >
                                            {word.found || userAnswer?.isFinished ? word.word : word.partial || ''}
                                        </Tag>
                                    ) : (
                                        <Text key={j} fontSize={['sm', 'lg']}>
                                            {word.word}
                                        </Text>
                                    )
                                ))}
                            </Flex>
                        </HStack>
                    ))}
                </Flex>
                <Flex mt={[2, 4]} align="center" justify="center" gap={2}>
                    <Input
                        aria-label={t("quiz.enterWord")}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={inputPlaceholder}
                        variant="filled"
                        size={['xs', 'sm', 'md']}
                        onKeyDown={(e) => e.key === 'Enter' && handleSubmit(e)}
                        isDisabled={titlesFound.every(Boolean) || userAnswer?.isFinished}
                    />
                    <Button
                        type="submit"
                        colorScheme="blue"
                        size={['xs', 'sm', 'md']}
                        isDisabled={titlesFound.every(Boolean) || userAnswer?.isFinished}
                        onClick={handleSubmit}
                    >
                        {t("quiz.validate")}
                    </Button>
                        
                    {!userAnswer?.isFinished && !titlesFound.every(Boolean) && (
                        <Button 
                        onClick={handleSkip} 
                        colorScheme="yellow" 
                        size={['xs', 'sm', 'md']}
                        isDisabled={titlesFound.every(Boolean) || userAnswer?.isFinished}
                        >
                            {t("quiz.skip")}
                        </Button>
                    )}
                </Flex>
            </Box>
        </Box>
    );
});

// ===================
// IntruderQuestion
// ===================
export const IntruderQuestion = memo(({ question, onAnswer, userAnswer }) => {
    const toast = useToast();
    const [{ selectedTracks, attempts, showArtists, showFeedback, victorious }, setState] =
        useObjectState({ selectedTracks: userAnswer?.selectedTracks || [], attempts: 0, showArtists: false, showFeedback: false, victorious: false });
    const { t } = useTranslation();
    
    const correctTracks = useMemo(() => question.correctAnswers.map(a => a.track), [question]);
    const maxAttempts = 2;

    const validateSelection = useCallback((selection) => {
        if (userAnswer) return;
        
        if (selection.length !== 2) {
            toast({ title: t("quiz.selectTwoTracks"), status: "warning" });
            return;
        }
        
        const newAttempts = attempts + 1;
        const correctCount = selection.filter(t => correctTracks.includes(t)).length;
        
        if (correctCount === correctTracks.length) {
            const attemptMultiplier = 1 - (0.5 * (newAttempts - 1));
            const selectionPoints = Math.round(POINTS_CONFIG.intruder.selection * attemptMultiplier);
            
            toast({
                title: t("quiz.feedback.correctWithPts", { points: selectionPoints }),
                status: "success",
                duration: 2000
            });
            
            setState({ attempts: newAttempts, selectedTracks: selection, showArtists: true, victorious: true });
            onAnswer({ selectedTracks: selection, artistGuesses: undefined }, selectionPoints, 0);
        } else {
            const remainingAttempts = maxAttempts - newAttempts;
            
            if (remainingAttempts > 0) {
                toast({
                    title: t("quiz.feedback.wrongWithAttempts", { count: remainingAttempts }),
                    status: "warning",
                    duration: 2000,
                });

                setState({ attempts: newAttempts, selectedTracks: selection, showFeedback: true });
            } else {
                toast({
                    title: t("quiz.feedback.wrong"),
                    status: "error",
                    duration: 2000
                });
                
                setState({ attempts: newAttempts, selectedTracks: selection, showArtists: true });
                onAnswer({ selectedTracks: selection, artistGuesses: undefined }, 0, 0);
            }
        }
    }, [attempts, correctTracks, onAnswer, toast, userAnswer, t, setState]);


    return (
        <Box>
            <Flex wrap="wrap" gap={[2, 4, 6]} justify="center" mb={[2, 4]}>
                {question.options.map((track, i) => {
                    let colorScheme = 'gray';
                    
                    if (showArtists || userAnswer) {
                        colorScheme = correctTracks.includes(track) ? 'green' : 'red';
                    } else if (showFeedback) {
                        colorScheme = selectedTracks.includes(track)
                            ? (correctTracks.includes(track) ? 'green' : 'red')
                            : 'gray';
                    } else {
                        colorScheme = selectedTracks.includes(track) ? "cyan" : "gray";
                    }
                    
                    return (
                        <Button
                            key={i}
                            onClick={() => {
                                if (userAnswer || showArtists) return;
                                if (selectedTracks.includes(track)) {
                                    setState({ showFeedback: false, selectedTracks: selectedTracks.filter(t => t !== track) });
                                    return;
                                }
                                if (selectedTracks.length >= 2) {
                                    toast({ title: t("quiz.selectTwoTracks"), status: "warning" });
                                    return;
                                }
                                const selection = [...selectedTracks, track];
                                // Validation dans le handler dès la 2e sélection
                                // (avant : un useEffect qui revalidait aussi au
                                // simple clic de désélection après un échec).
                                if (selection.length === 2 && attempts < maxAttempts) {
                                    validateSelection(selection);
                                } else {
                                    setState({ showFeedback: false, selectedTracks: selection });
                                }
                            }}
                            colorScheme={colorScheme}
                            _hover={{ transform: 'scale(1.02)', shadow: 'md' }}
                            borderWidth={selectedTracks.includes(track) ? "4px" : "1px"}
                            variant="solid"
                            isDisabled={!!userAnswer}
                            aria-pressed={selectedTracks.includes(track)}
                            leftIcon={colorScheme === 'green' ? <CheckIcon /> : colorScheme === 'red' ? <CloseIcon /> : null}
                            {...BUTTON_STYLES}
                        >
                            {track}
                        </Button>
                    );
                })}
            </Flex>
            {(showArtists || userAnswer) && (
                <Box>
                    <Alert 
                        status="info"
                        mb={[2, 4]}
                        size={["sm", "md"]}
                    >
                        <AlertIcon />
                        {t("quiz.identifyArtists")}
                    </Alert>

                    <WordByWordLyricsInput
                        correctAnswers={question.correctAnswers.map(a => a.artist)}
                        labels={question.correctAnswers.map(a => a.track)}
                        onComplete={(a, p, s) => onAnswer({ selectedTracks, artistGuesses: a }, p, s)}
                        isVictorious={victorious}
                        userAnswer={userAnswer?.artistGuesses}
                    />
                </Box>
            )}
        </Box>
    );
});

// Composant pour saisir le nom du joueur
export const PlayerNameInput = memo(({ playerName, setPlayerName }) => {
    const { t } = useTranslation();

    return (
        <Input
            aria-label={t("quiz.yourName")}
            maxLength={30}
            placeholder={t("quiz.yourName")}
            size={['sm', 'md', 'lg']}
            variant="filled"
            focusBorderColor="blue.500"
            _placeholder={{ color: 'gray.500' }}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
        />
    );
});

