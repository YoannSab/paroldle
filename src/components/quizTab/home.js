import React, { memo, useCallback } from 'react';
import {
    Heading, Flex, Button, Badge, Tooltip, Icon,
    VStack, Card, CardBody, useColorModeValue, } from '@chakra-ui/react';
import { FaMusic, FaQuestionCircle } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';

import { UserStatistics } from './stats';
import { useAppState, useAppDispatch, useAppActions } from '../../state/AppStateContext';
// Composant pour les boutons de jeu
const GameButtons = memo(({ hasPlayedToday }) => {
    const dispatch = useAppDispatch();
    const { patchGame } = useAppActions();
    const setIsReady = useCallback((isReady) => patchGame({ isReady }), [patchGame]);
    const setDailySongOrQuiz = useCallback((view) =>
        dispatch({ type: 'DAILY_VIEW_CHANGED', view }), [dispatch]);
    const buttonBgSong = useColorModeValue("blue.500", "blue.600");
    const buttonBgQuiz = useColorModeValue("purple.500", "purple.600");
    const buttonHoverBgSong = useColorModeValue("blue.600", "blue.700");
    const buttonHoverBgQuiz = useColorModeValue("purple.600", "purple.700");
    const { t } = useTranslation();
    
    const handleSongClick = useCallback(() => {
        setIsReady(false);
        setDailySongOrQuiz('song');
        setTimeout(() => setIsReady(true), 500);
    }, [setIsReady, setDailySongOrQuiz]);
    
    const handleQuizClick = useCallback(() => {
        setDailySongOrQuiz('quiz');
    }, [setDailySongOrQuiz]);
    
    return (
        <Card w="full" mb={[3, 4, 6]}>
            <CardBody px={[2, 3, 5]} py={[2, 3, 5]}>
                <Flex direction="column" gap={[2, 3, 4]}>
                    <Button
                        onClick={handleSongClick}
                        bg={buttonBgSong}
                        color="white"
                        _hover={{ bg: buttonHoverBgSong }}
                        size={["md", "lg"]}
                        height={["40px", "50px", "60px"]}
                        leftIcon={<Icon as={FaMusic} boxSize={[3, 4, 5]} />}
                        borderRadius="lg"
                        boxShadow="md"
                        fontSize={["sm", "md"]}
                    >
                        {t("daily.todaysSong")}
                    </Button>

                    <Tooltip 
                        label={!hasPlayedToday ? t("daily.unlockQuizHint") : ""} 
                        hasArrow
                        placement="bottom"
                    >
                        <Button
                            onClick={handleQuizClick}
                            isDisabled={!hasPlayedToday}
                            bg={buttonBgQuiz}
                            color="white"
                            _hover={{ bg: buttonHoverBgQuiz }}
                            size={["md", "lg"]}
                            height={["40px", "50px", "60px"]}
                            leftIcon={<Icon as={FaQuestionCircle} boxSize={[3, 4, 5]} />}
                            borderRadius="lg"
                            boxShadow="md"
                            opacity={!hasPlayedToday ? 0.6 : 1}
                            fontSize={["sm", "md"]}
                        >
                            {t("daily.todaysQuiz")}
                        </Button>
                    </Tooltip>
                </Flex>
            </CardBody>
        </Card>
    );
});

// Composant TabContent pour la page d'accueil
export const HomeTabContent = memo(({ hasPlayedToday }) => {
    const { daily } = useAppState();
    const dailyScores = daily.scores;
    const dailyTotalPoints = daily.totalPoints;
    const { t } = useTranslation();
    
    return (
        <VStack spacing={[3, 4, 6]}>
            <Heading as="h3" size={["md", "lg"]} mb={[1, 2]} textAlign="center">
                {t("daily.totalScore")}
                <Badge 
                    colorScheme="blue" 
                    ml={2} 
                    fontSize={["lg", "xl", "2xl"]} 
                    transform="translateY(-2px)"
                >
                    {dailyTotalPoints} pts
                </Badge>
            </Heading>

            <GameButtons hasPlayedToday={hasPlayedToday} />

            <Heading 
                as="h3" 
                size={["sm", "md"]} 
                mb={[1, 2]} 
                alignSelf="flex-start"
            >
                📊 {t("daily.statistics.title")}
            </Heading>

            <UserStatistics dailyScores={dailyScores} />
        </VStack>
    );
});

