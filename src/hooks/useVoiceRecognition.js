import { useRef, useState, useEffect, useCallback } from 'react';

// Découpage en mots et gestion de l'apostrophe
function splitTranscriptWords(transcript, lang) {
  const rawWords = transcript.split(/\s+/).filter(word => word.length > 0);
  return rawWords.flatMap((word) => {
    const match = word.match(/^([^']+)'(.+)$/);
    if (match) {
      if (lang === "en-US") {
        if (word.toLowerCase().includes("n't")) {
          return [word];
        }
        return [match[1], "'" + match[2]];
      }
      return [match[1] + "'", match[2]];
    }
    return [word];
  });
}

// Ne soumettre que les résultats finalisés, chacun une seule fois : un
// résultat intermédiaire peut être corrigé sans gagner de mot (« rain »
// devient « brain »), et compter les mots perdait cette correction
// (review Copilot #10). Les mots répétés restent envoyés à chaque
// occurrence finalisée.
export function finalWordsFromResults(results, resultIndex, sentIndexes, lang) {
  const words = [];
  for (let i = resultIndex; i < results.length; i++) {
    if (!results[i].isFinal || sentIndexes.has(i)) continue;
    sentIndexes.add(i);
    words.push(...splitTranscriptWords(results[i][0].transcript, lang));
  }
  return words;
}

const useVoiceRecognition = ({ onResult, lang }) => {
  const recognitionRef = useRef(null);
  const [isListening, setIsListening] = useState(false);
  // Intention de l'utilisateur, distincte de l'état réel du moteur :
  // permet de redémarrer après un arrêt automatique sans boucle d'erreurs.
  const wantListeningRef = useRef(false);
  // Index des résultats déjà soumis (finalisés uniquement).
  const sentIndexesRef = useRef(new Set());
  // Callback toujours à jour sans recréer l'instance SpeechRecognition.
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      finalWordsFromResults(event.results, event.resultIndex, sentIndexesRef.current, recognition.lang)
        .forEach((word) => onResultRef.current(word));
    };

    recognition.onerror = (event) => {
      console.error("Erreur de reconnaissance vocale :", event.error);
      // Erreurs définitives : on arrête proprement au lieu de laisser
      // l'interface croire que le micro écoute encore.
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error)) {
        wantListeningRef.current = false;
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      sentIndexesRef.current = new Set();
      if (wantListeningRef.current) {
        try {
          recognition.start();
        } catch {
          wantListeningRef.current = false;
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    return () => {
      wantListeningRef.current = false;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        // déjà arrêté
      }
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (recognitionRef.current) {
      recognitionRef.current.lang = lang || 'fr-FR';
    }
  }, [lang]);

  const toggleListening = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    if (!wantListeningRef.current) {
      sentIndexesRef.current = new Set();
      wantListeningRef.current = true;
      try {
        recognition.start();
        setIsListening(true);
      } catch (error) {
        // InvalidStateError si le moteur tourne déjà : on resynchronise l'état.
        console.error("Erreur de reconnaissance vocale :", error);
        wantListeningRef.current = false;
        setIsListening(false);
      }
    } else {
      wantListeningRef.current = false;
      try {
        recognition.stop();
      } catch {
        // déjà arrêté
      }
      setIsListening(false);
      sentIndexesRef.current = new Set();
    }
  }, []);

  return { isListening, toggleListening };
};

export default useVoiceRecognition;
