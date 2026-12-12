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

const useVoiceRecognition = ({ onResult, lang }) => {
  const recognitionRef = useRef(null);
  const [isListening, setIsListening] = useState(false);
  // Intention de l'utilisateur, distincte de l'état réel du moteur :
  // permet de redémarrer après un arrêt automatique sans boucle d'erreurs.
  const wantListeningRef = useRef(false);
  // Nombre de mots déjà envoyés par index de résultat : un mot répété
  // (refrain) est envoyé à chaque occurrence, contrairement à une
  // déduplication par valeur.
  const sentWordCountsRef = useRef({});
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
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const words = splitTranscriptWords(event.results[i][0].transcript, recognition.lang);
        const alreadySent = sentWordCountsRef.current[i] || 0;
        if (words.length > alreadySent) {
          words.slice(alreadySent).forEach((word) => onResultRef.current(word));
          sentWordCountsRef.current[i] = words.length;
        }
      }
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
      sentWordCountsRef.current = {};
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
      sentWordCountsRef.current = {};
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
      sentWordCountsRef.current = {};
    }
  }, []);

  return { isListening, toggleListening };
};

export default useVoiceRecognition;
