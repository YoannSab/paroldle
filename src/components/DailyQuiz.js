import React, { memo, useCallback, useEffect, useReducer } from 'react';
import {
    Box, Button, Text, Heading, Flex, Accordion, AccordionItem, AccordionButton,
    AccordionPanel, AccordionIcon, useToast, Progress, Tag, Alert, AlertTitle,
    AlertDescription, Badge, VStack,
} from '@chakra-ui/react';
import { CheckIcon, CloseIcon } from '@chakra-ui/icons';
import { PiApproximateEqualsBold } from 'react-icons/pi';
import Confetti from 'react-confetti';
import { useTranslation } from 'react-i18next';
import { ref, runTransaction } from 'firebase/database';
import { database } from '../firebase';
import generateQuiz from '../generate_quiz';
import Loading from './Loading';
import { setLocalStorageItem, getLocalStorageItem } from '../hooks/useLocalStorage';
import { isValidPlayerName } from '../utils/validation';
import { MultipleChoiceQuestion, ImageQuestion, WordByWordLyricsInput, IntruderQuestion, PlayerNameInput } from './dailyQuiz/questions';
import { useAppState, useAppDispatch } from '../state/AppStateContext';

// Quiz sauvegardés avant le renommage des clés i18n : leur question est encore
// la phrase anglaise. On la retraduit vers la clé sémantique actuelle.
const LEGACY_QUESTION_KEYS = {
    "What is the release year of this song?": "quiz.questions.releaseYear",
    "What is the album of this song?": "quiz.questions.album",
    "What is the birth year of the artist?": "quiz.questions.birthYear",
    "What is the death year of the artist?": "quiz.questions.deathYear",
    "What is the formation year of the band?": "quiz.questions.formationYear",
    "What is the disbandment year of the band?": "quiz.questions.disbandmentYear",
    "Which country is this artist from?": "quiz.questions.country",
    "What are the most popular songs of this artist?": "quiz.questions.popularSongs",
    "Find the two intruder songs": "quiz.questions.intruders",
};

/* ---------------------------------------------------------------------------
  Sous-composant DailyQuizHeader
  Affiche les infos du quiz : titre, artiste, score et barre de progression
--------------------------------------------------------------------------- */
const DailyQuizHeader = memo(({ quiz, progress }) => {
    return (
        <Flex direction="column" align="center" mb={8}>
            <Heading mb={2}>{quiz.artist}</Heading>
            <Text 
                fontSize={['md', 'lg', 'xl']}
                color="gray.600" 
                fontWeight="bold">
                {quiz.song}
            </Text>
            <Progress value={progress} w="100%" mt={6} colorScheme="purple" />
        </Flex>
    );
});

