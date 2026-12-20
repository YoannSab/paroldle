// Statistiques du Daily, fonction pure testable sans monter l'UI.
// Une clé n'est une date que si elle est au format ISO et réelle :
// un import contenant « not-a-date » plantait maxStreak en RangeError
// sur toISOString() (review Copilot #9).
export const isValidDateKey = (key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const date = new Date(`${key}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().split('T')[0] === key;
};

export function computeDailyStats(dailyScores) {
    const entries = Object.entries(dailyScores || {})
        .filter(([date]) => isValidDateKey(date));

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
            // getTime() obligatoire : Date + nombre concatène en chaîne et
            // cursor ne avançait jamais (boucle infinie, révélée par le test).
            cursor = new Date(new Date(cursor).getTime() + 86400000).toISOString().split('T')[0];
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
}
