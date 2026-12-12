// Validation des identifiants interpolés dans les chemins Firebase.
// Sans cela, un nom contenant "/" ou "../" créerait des nœuds imbriqués
// ou viserait un autre emplacement de la base.

const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

// Caractères interdits dans les clés Firebase : . $ # [ ] / et contrôles.
// eslint-disable-next-line no-control-regex
const PLAYER_NAME_FORBIDDEN = /[.$#[\]/\u0000-\u001F\u007F]/;

function isValidRoomId(roomId) {
  return typeof roomId === 'string' && ROOM_ID_PATTERN.test(roomId.trim());
}

function isValidPlayerName(playerName) {
  if (typeof playerName !== 'string') return false;
  const name = playerName.trim();
  return name.length >= 1 && name.length <= 30 && !PLAYER_NAME_FORBIDDEN.test(name);
}

export { isValidRoomId, isValidPlayerName };
