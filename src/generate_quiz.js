import seedrandom from 'seedrandom';
import { getSongsCatalog } from './lyrics';

// Générateur déterministe créé à chaque génération (pas d'état global partagé) :
// le quiz du jour ne dépend que de la date et de la chanson, pas de
// l'historique de navigation dans la session.
function getDeterministicRandom(seedSuffix = '') {
    const seed = new Date().toISOString().split('T')[0]; // "YYYY-MM-DD"
    return seedrandom(seedSuffix ? `${seed}:${seedSuffix}` : seed);
}

// Cache des catalogues : une seule requête par fichier, réutilisée ensuite.
const catalogCache = {};

async function fetchCatalog(url) {
    if (!catalogCache[url]) {
        catalogCache[url] = (async () => {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Impossible de charger ${url} (HTTP ${response.status})`);
            }
            return response.json();
        })();
        // Ne pas mettre en cache un échec : un nouvel essai doit pouvoir réussir.
        catalogCache[url].catch(() => { delete catalogCache[url]; });
    }
    return catalogCache[url];
}

async function getArtists() {
    return fetchCatalog("/artists.json");
}

async function getSongs() {
    // Même cache que lyrics.js : le catalogue (~1,7 Mo) n'est téléchargé qu'une fois.
    return getSongsCatalog();
}

function shuffleArray(array, rng = Math.random) {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function getRandomYears(correctYear, count, rng = Math.random) {
    const year = parseInt(correctYear, 10);
    if (!Number.isFinite(year)) {
        return [];
    }
    const years = new Set([year]);
    const currentYear = new Date().getFullYear();
    const oldestYear = 1800; // Année de référence minimale

    function getDynamicOffset(y) {
        const maxOffset = 30;
        const minOffset = 2;
        const rangeFactor = (currentYear - y) / Math.pow((currentYear - oldestYear), 0.80);
        return Math.max(minOffset, Math.ceil(maxOffset * rangeFactor));
    }

    // Tentatives bornées et intervalle élargi progressivement : pour une
    // chanson de l'année courante, le plafonnement à currentYear ne laisse
    // que quelques années distinctes, la boucle d'origine ne terminait jamais.
    let offset = getDynamicOffset(year);
    let attempts = 0;
    while (years.size < count && attempts < 500) {
        attempts++;
        if (attempts % 50 === 0) {
            offset *= 2;
        }
        const randomOffset = Math.floor(rng() * (offset * 2 + 1)) - offset;
        const randomYear = year + randomOffset;
        years.add(Math.min(randomYear, currentYear));
    }
    // Complément déterministe si le tirage n'a pas suffi.
    let fallback = year - 1;
    while (years.size < count) {
        years.add(fallback);
        fallback--;
    }

    return shuffleArray(Array.from(years), rng);
}

async function generateQuiz(songId) {
    const dataArtists = await getArtists();
    const dataSongs = await getSongs();

    const song = dataSongs[songId];
    if (!song) {
        throw new Error(`Chanson introuvable : ${songId}`);
    }
    const artist = dataArtists[song.author];
    if (!artist) {
        throw new Error(`Artiste introuvable : ${song.author}`);
    }
    const topTracks = Array.isArray(artist.top_tracks) ? artist.top_tracks : [];
    const albums = Array.isArray(artist.albums) ? artist.albums : [];

    // Un générateur neuf, seedé par date + chanson : même quiz pour tout le
    // monde le même jour, indépendamment des générations précédentes.
    const rng = getDeterministicRandom(String(songId));

    const quiz = {
        song: song.title,
        artist: song.author,
        questions: []
    };

    // Question sur l'année de sortie (normalisée en nombre, comme les options)
    const releaseYear = parseInt(song.year, 10);
    if (Number.isFinite(releaseYear)) {
        quiz.questions.push({
            type: "year",
            question: "quiz.questions.releaseYear",
            correctAnswer: releaseYear,
            options: getRandomYears(releaseYear, 5, rng)
        });
    }

    // Question sur la pochette d'album (avec nom)
    const album = albums.find(a => a.title === song.album);
    if (album && album.image) {
        const otherAlbums = albums.filter(a => a.title !== song.album && a.image);
        const albumOptions = shuffleArray([album, ...otherAlbums.slice(0, 4)], rng).map(a => ({
            image: a?.image,
            title: a?.title
        }));

        quiz.questions.push({
            type: "image",
            question: "quiz.questions.album",
            correctAnswer: { image: album.image, title: album.title },
            options: albumOptions
        });
    }

    // Question sur l'année de naissance
    const birthYear = parseInt(artist.birth_date, 10);
    if (Number.isFinite(birthYear)) {
        quiz.questions.push({
            type: "year",
            question: artist.type === "Person" ? "quiz.questions.birthYear" : "quiz.questions.formationYear",
            correctAnswer: birthYear,
            options: getRandomYears(birthYear, 5, rng)
        });
    }

    const deathYear = parseInt(artist.death_date, 10);
    if (artist.death_date && Number.isFinite(deathYear)) {
        quiz.questions.push({
            type: "year",
            question: artist.type === "Person" ? "quiz.questions.deathYear" : "quiz.questions.disbandmentYear",
            correctAnswer: deathYear,
            options: getRandomYears(deathYear, 5, rng)
        });
    }

    // Question sur le pays
    const countries_possible_choices = {
        "FR": ["BE", "CA", "CH", "US"],
        "US": ["GB", "MX", "CA", "AU"],
        "GB": ["US", "CA", "AU", "FR"],
        "CA": ["US", "GB", "FR", "MX"],
        "AU": ["US", "GB", "FR", "MX"],
        "MX": ["US", "CA", "FR", "AU"],
        "BE": ["FR", "CH", "CA", "IT"],
        "CH": ["FR", "BE", "CA", "IT"],
        "IT": ["FR", "BE", "CA", "CH"]
    };

    if (artist.country) {
        const countryOptions = shuffleArray([artist.country, ...(countries_possible_choices[artist.country] ?? ["BE", "CA", "CH", "US"])], rng)
        quiz.questions.push({
            type: "country",
            question: "quiz.questions.country",
            correctAnswer: artist.country,
            options: countryOptions
        });
    }

    // Question sur les 5 chansons les plus populaires (sans options)
    if (topTracks.length > 0) {
        quiz.questions.push({
            type: "free-text",
            question: "quiz.questions.popularSongs",
            correctAnswers: topTracks.slice(0, 5),
        });
    }

    // Question sur l'intrus
    const similarArtists = (Array.isArray(artist.similar_artists) ? artist.similar_artists : [])
        .filter(name => dataArtists[name] && Array.isArray(dataArtists[name].top_tracks) && dataArtists[name].top_tracks.length >= 2)
        .slice(0, 2);

    if (similarArtists.length >= 2 && topTracks.length >= 3) {
        // Création des intrus avec leurs artistes
        const intruders = similarArtists.map(name => ({
            // random least popular song
            track: dataArtists[name].top_tracks.slice(-2)[0],
            artist: name
        })).filter(i => i.track);

        // Sélection de 3 chansons légitimes (copie avant reverse : ne pas
        // muter les données mises en cache)
        const originalTracks = [...topTracks]
            .filter(t => !intruders.some(i => i.track === t))
            .reverse()
            .slice(0, 3);

        if (intruders.length === 2 && originalTracks.length === 3) {
            const intruderOptions = shuffleArray([...originalTracks, ...intruders.map(i => i.track)], rng);

            quiz.questions.push({
                type: "intruder",
                question: "quiz.questions.intruders",
                correctAnswers: intruders.map(i => ({ track: i.track, artist: i.artist })),
                options: intruderOptions,
                explanation: "Les intrus proviennent de : " + intruders.map(i => `${i.track} (${i.artist})`).join(" et ")
            });
        }
    }

    return { quiz, songId };
}

async function generateDateBasedIndex() {
    const songs = await getSongs();
    const artists = await getArtists();

    // Sélectionner un index aléatoire parmi les chansons dont l'artiste est connu
    const filteredSongs = Object.keys(songs).filter(id => songs[id] && Object.hasOwn(artists, songs[id].author));
    if (filteredSongs.length === 0) {
        throw new Error("Aucune chanson éligible pour le quiz du jour");
    }

    // Générateur neuf seedé par la date seule : même chanson pour tout le monde.
    const rng = getDeterministicRandom();
    const songId = filteredSongs[Math.floor(rng() * filteredSongs.length)];

    // Object.keys renvoie des chaînes ; l'index est numérique partout ailleurs
    // (relu de localStorage, comparé strictement aux messages multijoueur).
    const numericId = Number(songId);
    return Number.isInteger(numericId) ? numericId : songId;
}

export { generateDateBasedIndex, getRandomYears, shuffleArray };

export default generateQuiz;
