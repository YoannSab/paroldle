// Chargement du catalogue des chansons, mis en cache : le fichier fait
// ~1,7 Mo, inutile de le retélécharger et le reparser à chaque chanson.
let songsCatalogPromise = null;

function getSongsCatalog() {
    if (!songsCatalogPromise) {
        songsCatalogPromise = (async () => {
            const response = await fetch("/songs_lyrics.json");
            if (!response.ok) {
                throw new Error(`Impossible de charger le catalogue des chansons (HTTP ${response.status})`);
            }
            return response.json();
        })();
        // Ne pas mettre en cache un échec : un nouvel essai doit pouvoir réussir.
        songsCatalogPromise.catch(() => { songsCatalogPromise = null; });
    }
    return songsCatalogPromise;
}

async function getSong(index) {
    const data = await getSongsCatalog();
    return data[index];
}

export { getSong, getSongsCatalog };
