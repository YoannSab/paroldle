import React, { useEffect, useRef, useCallback, memo, useMemo, useReducer } from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Text,
  VStack,
  HStack,
  Badge,
  Alert,
  AlertIcon,
  Box,
} from '@chakra-ui/react';
import { ref, get, onChildAdded, onChildChanged, onChildRemoved, remove, onValue, onDisconnect, runTransaction } from "firebase/database";
import { database } from '../firebase';
import { useToast } from "@chakra-ui/react";
import Peer from 'peerjs';
import { useTranslation } from 'react-i18next';
import useColors from '../hooks/useColors';
import ProfilePictureModal from './ProfilePictureModal';
import { isValidRoomId, isValidPlayerName } from '../utils/validation';
import { claimPlayerNode, releaseOwnNode, updateOwnNode } from '../utils/presence';
import { useAppState, useAppActions } from '../state/AppStateContext';

// Identifiant de cet onglet, écrit dans notre nœud joueur : seule une
// présence portant notre clientId peut être reprise (reconnexion, rechargement
// de la page avant que le serveur n'ait supprimé l'ancien nœud) ou mise à jour.
// sessionStorage : propre à l'onglet, conservé au rechargement.
const CLIENT_ID = (() => {
  const generate = () => (window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  try {
    const existing = sessionStorage.getItem('paroldle_clientId');
    if (existing) return existing;
    const id = generate();
    sessionStorage.setItem('paroldle_clientId', id);
    return id;
  } catch {
    return generate();
  }
})();

// Réserve atomiquement notre nœud, puis seulement ensuite enregistre sa
// suppression à la déconnexion : un onDisconnect posé sur un nœud qui ne
// nous appartient pas (échec ou refus de la réservation) supprimerait
// la présence d'un autre joueur. Si l'enregistrement échoue, on libère le
// nœud plutôt que de laisser un fantôme sans handler.
async function claimPresence(roomId, playerName, data) {
  const playerRef = ref(database, `rooms/${roomId}/players/${playerName}`);
  const claim = await runTransaction(playerRef, claimPlayerNode(CLIENT_ID, data));
  if (!claim.committed) return false;
  try {
    await onDisconnect(playerRef).remove();
  } catch (error) {
    await runTransaction(playerRef, releaseOwnNode(CLIENT_ID)).catch(() => {});
    throw error;
  }
  return true;
}

function updateOwnPresence(roomId, playerName, changes) {
  return runTransaction(ref(database, `rooms/${roomId}/players/${playerName}`), updateOwnNode(CLIENT_ID, changes));
}

// Sous-composants mémorisés pour éviter les re-renders inutiles
const RoomList = memo(({ openRooms, colors, t }) => (
  <Box w="100%" p={2} bgColor={colors.filtersBg} borderRadius="md" borderWidth={2}>
    <Text fontWeight="bold" mb={1} textAlign="center" fontSize={["sm", "md"]}>
      {t("multiplayer.availableRooms")}
    </Text>
    {openRooms.length > 0 ? (
      <VStack spacing={1} align="stretch">
        {openRooms.map((room) => (
          <HStack key={room.roomId} justify="space-between" px={2} fontSize={["xs", "sm"]}>
            <Text fontWeight="medium">{room.roomId}</Text>
            <Badge colorScheme="green" fontSize={["xs", "sm"]}>
              {room.playersCount} {t("multiplayer.players")}
            </Badge>
          </HStack>
        ))}
      </VStack>
    ) : (
      <Text textAlign="center" fontSize={["xs", "sm"]}>{t("multiplayer.noOpenRooms")}</Text>
    )}
  </Box>
));

const ConnectionInputs = memo(({
  roomInput,
  setRoomInput,
  playerNameInput,
  setPlayerNameInput,
  joinRoom,
  t
}) => (
  <HStack spacing={2} align="stretch">
    <VStack spacing={2} flex={1}>
      <Input
        aria-label={t("multiplayer.roomId")}
        maxLength={32}
        placeholder={t("multiplayer.roomId")}
        value={roomInput}
        onChange={(e) => setRoomInput(e.target.value)}
        variant="filled"
        size={["sm", "lg"]}
        focusBorderColor="teal.500"
        onKeyPress={(e) => {
          if (e.key === 'Enter' && roomInput && playerNameInput) {
            joinRoom();
          }
        }}
      />
      <Input
        aria-label={t("multiplayer.yourName")}
        maxLength={30}
        placeholder={t("multiplayer.yourName")}
        value={playerNameInput}
        onChange={(e) => setPlayerNameInput(e.target.value)}
        variant="filled"
        size={["sm", "lg"]}
        focusBorderColor="teal.500"
        onKeyPress={(e) => {
          if (e.key === 'Enter' && roomInput && playerNameInput) {
            joinRoom();
          }
        }}
      />
    </VStack>
    <ProfilePictureModal />
  </HStack>
));

const ConnectionButtons = memo(({ joinRoom, disconnect, roomInput, playerNameInput, t }) => {
  const { multiplayer: { isConnected } } = useAppState();
  return (
  <HStack spacing={2} pt={1} justifyContent="center">
    <Button 
      onClick={joinRoom} 
      colorScheme="teal" 
      size={["sm", "lg"]} 
      isDisabled={isConnected || !roomInput || !playerNameInput}
      flex={1}
    >
      {t("multiplayer.joinRoom")}
    </Button>
    <Button 
      onClick={disconnect} 
      colorScheme="red" 
      size={["sm", "lg"]} 
      isDisabled={!isConnected}
      flex={1}
    >
      {t("multiplayer.disconnect")}
    </Button>
  </HStack>
  );
});

const PlayersList = memo(({ t }) => {
  const { multiplayer: { roomPlayers } } = useAppState();
  return (
  <Box pt={2} w="100%">
    <Text fontWeight="bold" mb={1} textAlign="center" fontSize={["sm", "md"]}>
      {t("multiplayer.roomPlayers")}
    </Text>
    <HStack justify="center" spacing={1} wrap="wrap">
      {roomPlayers.map((name) => (
        <Badge 
          key={name} 
          colorScheme="green" 
          fontSize={["xs", "lg"]} 
          px={2} 
          py={0.5}
          m={0.5}
        >
          {name}
        </Badge>
      ))}
    </HStack>
    <Text mt={1} textAlign="center" fontSize={["sm", "md"]}>
      {t("multiplayer.numberOfPlayers")} : {roomPlayers.length}
    </Text>
  </Box>
  );
});

const FirebaseSignalingModal = memo(() => {
  const { game, multiplayer } = useAppState();
  const { patchMultiplayer, handleRtcMessage } = useAppActions();
  const isOpen = multiplayer.rtcModalOpen;
  const onClose = useCallback(() => patchMultiplayer({ rtcModalOpen: false }), [patchMultiplayer]);
  const onConnected = useCallback((sendFn) =>
    patchMultiplayer({ sendToPlayers: sendFn }), [patchMultiplayer]);
  const onDisconnected = useCallback(() =>
    patchMultiplayer({ sendToPlayers: null, otherPlayersInfo: {} }), [patchMultiplayer]);
  const onMessage = handleRtcMessage;
  const { playerName, isConnected, roomId, selectedImage, battleState, wantsTie } = multiplayer;
  const gameMode = game.mode;
  const song = game.song;
  // Alias locaux stables : mêmes sémantiques que les anciens adaptateurs,
  // mises à jour fonctionnelles résolues sur le dernier état (callbacks
  // PeerJS/Firebase), mais sans passer par des props.
  const setRoomPlayers = useCallback((updater) => patchMultiplayer((prev) => ({
    roomPlayers: typeof updater === 'function' ? updater(prev.roomPlayers) : updater,
  })), [patchMultiplayer]);
  const setOtherPlayersInfo = useCallback((updater) => patchMultiplayer((prev) => ({
    otherPlayersInfo: typeof updater === 'function' ? updater(prev.otherPlayersInfo) : updater,
  })), [patchMultiplayer]);
  const setPlayerName = useCallback((playerName) => patchMultiplayer({ playerName }), [patchMultiplayer]);
  const setIsConnected = useCallback((isConnected) => patchMultiplayer({ isConnected }), [patchMultiplayer]);
  const setRoomId = useCallback((roomId) => patchMultiplayer({ roomId }), [patchMultiplayer]);
  // État local regroupé ; isConnected (parent) est synchronisé dans le
  // handler de statut, plus par un effet qui surveille status.
  const [local, setLocal] = useReducer(
    (state, changes) => ({ ...state, ...changes }),
    { roomInput: '', playerNameInput: '', myPeerId: null,
      status: 'multiplayer.status.enterRoomAndName', error: '', openRooms: [] }
  );
  const { roomInput, playerNameInput, myPeerId, status, error, openRooms } = local;
  const setRoomInput = useCallback((roomInput) => setLocal({ roomInput }), []);
  const setPlayerNameInput = useCallback((playerNameInput) => setLocal({ playerNameInput }), []);
  const setError = useCallback((error) => setLocal({ error }), []);
  const setStatus = useCallback((status) => {
    setLocal({ status });
    setIsConnected(status === 'multiplayer.status.connectedWaiting');
  }, [setIsConnected]);
  
  const toast = useToast();
  const { t } = useTranslation();
  const colors = useColors();

  // Références pour PeerJS et connexions
  const peerRef = useRef(null);
  const connectionsRef = useRef({});
  const playersMappingRef = useRef({});
  // Un seul ref « dernières valeurs » pour les callbacks PeerJS/Firebase.
  const latestRef = useRef({ playerName, roomId, gameMode });
  // Désinscriptions des listeners Firebase de la salle courante et
  // garde anti-double jonction : sans cela, chaque jonction empilait
  // des listeners jamais retirés.
  const roomListenersRef = useRef([]);
  const joiningRef = useRef(false);
  const presenceRef = useRef(null); // { roomId, playerName } une fois connecté

  useEffect(() => {
    latestRef.current = { playerName, roomId, gameMode };
  }, [playerName, roomId, gameMode]);

  // Enregistrer la photo de profil dans localStorage et Firebase
  useEffect(() => {
    try {
      localStorage.setItem('paroldle_profilePicture', selectedImage);
    } catch {
      // stockage indisponible : la photo reste valable pour la session
    }

    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName) && presenceRef.current) {
      presenceRef.current.data = { ...presenceRef.current.data, profilePicture: selectedImage };
      updateOwnPresence(roomId, playerName, { profilePicture: selectedImage })
        .catch((error) => console.error("Error updating profile picture", error));
    }
  }, [selectedImage, isConnected, roomId, playerName]);

  // Présence bataille (état de préparation, demande d'égalité).
  useEffect(() => {
    const presence = presenceRef.current;
    if (!isConnected || !presence || presence.roomId !== roomId || presence.playerName !== playerName) return;
    const changes = { battleState, wantsTie };
    presence.data = { ...presence.data, ...changes };
    updateOwnPresence(roomId, playerName, changes)
      .catch((error) => console.error("Error updating battle presence", error));
  }, [isConnected, roomId, playerName, battleState, wantsTie]);


  // Mise à jour automatique des salles ouvertes à partir de Firebase
  useEffect(() => {
    // N'écouter la liste des salles que lorsque la modale est ouverte :
    // avant, chaque visiteur recevait en continu toutes les salles.
    if (!isOpen) return undefined;
    const roomsRef = ref(database, 'rooms');
    const unsubscribe = onValue(roomsRef, (snapshot) => {
      const roomsData = snapshot.val();
      let roomsList = [];
      if (roomsData && typeof roomsData === 'object') {
        roomsList = Object.keys(roomsData).map((roomId) => {
          const players = roomsData[roomId]?.players;
          const playersCount = players && typeof players === 'object'
            ? Object.keys(players).length
            : 0;
          return { roomId, playersCount };
        });
      }
      setLocal({ openRooms: roomsList });
    }, (error) => {
      console.error("Error listening to rooms", error);
    });
    return () => {
      unsubscribe && unsubscribe();
    };
  }, [isOpen]);

  // Mise à jour de Firebase quand gameMode ou song change
  useEffect(() => {
    if (!gameMode || !song || !myPeerId) return;
    // Ne synchroniser que notre présence réellement établie, jamais
    // avant la validation du nom dans joinRoom.
    const presence = presenceRef.current;
    if (!presence || presence.roomId !== roomId || presence.playerName !== playerName) return;

    const presenceData = {
      name: playerName,
      peerId: myPeerId,
      gameMode: gameMode || null,
      song: song ? { index: song.index, style: song.style } : null,
    };
    presence.data = { ...presence.data, ...presenceData };
    updateOwnPresence(roomId, playerName, presenceData)
      .catch((error) => console.error("Error updating player presence", error));
  }, [gameMode, song, roomId, playerName, myPeerId]);

  // Mise à jour des informations des autres joueurs
  const updateOtherPlayersInfo = useCallback(() => {
    const openConnections = Object.values(connectionsRef.current).filter(conn => conn.open);
    
    openConnections.forEach(conn => {
      if (conn.remoteName) {
        setOtherPlayersInfo(prev => ({
          ...prev,
          [conn.remoteName]: {
            ...(prev[conn.remoteName] || {}),
            sendFunc: (msg) => {
              conn.send({ 
                type: 'game_data', 
                text: msg, 
                sender: latestRef.current.playerName, 
                gameMode: latestRef.current.gameMode 
              });
            },
          },
        }));
      }
    });
  }, [setOtherPlayersInfo]);

  // Vérification des connexions actives
  const checkIfAnyConnected = useCallback(() => {
    const openConnections = Object.values(connectionsRef.current).filter(conn => conn.open);
    
    if (openConnections.length > 0 && onConnected) {
      const broadcast = (msg) => {
        openConnections.forEach(conn => {
          conn.send({ 
            type: 'game_data', 
            text: msg, 
            sender: latestRef.current.playerName, 
            gameMode: latestRef.current.gameMode 
          });
        });
      };
      onConnected(broadcast);
    }
  }, [onConnected]);

  // Configuration de la connexion de données
  const setupDataConnection = useCallback((conn) => {
    conn.on('open', () => {
      updateOtherPlayersInfo();
      checkIfAnyConnected();
    });

    conn.on('data', (data) => {
      if (!data || data.type !== 'game_data' || !onMessage) return;
      if (typeof data.text !== 'string' || data.text.length > 20000) return;
      // L'émetteur est dérivé de la connexion, jamais du contenu :
      // un pair ne peut pas se faire passer pour un autre joueur.
      const sender = playersMappingRef.current[conn.peer] || conn.remoteName;
      if (!sender) return;
      onMessage({
        type: 'game_data',
        text: data.text,
        sender,
        gameMode: typeof data.gameMode === 'string' ? data.gameMode : null,
      });
    });
    
    conn.on('error', (err) => {
      console.error(`Error on connection with ${conn.peer}:`, err);
    });
    
    conn.on('close', () => {
      delete connectionsRef.current[conn.peer];
      updateOtherPlayersInfo();
      checkIfAnyConnected();
    });
  }, [onMessage, updateOtherPlayersInfo, checkIfAnyConnected]);

  // Le peer est créé une seule fois : il lit la configuration de connexion
  // la plus récente par ref, sans être recréé si elle change.
  const setupDataConnectionRef = useRef(setupDataConnection);
  setupDataConnectionRef.current = setupDataConnection;

  // Initialisation de PeerJS
  useEffect(() => {
    const peer = new Peer();
    
    peer.on('open', (id) => {
      setLocal({ myPeerId: id });
    });

    peer.on('error', (err) => {
      console.error('PeerJS error:', err);
    });

    peer.on('disconnected', () => {
      if (!peer.destroyed) {
        try { peer.reconnect(); } catch { /* déjà en reconnexion */ }
      }
    });

    peer.on('connection', (conn) => {
      // N'accepter que les pairs connus de la salle courante.
      const remoteName = playersMappingRef.current[conn.peer];
      if (!remoteName || connectionsRef.current[conn.peer]) {
        conn.close();
        return;
      }
      conn.remoteName = remoteName;
      connectionsRef.current[conn.peer] = conn;
      setupDataConnectionRef.current(conn);
    });
    
    peerRef.current = peer;
    
    return () => {
      if (peer && !peer.destroyed) {
        peer.destroy();
      }
    };
  }, []);

  // Retirer les listeners Firebase de la salle courante
  const clearRoomListeners = useCallback(() => {
    roomListenersRef.current.forEach((unsubscribe) => {
      try { unsubscribe(); } catch { /* déjà retiré */ }
    });
    roomListenersRef.current = [];
  }, []);

  // Reprise de notre présence si notre nœud a disparu alors que nous sommes
  // toujours dans la salle : coupure réseau (onDisconnect exécuté côté
  // serveur, review Copilot #4) ou ancien onglet rechargé dont la suppression
  // arrive après notre réservation. La reprise est atomique et conditionnée
  // à notre clientId : si un autre joueur a pris le nom entre-temps, on
  // quitte la salle au lieu d'écraser sa présence.
  const reclaimingRef = useRef(false);
  const disconnectRef = useRef(null);
  const reclaimPresence = useCallback(async () => {
    const presence = presenceRef.current;
    if (!presence || reclaimingRef.current) return;
    reclaimingRef.current = true;
    let lost = false;
    try {
      lost = !(await claimPresence(presence.roomId, presence.playerName, presence.data));
    } catch (error) {
      console.error("Error restoring presence", error);
      lost = true;
    } finally {
      reclaimingRef.current = false;
    }
    if (lost && presenceRef.current === presence) {
      presenceRef.current = null;
      if (disconnectRef.current) await disconnectRef.current();
      setError(t("multiplayer.errors.couldNotJoin"));
    }
  }, [setError, t]);

  useEffect(() => {
    const connectedRef = ref(database, '.info/connected');
    const unsubscribe = onValue(connectedRef, (snapshot) => {
      if (snapshot.val() === true) reclaimPresence();
    });
    return () => unsubscribe();
  }, [reclaimPresence]);

  // Rejoindre une salle
  const joinRoom = useCallback(async () => {
    const roomIdLocal = roomInput.trim();
    const playerNameLocal = playerNameInput.trim();

    if (!roomIdLocal || !playerNameLocal) {
      setError(t("multiplayer.errors.enterRoomAndName"));
      return;
    }
    if (!isValidRoomId(roomIdLocal)) {
      setError(t("multiplayer.errors.invalidRoomId"));
      return;
    }
    if (!isValidPlayerName(playerNameLocal)) {
      setError(t("multiplayer.errors.invalidPlayerName"));
      return;
    }
    if (!myPeerId) {
      setError(t("multiplayer.errors.waitingPeer"));
      return;
    }
    if (joiningRef.current || presenceRef.current) return;
    joiningRef.current = true;

    try {
      // Vérifier si le nom est déjà pris AVANT toute écriture et avant
      // de publier roomId/playerName dans l'état partagé : sinon les
      // effets de synchronisation écrasaient le joueur existant.
      const playersSnapshot = await get(ref(database, `rooms/${roomIdLocal}/players`));
      const playersData = playersSnapshot.exists() ? (playersSnapshot.val() || {}) : {};
      // Nom porté par un autre nœud (données héritées) : refus immédiat.
      // Le cas normal, même clé, est tranché atomiquement plus bas.
      const isNameTakenElsewhere = Object.entries(playersData)
        .some(([name, player]) => name !== playerNameLocal && player && player.name === playerNameLocal);
      if (isNameTakenElsewhere) {
        setError(t("multiplayer.errors.nameTaken"));
        return;
      }

      const myPlayerRef = ref(database, `rooms/${roomIdLocal}/players/${playerNameLocal}`);
      const playerData = {
        name: playerNameLocal,
        peerId: myPeerId,
        clientId: CLIENT_ID,
        gameMode: latestRef.current.gameMode || null,
        song: song ? { index: song.index, style: song.style } : null,
        profilePicture: selectedImage || "pdp1",
        battleState: battleState || 'waiting',
        wantsTie: Boolean(wantsTie),
      };
      // Réservation atomique du nœud (deux jonctions simultanées sous le
      // même nom ne s'écrasent plus, review Copilot #3), puis onDisconnect
      // sur notre nœud uniquement (review Copilot #5, voir claimPresence).
      const claimed = await claimPresence(roomIdLocal, playerNameLocal, playerData);
      if (!claimed) {
        setError(t("multiplayer.errors.nameTaken"));
        return;
      }

      presenceRef.current = { roomId: roomIdLocal, playerName: playerNameLocal, data: playerData };
      setRoomId(roomIdLocal);
      setPlayerName(playerNameLocal);
      setStatus("multiplayer.status.connectedWaiting");
      setError('');
      setRoomPlayers(prev => {
        if (!prev.includes(playerNameLocal)) return [...prev, playerNameLocal];
        return prev;
      });

      const playersRef = ref(database, `rooms/${roomIdLocal}/players`);

      // État initial des autres joueurs + mapping peerId -> nom
      Object.keys(playersData).forEach(remoteName => {
        if (remoteName !== playerNameLocal) {
          const remoteData = playersData[remoteName];
          if (remoteData && remoteData.peerId) {
            playersMappingRef.current[remoteData.peerId] = remoteName;
            setOtherPlayersInfo(prev => ({
              ...prev,
              [remoteName]: {
                ...(prev[remoteName] || {}),
                name: remoteName,
                gameMode: remoteData.gameMode,
                song: remoteData.song,
                profilePicture: remoteData.profilePicture || "pdp1",
              }
            }));
          }
        }
      });

      clearRoomListeners();

      // Configurer les écouteurs Firebase pour les changements
      const childAddedCallback = onChildAdded(playersRef, (snapshot) => {
        const remoteName = snapshot.key;
        const remoteData = snapshot.val();

        if (remoteName !== playerNameLocal && remoteData && remoteData.peerId) {
          playersMappingRef.current[remoteData.peerId] = remoteName;

          setOtherPlayersInfo(prev => ({
            ...prev,
            [remoteName]: {
              ...(prev[remoteName] || {}),
              name: remoteName,
              gameMode: remoteData.gameMode,
              song: remoteData.song,
              profilePicture: remoteData.profilePicture || "pdp1",
            }
          }));

          // Initier la connexion si notre ID est inférieur
          if (myPeerId && myPeerId < remoteData.peerId) {
            if (!connectionsRef.current[remoteData.peerId] && peerRef.current) {
              const conn = peerRef.current.connect(remoteData.peerId);
              conn.remoteName = remoteName;
              connectionsRef.current[remoteData.peerId] = conn;
              setupDataConnection(conn);
            }

            toast({
              title: t("multiplayer.newPlayer"),
              description: t("multiplayer.playerJoined", { name: remoteName }),
              status: "info",
              duration: 5000,
              isClosable: true,
            });
          }
        }

        setRoomPlayers(prev => {
          if (!prev.includes(remoteName)) return [...prev, remoteName];
          return prev;
        });
      });

      // Mise à jour des informations des joueurs
      const childChangedCallback = onChildChanged(playersRef, (snapshot) => {
        const remoteName = snapshot.key;
        const remoteData = snapshot.val();

        if (remoteName !== playerNameLocal && remoteData && remoteData.peerId) {
          playersMappingRef.current[remoteData.peerId] = remoteName;
          setOtherPlayersInfo(prev => ({
            ...prev,
            [remoteName]: {
              ...prev[remoteName],
              gameMode: remoteData.gameMode,
              song: remoteData.song,
              battleState: remoteData.battleState || prev[remoteName]?.battleState || "waiting",
              wantsTie: remoteData.wantsTie || false,
              profilePicture: remoteData.profilePicture || "pdp1",
            }
          }));
        }
      });

      // Gérer le départ des joueurs
      const childRemovedCallback = onChildRemoved(playersRef, (snapshot) => {
        const remoteName = snapshot.key;
        const remoteData = snapshot.val();

        if (remoteData && remoteData.peerId) {
          const remotePeerId = remoteData.peerId;
          delete playersMappingRef.current[remotePeerId];
          if (connectionsRef.current[remotePeerId]) {
            connectionsRef.current[remotePeerId].close();
            delete connectionsRef.current[remotePeerId];
          }
        }

        setRoomPlayers(prev => prev.filter(name => name !== remoteName));
        setOtherPlayersInfo(prev => {
          const newInfo = { ...prev };
          delete newInfo[remoteName];
          return newInfo;
        });
      });

      // Notre nœud disparu alors que nous sommes toujours là : le reprendre.
      const ownNodeCallback = onValue(myPlayerRef, (snapshot) => {
        if (!snapshot.exists() && presenceRef.current?.roomId === roomIdLocal
            && presenceRef.current?.playerName === playerNameLocal) {
          reclaimPresence();
        }
      });

      // Stocker les désinscriptions pour la déconnexion et le démontage
      roomListenersRef.current = [childAddedCallback, childChangedCallback, childRemovedCallback, ownNodeCallback];

      // Initialiser la liste des joueurs
      const initialPlayers = Object.keys(playersData);
      if (initialPlayers.length > 0) {
        setRoomPlayers(prev => Array.from(new Set([...prev, ...initialPlayers])));
      }
    } catch (error) {
      console.error("Error joining room", error);
      presenceRef.current = null;
      setError(t("multiplayer.errors.couldNotJoin"));
    } finally {
      joiningRef.current = false;
    }
  }, [
    roomInput,
    playerNameInput,
    myPeerId,
    setRoomId,
    setPlayerName,
    song,
    setRoomPlayers,
    setOtherPlayersInfo,
    setupDataConnection,
    clearRoomListeners,
    toast,
    t,
    selectedImage,
    battleState,
    wantsTie,
    reclaimPresence,
    setStatus,
    setError
  ]);

  // Déconnexion
  const disconnect = useCallback(async () => {
    // Retirer les listeners de la salle avant tout le reste
    clearRoomListeners();

    // Fermer toutes les connexions
    for (const peerId in connectionsRef.current) {
      const conn = connectionsRef.current[peerId];
      if (conn) conn.close();
    }
    connectionsRef.current = {};
    playersMappingRef.current = {};

    // Supprimer notre présence de Firebase (seulement si le nœud est
    // toujours le nôtre : jamais celui d'un joueur qui aurait repris le nom).
    const presence = presenceRef.current;
    presenceRef.current = null;
    if (presence && isValidRoomId(presence.roomId) && isValidPlayerName(presence.playerName)) {
      try {
        const myPlayerRef = ref(database, `rooms/${presence.roomId}/players/${presence.playerName}`);
        await onDisconnect(myPlayerRef).cancel().catch(() => {});
        await runTransaction(myPlayerRef, releaseOwnNode(CLIENT_ID));

        // Supprimer la salle si elle est vide
        const playersSnapshot = await get(ref(database, `rooms/${presence.roomId}/players`));
        if (!playersSnapshot.exists()) {
          await remove(ref(database, `rooms/${presence.roomId}`));
        }
      } catch (error) {
        console.error("Error disconnecting from room", error);
      }
    }

    setStatus("multiplayer.status.disconnected");
    setRoomPlayers([]);
    setPlayerName('');
    setRoomId('');
    setError('');

    if (onDisconnected) onDisconnected();

    toast({
      title: t("multiplayer.disconnectedTitle"),
      description: t("multiplayer.removedFromRoom"),
      status: "success",
      duration: 5000,
      isClosable: true,
    });
  }, [clearRoomListeners, setRoomPlayers, setPlayerName, setRoomId, onDisconnected, toast, t, setStatus, setError]);
  disconnectRef.current = disconnect;

  // Nettoyage au démontage : listeners Firebase retirés, la présence
  // est supprimée par onDisconnect côté serveur.
  useEffect(() => {
    return () => {
      clearRoomListeners();
    };
  }, [clearRoomListeners]);

  // Mémoriser les props pour les sous-composants
  const roomListProps = useMemo(() => ({
    openRooms,
    colors,
    t
  }), [openRooms, colors, t]);

  const connectionInputsProps = useMemo(() => ({
    roomInput,
    setRoomInput,
    playerNameInput,
    setPlayerNameInput,
    joinRoom,
    t
  }), [roomInput, setRoomInput, playerNameInput, setPlayerNameInput, joinRoom, t]);

  const connectionButtonsProps = useMemo(() => ({
    joinRoom,
    disconnect,
    roomInput,
    playerNameInput,
    t
  }), [joinRoom, disconnect, roomInput, playerNameInput, t]);

  const playersListProps = useMemo(() => ({ t }), [t]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={["sm", "md"]}>
      <ModalOverlay bg="blackAlpha.500" />
      <ModalContent borderRadius="2xl" boxShadow="2xl" mx={2}>
        <ModalHeader
          bgGradient="linear(to-r, teal.500, green.500)"
          color="white"
          fontSize={["xl", "2xl"]}
          textAlign="center"
          borderTopRadius="2xl"
          py={2}
        >
          {t("multiplayer.title")}
        </ModalHeader>
        <ModalCloseButton color="white" />
        <ModalBody pb={4} mt={2}>
          <VStack spacing={3} align="stretch">
            <RoomList {...roomListProps} />
            <ConnectionInputs {...connectionInputsProps} />
            
            {error && (
              <Alert status="error" borderRadius="md" fontSize={["xs", "sm"]}>
                <AlertIcon />
                {error}
              </Alert>
            )}
            
            <ConnectionButtons {...connectionButtonsProps} />
            
            <Box pt={2} textAlign="center">
              <Text fontWeight="bold" fontSize={["sm", "md"]}>
                {t("multiplayer.statusLabel")} : {t(status)}
              </Text>
            </Box>
            
            {isConnected && <PlayersList {...playersListProps} />}
          </VStack>
        </ModalBody>
        <ModalFooter justifyContent="center" py={2}>
          <Button 
            onClick={onClose} 
            variant="outline" 
            colorScheme="teal" 
            size={["sm", "lg"]}
          >
            {t("common.close")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
});

export default FirebaseSignalingModal;