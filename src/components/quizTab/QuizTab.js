import React, { useEffect, useState, useMemo, memo } from 'react';
import { Box, Text, HStack, Icon, VStack, Tabs, TabList, TabPanels, Tab, TabPanel, useColorModeValue } from '@chakra-ui/react';
import { FaTrophy, FaHistory, FaHome } from 'react-icons/fa';
import { ref, onValue } from 'firebase/database';
import { database } from '../../firebase';
import { useTranslation } from 'react-i18next';
import { PodiumDisplay, PlayersTable } from './podium';
import { PersonalHistory } from './history';
import { HomeTabContent } from './home';

// Composant TabContent pour le podium
const PodiumTabContent = memo(({ scores }) => {
    return (
        <VStack spacing={[3, 3, 6]}>
            <PodiumDisplay scores={scores} />
            <PlayersTable scores={scores} />
        </VStack>
    );
});

// Composant TabMenu pour l'onglet
const TabMenu = memo(({ activeIndex, onChange }) => {
    const { t } = useTranslation();
    const activeTabBg = useColorModeValue("blue.50", "blue.900");
    const tabListBg = useColorModeValue("gray.100", "gray.700");
    
    return (
        <TabList 
            bg={tabListBg} 
            borderRadius="xl" 
            p={[0.5, 1]} 
            mb={[2, 3, 4]}
            fontSize={["xs", "sm", "md"]}
        >
            <Tab
                _selected={{ bg: activeTabBg, color: "blue.600", fontWeight: "bold" }}
                borderRadius="lg"
                py={[1.5, 2, 3]}
                px={[1, 2, 3]}
            >
                <HStack spacing={[1, 2]}>
                    <Icon as={FaHome} boxSize={[3, 3.5, 4]} />
                    <Text display={["none", "none", "block"]}>{t("Home")}</Text>
                </HStack>
            </Tab>
            <Tab
                _selected={{ bg: activeTabBg, color: "blue.600", fontWeight: "bold" }}
                borderRadius="lg"
                py={[1.5, 2, 3]}
                px={[1, 2, 3]}
            >
                <HStack spacing={[1, 2]}>
                    <Icon as={FaTrophy} boxSize={[3, 3.5, 4]} />
                    <Text display={["none", "none", "block"]}>Podium</Text>
                </HStack>
            </Tab>
            <Tab
                _selected={{ bg: activeTabBg, color: "blue.600", fontWeight: "bold" }}
                borderRadius="lg"
                py={[1.5, 2, 3]}
                px={[1, 2, 3]}
            >
                <HStack spacing={[1, 2]}>
                    <Icon as={FaHistory} boxSize={[3, 3.5, 4]} />
                    <Text display={["none", "none", "block"]}>{t("History")}</Text>
                </HStack>
            </Tab>
        </TabList>
    );
});

// Composant principal avec onglets (podium/stats/historique/accueil découpés
// dans ./quizTab/* ; seul état local : les scores Firebase du podium).
const QuizTab = memo(({ dailyScores, setDailySongOrQuiz, setIsReady, dailyTotalPoints }) => {
    const [scores, setScores] = useState([]);
    const today = useMemo(() => new Date().toISOString().split('T')[0], []);
    const hasPlayedToday = Boolean(dailyScores[today]);
    const bgColor = useColorModeValue("gray.50", "gray.900");
    const tabBg = useColorModeValue("white", "gray.800");

    useEffect(() => {
        const unsubscribe = onValue(ref(database, `daily_scores/${today}`), (snapshot) => {
            const data = snapshot.val();
            if (data && typeof data === 'object') {
                const scoreArray = Object.entries(data)
                    .filter(([, score]) => score && typeof score === 'object')
                    .map(([playerName, score]) => ({ playerName, score }));
                scoreArray.sort((a, b) => (Number(b.score?.quiz?.score) || 0) - (Number(a.score?.quiz?.score) || 0));
                setScores(scoreArray);
            } else {
                setScores([]);
            }
        }, (error) => console.error("Error listening to daily scores", error));
        return () => unsubscribe();
    }, [today]);

    return (
        <Box p={[1, 3, 6]} borderRadius="lg" bg={bgColor}>
            <Tabs variant="enclosed" colorScheme="blue" isFitted>
                <TabMenu />
                <TabPanels bg={tabBg} borderRadius="xl" boxShadow="xl" p={[2, 3, 4]}>
                    <TabPanel px={0}>
                        <HomeTabContent dailyScores={dailyScores} setDailySongOrQuiz={setDailySongOrQuiz}
                            setIsReady={setIsReady} dailyTotalPoints={dailyTotalPoints} hasPlayedToday={hasPlayedToday} />
                    </TabPanel>
                    <TabPanel px={0}><PodiumTabContent scores={scores} /></TabPanel>
                    <TabPanel px={0}><PersonalHistory dailyScores={dailyScores} /></TabPanel>
                </TabPanels>
            </Tabs>
        </Box>
    );
});

export default QuizTab;