/* ---------------------------------------------------------------------------
  Sous-composant DailyQuizQuestions
  Affiche l'ensemble des questions dans un Accordion
--------------------------------------------------------------------------- */
const DailyQuizQuestions = memo(
    ({ quiz, currentQuestion, lastUnlockedQuestion, answers, handleAnswer, setCurrentQuestion, completedQuestions }) => {
        const { t } = useTranslation();
        
        return (
            <Accordion allowToggle index={currentQuestion} onChange={setCurrentQuestion}>
                {quiz.questions.map((q, i) => (
                    <AccordionItem key={i} border="none" isDisabled={i > lastUnlockedQuestion}>
                        <AccordionButton _focus={{ boxShadow: 'none' }}>
                            <Box flex="1" textAlign="left" fontSize={['sm', 'md', 'lg']}>
                                <Tag colorScheme="blue" mr={2}>
                                    Question {i + 1}
                                </Tag>
                                {t(LEGACY_QUESTION_KEYS[q.question] || q.question)}
                            </Box>
                            {completedQuestions[i] ? (
                                completedQuestions[i] === -1 ? (
                                    <CloseIcon color="red.500" />
                                ) : completedQuestions[i] === -2 ? (
                                    <PiApproximateEqualsBold color="orange" />
                                ) : (
                                    <CheckIcon color="green.500" />
                                )
                            ) : (
                                <AccordionIcon />
                            )}
                        </AccordionButton>
                        <AccordionPanel pb={[2, 4]}>
                            {q.type === 'year' || q.type === 'country' ? (
                                <MultipleChoiceQuestion
                                    options={q.options}
                                    correctAnswer={q.correctAnswer}
                                    onAnswer={(a, p, s) => handleAnswer(i, a, p, s)}
                                    userAnswer={answers[i]}
                                    questionType={q.type}
                                />
                            ) : q.type === 'image' ? (
                                <ImageQuestion
                                    options={q.options}
                                    correctAnswer={q.correctAnswer}
                                    onAnswer={(a, p, s) => handleAnswer(i, a, p, s)}
                                    userAnswer={answers[i]}
                                />
                            ) : q.type === 'free-text' ? (
                                <WordByWordLyricsInput
                                    correctAnswers={q.correctAnswers}
                                    onComplete={(a, p, s) => handleAnswer(i, a, p, s)}
                                    userAnswer={answers[i]}
                                />
                            ) : (
                                <IntruderQuestion
                                    question={q}
                                    onAnswer={(a, p, s) => handleAnswer(i, a, p, s)}
                                    userAnswer={answers[i]}
                                />
                            )}
                        </AccordionPanel>
                    </AccordionItem>
                ))}
            </Accordion>
        );
    });

/* ---------------------------------------------------------------------------
  Sous-composant DailyQuizFooter
  Affiche le message de fin de quiz et le formulaire de sauvegarde du score
--------------------------------------------------------------------------- */
const DailyQuizFooter = memo(
    ({ quizEnded, totalPoints, playerName, setPlayerName, quizSaved, saveDailyScore, dailyScores, toast }) => {
        const { t } = useTranslation();
        
        if (!quizEnded) return null;
        
        return (
            <Box textAlign="center">
                <VStack spacing={4}>
                    <Alert
                        status="success"
                        variant="subtle"
                        flexDirection="column"
                        alignItems="center"
                        justifyContent="center"
                        textAlign="center"
                        borderRadius="lg"
                        py={[4, 6]}
                    >
                        <AlertTitle fontSize={["md", "lg", "xl"]}>{t("quiz.finished.title")}</AlertTitle>
                        <AlertDescription fontSize={["sm", "md", "lg"]} fontWeight="medium">
                            🎉 {t("quiz.finished.youScored")}{" "}
                            <Badge colorScheme="green" fontSize={["sm", "md", "lg"]} transform="translateY(-2px)">
                                {totalPoints} {t("quiz.finished.pointsExclaim")}
                            </Badge>
                            <br />
                            {t("quiz.finished.compareScore")}
                        </AlertDescription>
                    </Alert>
                    <Flex direction="row" justify="center" align="center" gap={4}>
                        <PlayerNameInput playerName={playerName} setPlayerName={setPlayerName} />
                        <Button
                            colorScheme="blue"
                            size={['sm', 'md', 'lg']}
                            onClick={() => saveDailyScore(playerName, dailyScores, toast)}
                            _hover={{ transform: 'scale(1.02)' }}
                            transition="all 0.2s"
                            isDisabled={quizSaved}
                            fontSize={['xs', 'sm', 'md']}
                        >
                            {t("common.save")}
                        </Button>
                    </Flex>
                </VStack>
            </Box>
        );
    }
);


// État du quiz regroupé en un reducer. Les points du jour n'y vivent plus :
// ils appartiennent au reducer racine (source unique), le quiz ne fait que
// signaler les points gagnés via onQuizAnswer. Le snapshot localStorage garde
// le champ totalPoints (format historique) mais ne le restaure jamais.
const initialQuizState = {
    quiz: null, currentQuestion: 0, lastUnlockedQuestion: 0, answers: {},
    completedQuestions: {}, quizEnded: false, quizSaved: false,
    playerName: '', showConfetti: false, loadError: false,
};

