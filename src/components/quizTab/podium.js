import React, { memo, useMemo } from 'react';
import {
    Box, Heading, List, ListItem, Text, Flex, Badge, Icon,
    VStack, HStack, useColorModeValue, Center, } from '@chakra-ui/react';
import { FaTrophy, FaMusic, FaQuestionCircle, FaMedal } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';

// Composant pour un position sur le podium
const PodiumPosition = memo(({ position, score, place, textColor }) => {
    const { t } = useTranslation();
    
    if (!score) return null;
    
    return (
        <VStack justify="flex-end" align="center" spacing={0}>
            <Box
                p={[2, 2, 4]}
                bg={position.bgColor}
                borderWidth="2px"
                borderColor={position.borderColor}
                borderRadius="md"
                h={position.height}
                w={["70px", "90px", "120px"]}
                boxShadow="lg"
                position="relative"
                zIndex={10 - position.place}
                transition="transform 0.3s"
                _hover={{ transform: "translateY(-5px)" }}
            >
                <VStack spacing={[0.5, 1]}>
                    <Icon as={position.icon} boxSize={[3, 4, 6]} color={position.iconColor} />
                    <Heading size={["xs", "xs", "md"]} color={textColor}>{t(place, {place: place+1})}</Heading>
                    <Text 
                        fontWeight="bold" 
                        noOfLines={1} 
                        fontSize={["2xs", "2xs", "md"]}
                        textAlign="center"
                    >
                        {score.playerName}
                    </Text>
                    <HStack spacing={1}>
                        <Icon as={FaQuestionCircle} color="purple.500" boxSize={[2, 2.5, 3]} />
                        <Text fontWeight="semibold" fontSize={["2xs", "xs", "sm"]}>{score.score?.quiz?.score}{" "} pts</Text>
                    </HStack>
                    <HStack spacing={1}>
                        <Icon as={FaMusic} color="blue.500" boxSize={[2, 2.5, 3]} />
                        <Text fontWeight="semibold" fontSize={["2xs", "xs", "sm"]}>{score.score?.song?.nGuesses}{" "}{t("common.words")}</Text>
                    </HStack>
                    {score.score?.song?.status?.includes('hardcore') && (
                        <Badge 
                            colorScheme="red" 
                            borderRadius="full" 
                            px={2} 
                            mt={1} 
                            fontSize={["2xs", "2xs", "sm"]}
                        >
                            {score.score?.song?.status?.replace('victory_', '')}
                        </Badge>
                    )}
                </VStack>
            </Box>
            <Box
                bg={textColor}
                h={["4px", "6px", "10px"]}
                w={["70px", "80px", "120px"]}
                borderBottomRadius="md"
                opacity={0.3}
            />
        </VStack>
    );
});

