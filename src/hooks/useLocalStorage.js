// Helper functions pour localStorage.
// Contrat unique : tout est sérialisé en JSON à l'écriture (chaînes comprises)
// et parsé à la lecture. Les anciennes valeurs stockées en texte brut restent
// lisibles (repli sur la chaîne telle quelle si le parsing échoue).
const getLocalStorageItem = (key, defaultValue = null) => {
  try {
    const item = localStorage.getItem(key);
    if (item === null) return defaultValue;
    try {
      return JSON.parse(item);
    } catch {
      return item;
    }
  } catch (error) {
    console.error(`Error getting localStorage item ${key}:`, error);
    return defaultValue;
  }
};

const setLocalStorageItem = (key, value) => {
  // Écriture synchrone : différer avec setTimeout perdait la dernière
  // progression si l'onglet était fermé immédiatement après.
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Error setting localStorage item ${key}:`, error);
  }
};

export { getLocalStorageItem, setLocalStorageItem };
