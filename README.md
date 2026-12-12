# Paroldle

Paroldle est un jeu en ligne inspiré de Wordle, où les joueurs doivent deviner le titre d'une chanson en révélant progressivement ses paroles. Développé en **React.js**, le front-end est hébergé de façon statique, mais le multijoueur et les scores quotidiens s'appuient sur **Firebase Realtime Database**, et les batailles entre joueurs sur **PeerJS (WebRTC)**.
Il est disponible sur [www.paroldle.com](https://www.paroldle.com/).

## 🚀 Fonctionnalités

- 🎵 Deviner le titre d'une chanson en révélant progressivement ses paroles
- 🔄 Interface interactive et réactive
- 📜 Gestion dynamique des essais
- 📅 Mode quotidien : chanson du jour, quiz sur l'artiste et classement
- ⚔️ Mode bataille multijoueur en temps réel (Firebase + PeerJS)
- 🌐 Front-end statique, déployable sur GitHub Pages ou tout autre hébergement statique

## 📦 Installation

Si vous souhaitez exécuter Paroldle en local :

```bash
# Cloner le dépôt
git clone https://github.com/YoannSab/paroldle.git
cd paroldle

# Installer les dépendances
npm install

# Lancer le serveur de développement
npm start
```

L'application sera accessible à l'adresse **http://localhost:3000/**.

La configuration Firebase utilisée par l'application se trouve dans `src/firebase.js`. Pour brancher le projet sur votre propre Firebase, remplacez l'objet `firebaseConfig` de ce fichier par la configuration de votre application web Firebase (Realtime Database activée).

## 🛠️ Technologies utilisées

- **React.js** - Framework JavaScript pour les interfaces utilisateur
- **Chakra UI** - Pour le style
- **Firebase Realtime Database** - Salles multijoueurs et scores quotidiens
- **PeerJS** - Connexions WebRTC entre joueurs en mode bataille
- **i18next** - Interface en français et en anglais

## 📌 Déploiement

Le front-end étant statique, il peut être déployé sur GitHub Pages, Vercel, Netlify, ou tout autre service similaire. Attention : `homepage` vaut `/` dans `package.json`, l'application suppose donc d'être servie à la racine d'un domaine.

### Déploiement actuel (GitHub Pages, domaine www.paroldle.com)

```bash
npm run deploy
```

Ce script lance le build puis publie le dossier `build/` avec `gh-pages` et le CNAME `www.paroldle.com`.

## 🤝 Contribuer

Les contributions sont les bienvenues ! Si vous avez une idée d'amélioration ou souhaitez corriger un bug :

1. **Forkez** ce dépôt
2. **Créez une branche** (`feature/ma-fonctionnalite`)
3. **Commitez vos modifications** (`git commit -m 'Ajout d'une fonctionnalité'`)
4. **Poussez sur votre branche** (`git push origin feature/ma-fonctionnalite`)
5. **Ouvrez une Pull Request**

## 📜 Licence

Aucune licence n'est fournie avec ce dépôt pour le moment : tous droits réservés par défaut.

---

🎤 *À vous de jouer et de deviner le titre des chansons !* 🎶
