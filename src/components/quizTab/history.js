import React, { memo, useMemo } from 'react';
import {
    Box, Heading, List, ListItem, Text, Flex, Badge, Icon,
    HStack, useColorModeValue, } from '@chakra-ui/react';
import { FaMusic, FaQuestionCircle } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';

// Composant pour un élément d'historique personnel
const HistoryItem = memo(({ date, entry, index }) => {
    const textColor = useColorModeValue("gray.800", "gray.200");
    const itemBg = useColorModeValue("gray.50", "gray.700");
    const { t } = useTranslation();
    
    const stringDate = (date) => {
        const options = { day: 'numeric', month: 'long' };
        const dateStr = new Date(date + "T12:00:00").toLocaleDateString(navigator.language ?? "fr-FR", options);
        return dateStr;
    };
    
    return (
        <ListItem
            p={[2, 3]}
            borderRadius="md"
            bg={itemBg}
            borderLeft="4px solid"
            borderColor={entry?.song?.status?.includes('hardcore') ? "red.400" : "green.400"}
            transition="all 0.2s"
            _hover={{ transform: "translateX(5px)" }}
        >
            <Flex 
                direction={"column"}
                alignItems={"flex-start"}
                gap={2}
            >
                <Text 
                    fontWeight="bold" 
                    color={textColor} 
                    mr={[0, 5]}
                    fontSize={["sm", "md"]}
                >
                    {stringDate(date)} - {entry?.song?.title?? ""} ({entry?.song?.artist?? ""})
                </Text>
                <Flex 
                    wrap="wrap"
                    gap={[1, 2, 3]}
                    mt={[1, 0]}
                >
                    <Badge
                        colorScheme={entry?.song?.status?.includes('hardcore') ? "red" : "green"}
                        borderRadius="full"
                        px={2}
                        fontSize={["2xs", "xs"]}
                    >
                        {entry?.song?.status?.replace('victory_', '')}
                    </Badge>
                    <Badge 
                        colorScheme="blue" 
                        borderRadius="full" 
                        px={2}
                        fontSize={["2xs", "xs"]}
                    >
                        <HStack spacing={1}>
                            <Icon as={FaMusic} boxSize={[2, 3]} />
                            <Text>{entry?.song?.nGuesses}{" "}{t("common.words")}</Text>
                        </HStack>
                    </Badge>
                    <Badge 
                        colorScheme="purple" 
                        borderRadius="full" 
                        px={2}
                        fontSize={["2xs", "xs"]}
                    >
                        <HStack spacing={1}>
                            <Icon as={FaQuestionCircle} boxSize={[2, 3]} />
                            <Text>{entry?.quiz?.score} pts</Text>
                        </HStack>
                    </Badge>
                </Flex>
            </Flex>
        </ListItem>
    );
});

// Composant pour l'historique personnel
export const PersonalHistory = memo(({ dailyScores }) => {
    const textColor = useColorModeValue("gray.800", "gray.200");
    const { t } = useTranslation();

    // Trier les entrées par date (plus récentes d'abord)
    const sortedEntries = useMemo(() => {
        return Object.entries(dailyScores || {})
            .sort((a, b) => new Date(b[0]) - new Date(a[0]));
    }, [dailyScores]);

    return (
        <Box>
            <Heading 
                fontSize={["lg", "xl", "2xl"]} 
                mb={[3, 4, 6]} 
                textAlign="center" 
                color={textColor}
            >
                📅 {t("daily.history.title")}
            </Heading>

            {sortedEntries.length > 0 ? (
                <List spacing={[2, 3]}>
                    {sortedEntries.map(([date, entry], index) => (
                        <HistoryItem 
                            key={index}
                            date={date}
                            entry={entry}
                            index={index}
                        />
                    ))}
                </List>
            ) : (
                <Text 
                    color="gray.500" 
                    textAlign="center" 
                    fontSize={["sm", "md"]}
                >
                    {t("daily.history.empty")}
                </Text>
            )}
        </Box>
    );
});

