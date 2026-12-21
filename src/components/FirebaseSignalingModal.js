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
import { ref, get, onChildAdded, onChildChanged, onChildRemoved, remove, onValue, update, onDisconnect, runTransaction } from "firebase/database";
import { database } from '../firebase';
import { useToast } from "@chakra-ui/react";
import Peer from 'peerjs';
import { useTranslation } from 'react-i18next';
import useColors from '../hooks/useColors';
import ProfilePictureModal from './ProfilePictureModal';
import { isValidRoomId, isValidPlayerName } from '../utils/validation';
import { useAppState, useAppActions } from '../state/AppStateContext';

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
  const { playerName, isConnected, roomId, selectedImage } = multiplayer;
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

    if (isConnected && isValidRoomId(roomId) && isValidPlayerName(playerName)) {
      if (presenceRef.current) {
        presenceRef.current.data = { ...presenceRef.current.data, profilePicture: selectedImage };
      }
      update(ref(database, `rooms/${roomId}/players/${playerName}`), {
        profilePicture: selectedImage,
      }).catch((error) => console.error("Error updating profile picture", error));
    }
  }, [selectedImage, isConnected, roomId, playerName]);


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
    update(ref(database, `rooms/${roomId}/players/${playerName}`), presenceData)
      .catch((error) => console.error("Error updating player presence", error));
  }, [gameMode, song, roomId, playerName, myPeerId]);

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
      setupDataConnection(conn);
    });
    
    peerRef.current = peer;
    
    return () => {
      if (peer && !peer.destroyed) {
        peer.destroy();
      }
    };
  }, []);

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
  }, [onMessage]);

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

  // Retirer les listeners Firebase de la salle courante
  const clearRoomListeners = useCallback(() => {
    roomListenersRef.current.forEach((unsubscribe) => {
      try { unsubscribe(); } catch { /* déjà retiré */ }
    });
    roomListenersRef.current = [];
  }, []);

  // Après une coupure temporaire, onDisconnect a supprimé notre présence
  // côté serveur : à la reconnexion, la republier et réarmer le handler,
  // sinon on reste invisible et incapable de rejoindre (review Copilot #4).
  useEffect(() => {
    const connectedRef = ref(database, '.info/connected');
    const unsubscribe = onValue(connectedRef, (snapshot) => {
      if (snapshot.val() !== true) return;
      const presence = presenceRef.current;
      if (!presence) return;
      const myPlayerRef = ref(database, `rooms/${presence.roomId}/players/${presence.playerName}`);
      onDisconnect(myPlayerRef).remove()
        .then(() => update(myPlayerRef, presence.data))
        .catch((error) => {
          console.error("Error restoring presence after reconnect", error);
          // Libérer l'état local pour pouvoir rejoindre à nouveau.
          presenceRef.current = null;
          setStatus("multiplayer.status.disconnected");
          setError(t("multiplayer.errors.couldNotJoin"));
        });
    });
    return () => unsubscribe();
  }, [setStatus, setError, t]);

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
        gameMode: latestRef.current.gameMode || null,
        song: song ? { index: song.index, style: song.style } : null,
        profilePicture: selectedImage || "pdp1",
      };
      // Enregistrer la suppression automatique AVANT de publier la
      // présence : une coupure entre les deux laissait un joueur fantôme
      // sans handler (review Copilot #5). Échec = on ne rejoint pas.
      await onDisconnect(myPlayerRef).remove();
      // Réservation atomique du nœud joueur : deux jonctions simultanées
      // sous le même nom ne peuvent plus s'écraser (review Copilot #3).
      const claim = await runTransaction(myPlayerRef, (current) =>
        (current === null ? playerData : undefined));
      if (!claim.committed) {
        await onDisconnect(myPlayerRef).cancel().catch(() => {});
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

      // Stocker les désinscriptions pour la déconnexion et le démontage
      roomListenersRef.current = [childAddedCallback, childChangedCallback, childRemovedCallback];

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

    // Supprimer notre présence de Firebase
    const presence = presenceRef.current;
    presenceRef.current = null;
    if (presence && isValidRoomId(presence.roomId) && isValidPlayerName(presence.playerName)) {
      try {
        const myPlayerRef = ref(database, `rooms/${presence.roomId}/players/${presence.playerName}`);
        await onDisconnect(myPlayerRef).cancel().catch(() => {});
        await remove(myPlayerRef);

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
  }), [roomInput, playerNameInput, joinRoom, t]);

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