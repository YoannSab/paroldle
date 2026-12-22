// Fonctions de transaction Firebase pour la présence d'un joueur, pures
// (testables sans Firebase). Le nœud porte le clientId de l'onglet qui l'a
// réservé : seul cet onglet peut le reprendre, le modifier ou le supprimer.

// Réserve le nœud s'il est libre, ou le reprend s'il est déjà à nous.
// undefined = abandon de la transaction (nœud d'un autre joueur).
export const claimPlayerNode = (clientId, data) => (current) => {
  if (current === null || current === undefined) return data;
  if (typeof current === 'object' && current.clientId === clientId) return { ...current, ...data };
  return undefined;
};

// Supprime le nœud seulement s'il nous appartient (ou est déjà absent).
export const releaseOwnNode = (clientId) => (current) => {
  if (current && typeof current === 'object' && current.clientId !== clientId) return undefined;
  return null;
};

// Met à jour notre nœud sans jamais recréer un nœud supprimé (nœud partiel
// sans name/peerId) ni modifier celui d'un autre joueur.
export const updateOwnNode = (clientId, changes) => (current) => {
  if (!current || typeof current !== 'object' || current.clientId !== clientId) return undefined;
  return { ...current, ...changes };
};