function quizReducer(state, action) {
    switch (action.type) {
        case 'RESTORED':
        case 'GENERATED':
            return { ...state, ...action.state };
        case 'LOAD_FAILED':
            return { ...state, loadError: true };
        case 'RETRY':
            return { ...state, loadError: false, attempt: (state.attempt || 0) + 1 };
        case 'QUESTION_SELECTED':
            return { ...state, currentQuestion: action.index };
        case 'PLAYER_NAME_CHANGED':
            return { ...state, playerName: action.playerName };
        case 'SAVED':
            return { ...state, quizSaved: true };
        case 'CONFETTI':
            return { ...state, showConfetti: action.show, ...(action.show ? { currentQuestion: -1 } : {}) };
        case 'ANSWERED': {
            const answers = { ...state.answers, [action.questionIndex]: action.answer };
            if (action.status === 0) return { ...state, answers };
            const completedQuestions = { ...state.completedQuestions, [action.questionIndex]: action.status };
            const isLast = action.questionIndex >= state.quiz.questions.length - 1;
            return {
                ...state, answers, completedQuestions,
                quizEnded: isLast ? true : state.quizEnded,
                lastUnlockedQuestion: isLast ? state.lastUnlockedQuestion : state.lastUnlockedQuestion + 1,
            };
        }
        default:
            return state;
    }
}

function restoredState(saved) {
    if (!saved?.quiz || !Array.isArray(saved.quiz.questions)) return null;
    return {
        quiz: saved.quiz,
        currentQuestion: Number.isFinite(saved.currentQuestion) ? saved.currentQuestion : 0,
        lastUnlockedQuestion: Number.isFinite(saved.lastUnlockedQuestion) ? saved.lastUnlockedQuestion : 0,
        answers: saved.answers && typeof saved.answers === 'object' ? saved.answers : {},
        completedQuestions: saved.completedQuestions && typeof saved.completedQuestions === 'object' ? saved.completedQuestions : {},
        quizEnded: Boolean(saved.quizEnded),
        quizSaved: Boolean(saved.quizSaved),
    };
}