// Composant pour le podium
export const PodiumDisplay = memo(({ scores }) => {
    // Couleurs constantes pour éviter l'erreur useColorModeValue conditionnel
    const textColor = useColorModeValue("gray.700", "white");
    const goldBg = useColorModeValue("yellow.100", "yellow.900");
    const goldBorder = useColorModeValue("yellow.400", "yellow.500");
    const silverBg = useColorModeValue("gray.100", "gray.600");
    const silverBorder = useColorModeValue("gray.400", "gray.500");
    const bronzeBg = useColorModeValue("orange.100", "orange.900");
    const bronzeBorder = useColorModeValue("orange.400", "orange.500");
    const { t } = useTranslation();

    // Définir les positions du podium et leur style
    const positions = useMemo(() => [
        { 
            place: 1, 
            height: ["130px", "150px", "230px"], 
            bgColor: silverBg, 
            borderColor: silverBorder, 
            icon: FaMedal, 
            iconColor: "gray.500" 
        },
        { 
            place: 0, 
            height: ["150px", "180px", "250px"], 
            bgColor: goldBg, 
            borderColor: goldBorder, 
            icon: FaTrophy, 
            iconColor: "yellow.500" 
        },
        { 
            place: 2, 
            height: ["120px", "140px", "200px"], 
            bgColor: bronzeBg, 
            borderColor: bronzeBorder, 
            icon: FaMedal, 
            iconColor: "orange.500" 
        }
    ], [goldBg, goldBorder, silverBg, silverBorder, bronzeBg, bronzeBorder]);

    if (!scores || scores.length === 0) {
        return (
            <Center p={6}>
                <Text color="gray.500">{t("daily.podium.noScores")}</Text>
            </Center>
        );
    }

    return (
        <Box px={[1, 2, 4]}>
            <Heading
                as="h3"
                size={["md", "lg"]}
                textAlign="center"
                bgGradient="linear(to-r, blue.400, purple.500)"
                bgClip="text"
                letterSpacing="tight"
                mb={[2, 3, 4]}
            >
                🏆 {t("daily.podium.title")}
            </Heading>

            <Flex 
                justify="center" 
                align="flex-end" 
                gap={[1, 1, 3]} 
                p={[1, 1, 4]} 
            >
                {positions.map((position, index) => {
                    const score = scores[position.place];
                    const place = position.place === 0 ? "daily.podium.place1" :
                                position.place === 1 ? "daily.podium.place2" :
                                position.place === 2 ? "daily.podium.place3" : "daily.podium.placeOther";

                    return (
                        <PodiumPosition 
                            key={index}
                            position={position}
                            score={score}
                            place={place}
                            textColor={textColor}
                        />
                    );
                })}
            </Flex>
        </Box>
    );
});

// Composant pour un élément du tableau des autres joueurs
const PlayerTableItem = memo(({ player, index, oddRowBg, bgColor }) => {
    const { playerName, score } = player;
    const { t } = useTranslation();
    
    return (
        <ListItem
            p={[2, 2.5, 3]}
            borderRadius="md"
            bg={index % 2 === 0 ? oddRowBg : bgColor}
            transition="all 0.2s"
            _hover={{ bg: "gray.100" }}
        >
            <Flex 
                justifyContent="space-between" 
                align="center"
                flexDirection={["column", "row"]}
                gap={[1, 0]}
            >
                <HStack>
                    <Text fontWeight="bold" fontSize={["xs", "sm"]}>{index + 4}.</Text>
                    <Text fontSize={["xs", "sm"]} noOfLines={1}>{playerName}</Text>
                </HStack>
                <HStack 
                    spacing={[2, 3, 4]} 
                    ml={[0, 10]}
                    justifyContent={["center", "flex-start"]}
                    width={["100%", "auto"]}
                >
                    <HStack>
                        <Icon as={FaQuestionCircle} color="purple.500" boxSize={[2.5, 3]} />
                        <Text fontSize={["xs", "sm"]}>{score.quiz?.score} pts</Text>
                    </HStack>
                    <HStack>
                        <Icon as={FaMusic} color="blue.500" boxSize={[2.5, 3]} />
                        <Text fontSize={["xs", "sm"]}>{score.song?.nGuesses} {t("common.words")}</Text>
                    </HStack>
                </HStack>
            </Flex>
        </ListItem>
    );
});

// Composant pour le tableau des autres joueurs
export const PlayersTable = memo(({ scores }) => {
    const bgColor = useColorModeValue("white", "gray.700");
    const oddRowBg = useColorModeValue("gray.50", "gray.800");
    const { t } = useTranslation();
    const otherPlayers = useMemo(() => scores.slice(3), [scores]);

    if (!scores || scores.length <= 3) {
        return null;
    }

    return (
        <Box p={[2, 3, 4]} borderRadius="lg" boxShadow="md" bg={bgColor} width="100%">
            <Heading as="h4" size={["sm", "md"]} mb={[2, 3, 4]}>
                {t('daily.podium.otherPlayers')}
            </Heading>
            <List spacing={1}>
                {otherPlayers.map((player, index) => (
                    <PlayerTableItem 
                        key={index}
                        player={player}
                        index={index}
                        oddRowBg={oddRowBg}
                        bgColor={bgColor}
                    />
                ))}
            </List>
        </Box>
    );
});

