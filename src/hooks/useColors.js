import { useMemo } from 'react';
import { useColorMode } from '@chakra-ui/react';

// Palettes constantes : l'objet retourné garde la même identité entre
// rendus tant que le mode ne change pas, ce qui préserve les memo()
// des composants qui reçoivent ces couleurs en props.
const lightColors = {
    background: 'rgb(245,169,188)',
    primary: 'rgb(163,193,224)',
    text: 'black',
    invText: 'white',
    modalBg: 'white',
    redModal: 'red.500',
    lyricsBg: 'white',
    guessBg: 'whiteAlpha.900',
    correctGuessBg: 'green.300',
    partialGuessOnNormal: 'orange.300',
    maskedWordBg: 'gray.600',
    partialOnOtherPlayersGuess: 'orange.800',
    guessListBg: 'rgb(255,245,204)',
    filtersBg: 'white',
    songBg: 'white',
    buttonBg: 'white',
    buttonBgHover: 'gray.200',
    blueButtonBg: 'blue.400',
    blueButtonBgHover: 'blue.500',
    pinkButtonBg: 'pink.200',
    pinkButtonBgHover: 'pink.300',
    tealButtonBg: 'teal.400',
    tealButtonBgHover: 'teal.500',
    orangeButtonBg: 'orange.200',
    orangeButtonBgHover: 'orange.300',
    tabsColors: ['green.400', 'purple.500', 'blue.400', 'orange.400'],
    tabsBgColors: ['rgb(159, 218, 167)', 'purple.200', 'blue.200', 'orange.200'],
    otherPlayersGuessBg: 'cyan.400',
};

const darkColors = {
    background: 'blue.800',
    primary: 'cyan.800',
    text: 'white',
    invText: 'black',
    modalBg: 'gray.800',
    redModal: 'red.200',
    lyricsBg: 'gray.700',
    guessBg: 'gray.800',
    correctGuessBg: 'green.700',
    partialGuessOnNormal: 'orange.300',
    maskedWordBg: 'gray.600',
    partialOnOtherPlayersGuess: 'orange.300',
    guessListBg: 'pink.700',
    filtersBg: 'gray.700',
    songBg: 'gray.600',
    buttonBg: 'gray.500',
    buttonBgHover: 'gray.600',
    blueButtonBg: 'blue.800',
    blueButtonBgHover: 'blue.900',
    pinkButtonBg: 'pink.800',
    pinkButtonBgHover: 'pink.900',
    tealButtonBg: 'teal.800',
    tealButtonBgHover: 'teal.900',
    orangeButtonBg: 'orange.800',
    orangeButtonBgHover: 'orange.900',
    tabsColors: ['green.800', 'purple.800', 'blue.800', 'orange.800'],
    tabsBgColors: ['green.600', 'purple.600', 'blue.600', 'orange.600'],
    otherPlayersGuessBg: 'cyan.700',
};

const useColors = () => {
    const { colorMode } = useColorMode();
    return useMemo(
        () => (colorMode === 'dark' ? darkColors : lightColors),
        [colorMode]
    );
};

export default useColors;
