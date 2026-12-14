import React, { memo, useMemo } from 'react';
import {
    Box, Heading, Text, Flex, Icon,
    VStack, CircularProgress, CircularProgressLabel, SimpleGrid,
    Card, CardBody, useColorModeValue, StatNumber, Stat,
} from '@chakra-ui/react';
import { CalendarIcon } from '@chakra-ui/icons';
import { FaFire, FaChartLine, FaMusic, FaQuestionCircle } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';

// Composant pour les cartes de statistiques
const StatCard = memo(({ icon, title, value, helpText, color }) => {
    const bgColor = useColorModeValue("white", "gray.700");
    const borderColor = useColorModeValue(`${color}.200`, `${color}.800`);
    const iconColor = useColorModeValue(`${color}.500`, `${color}.300`);

    return (
        <Card
            borderLeft="4px solid"
            borderColor={borderColor}
            bg={bgColor}
            boxShadow="md"
            borderRadius="lg"
            transition="transform 0.3s"
            _hover={{ transform: "translateY(-5px)", boxShadow: "lg" }}
            h="100%"
        >
            <CardBody py={[2, 3, 4]} px={[2, 3, 5]}>
                <Flex 
                    align="center" 
                    flexDirection={["column", "row"]}
                    gap={[1, 2]}
                >
                    <Icon as={icon} color={iconColor} boxSize={[4, 5, 6]} mr={[0, 2]} />
                    <Text 
                        fontWeight="medium" 
                        color="gray.500" 
                        fontSize={["xs", "sm"]}
                        textAlign={["center", "left"]}
                    >
                        {title}
                    </Text>
                </Flex>
                <Stat>
                    <Flex 
                        align="baseline" 
                        gap={1} 
                        justifyContent={["center", "flex-start"]}
                    >
                        <StatNumber fontSize={["lg", "xl", "2xl"]} fontWeight="bold">{value}</StatNumber>
                        {helpText && (
                            <Text 
                                fontSize={["2xs", "xs"]} 
                                color="gray.500" 
                                alignSelf="flex-end" 
                                mb={1}
                            >
                                {helpText}
                            </Text>
                        )}
                    </Flex>
                </Stat>
            </CardBody>
        </Card>
    );
});

// Composant pour la bannière de streak
const StreakBanner = memo(({ streak, maxStreak }) => {
    const { t } = useTranslation();
    
    return (
        <Box
            p={[3, 4]}
            mb={[3, 4, 6]}
            borderRadius="lg"
            bg={useColorModeValue("blue.50", "blue.900")}
            borderWidth="1px"
            borderColor={useColorModeValue("blue.200", "blue.600")}
        >
            <Flex 
                align="center" 
                justify="space-between"
                direction={["column", "row"]}
                gap={[2, 0]}
            >
                <VStack 
                    align={["center", "flex-start"]} 
                    spacing={0}
                    mb={[2, 0]}
                >
                    <Text 
                        fontSize={["xs", "sm"]} 
                        color="gray.500"
                        textAlign={["center", "left"]}
                    >
                        {t("daily.statistics.streak")}
                    </Text>
                    <Flex align="center">
                        <Icon as={FaFire} color="red.500" mr={2} boxSize={[4, 5]} />
                        <Heading size={["lg", "xl"]}>{streak}</Heading>
                    </Flex>
                </VStack>

                <CircularProgress
                    value={(streak / 30) * 100}
                    color="red.400"
                    thickness="12px"
                    size={["60px", "70px", "80px"]}
                >
                    <CircularProgressLabel fontWeight="bold">{streak}</CircularProgressLabel>
                </CircularProgress>
            </Flex>
        </Box>
    );
});

// Composant Statistiques
export const UserStatistics = memo(({ dailyScores }) => {
    const { t } = useTranslation();

    // Calculer les statistiques à partir des scores quotidiens
    const stats = useMemo(() => {
        const entries = Object.entries(dailyScores || {});

        if (entries.length === 0) {
            return {
                totalDays: 0,
                streak: 0,
                maxStreak: 0,
                maxScore: 0,
                avgScore: 0,
                avgWords: 0
            };
        }

        // Trier les entrées par date
        entries.sort((a, b) => new Date(b[0]) - new Date(a[0]));

        // Calculer le streak actuel
        let currentStreak = 0;
        const today = new Date().toISOString().split('T')[0];
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
        const dayBefore = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];

        if (dailyScores[today]) {
            currentStreak += 1;
        }
        // Vérifier si joué aujourd'hui
        if (dailyScores[yesterday]) {
            currentStreak += 1;

            // Vérifier les jours précédents
            let checkDate = dayBefore;
            let streakBroken = false;

            while (!streakBroken) {
                if (dailyScores[checkDate]) {
                    currentStreak++;
                    // Passer au jour précédent
                    const prevDate = new Date(new Date(checkDate) - 86400000);
                    checkDate = prevDate.toISOString().split('T')[0];
                } else {
                    streakBroken = true;
                }
            }
        }

        // Calculer les autres statistiques
        let totalScore = 0;
        let totalWords = 0;
        let maxScore = 0;

        entries.forEach(([_, entry]) => {
            const score = Number(entry?.quiz?.score) || 0;
            totalScore += score;
            if (score > maxScore) maxScore = score;

            const nGuesses = Number(entry?.song?.nGuesses);
            totalWords += Number.isFinite(nGuesses) ? nGuesses : 0;
        });

        // Plus longue série de jours consécutifs réellement joués
        const playedDays = new Set(entries.map(([date]) => date));
        let maxStreak = 0;
        playedDays.forEach((date) => {
            const previousDay = new Date(new Date(date) - 86400000).toISOString().split('T')[0];
            if (playedDays.has(previousDay)) return; // pas un début de série
            let length = 0;
            let cursor = date;
            while (playedDays.has(cursor)) {
                length++;
                cursor = new Date(new Date(cursor) + 86400000).toISOString().split('T')[0];
            }
            if (length > maxStreak) maxStreak = length;
        });

        return {
            totalDays: entries.length,
            streak: currentStreak,
            maxStreak,
            maxScore,
            avgScore: Math.round(totalScore / entries.length),
            avgWords: Math.round(totalWords / entries.length)
        };
    }, [dailyScores]);

    return (
        <Box width="100%">
            <StreakBanner streak={stats.streak} maxStreak={stats.maxStreak} />

            <SimpleGrid 
                columns={[2]} 
                spacing={[2, 3, 4]} 
                p={[0, 2, 4]}
            >
                <StatCard
                    icon={CalendarIcon}
                    title={t("daily.statistics.daysPlayed")}
                    value={stats.totalDays}
                    color="blue"
                />

                <StatCard
                    icon={FaChartLine}
                    title={t("daily.statistics.maxScore")}
                    value={stats.maxScore}
                    helpText={t("common.pts")}
                    color="purple"
                />

                <StatCard
                    icon={FaQuestionCircle}
                    title={t("daily.statistics.averageScore")}
                    value={stats.avgScore}
                    helpText={t("common.pts")}
                    color="teal"
                />

                <StatCard
                    icon={FaMusic}
                    title={t("daily.statistics.averageWords")}
                    value={stats.avgWords}
                    color="orange"
                />
            </SimpleGrid>
        </Box>
    );
});