const DailyQuiz = () => {
    const { daily } = useAppState();
    const appDispatch = useAppDispatch();
    const songId = daily.index;
    const dailyScores = daily.scores;
    const totalPoints = daily.totalPoints;
    const onQuizAnswer = useCallback((points, completed) =>
        appDispatch({ type: 'QUIZ_ANSWERED', points, completed }), [appDispatch]);
    const toast = useToast();
    const { t } = useTranslation();
    // Date du reducer (et non new Date() figé au montage) : suit la bascule
    // de journée ; App remonte le quiz quand elle change (key).
    const today = daily.date;
    const localKey = `paroldle_daily_quiz_${today}`;
    const [state, quizDispatch] = useReducer(quizReducer, initialQuizState, (initial) => {
        const restored = restoredState(getLocalStorageItem(localKey));
        return restored ? { ...initial, ...restored } : initial;
    });
    const { quiz, currentQuestion, lastUnlockedQuestion, answers, completedQuestions,
        quizEnded, quizSaved, playerName, showConfetti, loadError, attempt } = state;

    // Génération si aucun snapshot valide (vrai effet : fetch + annulation).
    useEffect(() => {
        if (songId === null || quiz || loadError) return undefined;
        let cancelled = false;
        generateQuiz(songId)
            .then(({ quiz: generated }) => {
                if (!cancelled) quizDispatch({ type: 'GENERATED', state: { quiz: generated } });
            })
            .catch((error) => {
                if (cancelled) return;
                console.error("Erreur lors de la génération du quiz", error);
                quizDispatch({ type: 'LOAD_FAILED' });
            });
        return () => { cancelled = true; };
    }, [songId, quiz, loadError, attempt]);

    // Snapshot unique, format historique (totalPoints écrit, jamais relu ici).
    useEffect(() => {
        if (!quiz) return;
        setLocalStorageItem(localKey, {
            quiz, currentQuestion, lastUnlockedQuestion, answers,
            totalPoints, completedQuestions, quizEnded, quizSaved,
        });
    }, [localKey, quiz, currentQuestion, lastUnlockedQuestion, answers, totalPoints, completedQuestions, quizEnded, quizSaved]);

    const progress = quizEnded ? 100 : (lastUnlockedQuestion / (quiz?.questions.length || 1)) * 100;

    const handleAnswer = useCallback((questionIndex, answer, points, status) => {
        const isLast = quiz && questionIndex >= quiz.questions.length - 1;
        quizDispatch({ type: 'ANSWERED', questionIndex, answer, status });
        onQuizAnswer(points, Boolean(isLast && status !== 0));
        if (status === 0) return;
        if (!isLast) {
            setTimeout(() => quizDispatch({ type: 'QUESTION_SELECTED', index: questionIndex + 1 }), 1500);
        } else {
            toast({ title: t("quiz.finished.title"), status: "success", duration: 2000 });
            setTimeout(() => {
                quizDispatch({ type: 'CONFETTI', show: true });
                setTimeout(() => quizDispatch({ type: 'CONFETTI', show: false }), 10000);
            }, 2000);
        }
    }, [quiz, onQuizAnswer, toast, t]);

    const saveScore = useCallback(() => {
        const name = playerName.trim();
        if (!name) {
            toast({ title: t("quiz.errors.enterName"), status: "warning", duration: 2000 });
            return;
        }
        if (!isValidPlayerName(name)) {
            toast({ title: t("multiplayer.errors.invalidPlayerName"), status: "warning", duration: 2000 });
            return;
        }
        const scoreData = dailyScores?.[today] || { quiz: { score: totalPoints } };
        // Transaction : l'unicité du nom est vérifiée et écrite atomiquement.
        runTransaction(ref(database, `daily_scores/${today}/${name}`), (current) => {
            if (current !== null && current !== undefined) return undefined;
            return scoreData;
        }).then(({ committed }) => {
            if (!committed) {
                toast({ title: t("quiz.errors.nameInUse"), status: "warning", duration: 2000 });
                return;
            }
            toast({ title: t("quiz.scoreSaved"), status: "success", duration: 2000 });
            // Nom retenu pour reporter un bonus ultérieur (hardcore) sur
            // l'entrée publiée, voir App.
            setLocalStorageItem(`paroldle_daily_savedName_${today}`, name);
            quizDispatch({ type: 'SAVED' });
        }).catch((error) => {
            console.error("Error saving score:", error);
            toast({ title: t("quiz.errors.saveScore"), status: "error", duration: 2000 });
        });
    }, [playerName, dailyScores, today, totalPoints, toast, t]);

    if (!quiz && loadError) return (
        <Box minH={400} textAlign="center" p={6}>
            <Alert status="error" borderRadius="md" mb={4}>{t("quiz.errors.couldNotLoad")}</Alert>
            <Button colorScheme="blue" onClick={() => quizDispatch({ type: 'RETRY' })}>{t("common.retry")}</Button>
        </Box>
    );
    if (!quiz) return <Box minH={400}><Loading /></Box>;

    return (
        <>
            {showConfetti && <Confetti width={window.innerWidth} height={window.innerHeight} />}
            <Box mx="auto" p={6}>
                <DailyQuizHeader quiz={quiz} progress={progress} />
                <DailyQuizQuestions
                    quiz={quiz} currentQuestion={currentQuestion}
                    lastUnlockedQuestion={lastUnlockedQuestion} answers={answers}
                    handleAnswer={handleAnswer}
                    setCurrentQuestion={(index) => quizDispatch({ type: 'QUESTION_SELECTED', index })}
                    completedQuestions={completedQuestions}
                />
                <DailyQuizFooter
                    quizEnded={quizEnded} totalPoints={totalPoints} playerName={playerName}
                    setPlayerName={(name) => quizDispatch({ type: 'PLAYER_NAME_CHANGED', playerName: name })}
                    quizSaved={quizSaved} saveDailyScore={saveScore}
                />
            </Box>
        </>
    );
};

export default memo(DailyQuiz);
