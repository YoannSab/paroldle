// HardcorePromptModal.js
import React, { memo } from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Text,
  Stack,
} from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { useAppState, useAppDispatch, useAppActions } from '../state/AppStateContext';

// Composant mémorisé pour les boutons du footer
const ModalButtons = memo(({ onConfirm, onDecline, t }) => (
  <Stack 
    direction="row"
    spacing={3} 
    width="100%"
  >
    <Button 
      colorScheme="green" 
      w="100%" 
      onClick={onConfirm}
      size={["sm", "md"]}
    >
      {t("common.yes")}
    </Button>
    <Button 
      variant="ghost" 
      w="100%" 
      onClick={onDecline}
      size={["sm", "md"]}
    >
      {t("common.no")}
    </Button>
  </Stack>
));

// Composant principal optimisé
const HardcorePromptModal = memo(() => {
  const { ui } = useAppState();
  const dispatch = useAppDispatch();
  const { patchUi } = useAppActions();
  const isOpen = ui.showHardcorePrompt;
  const onConfirm = () => {
    dispatch({ type: 'GAME_STATE_CHANGED', gameState: 'guessing_hardcore' });
    patchUi({ showHardcorePrompt: false });
  };
  const onDecline = () => patchUi({ showHardcorePrompt: false });
  const { t } = useTranslation();

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={() => {}} 
      isCentered 
      size={["xs", "sm", "md"]}
    >
      <ModalOverlay />
      <ModalContent mx={4}>
        <ModalHeader 
          textAlign="center" 
          fontSize={["lg", "xl"]}
          py={[3, 5]}
        >
          🔥 {t("modals.hardcore.title")} 🔥
        </ModalHeader>
        <ModalBody>
          <Text 
            fontSize={["sm", "md"]}
            textAlign="center"
          >
            {t("modals.hardcore.prompt")}
          </Text>
        </ModalBody>
        <ModalFooter>
          <ModalButtons 
            onConfirm={onConfirm} 
            onDecline={onDecline} 
            t={t} 
          />
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
});

export default HardcorePromptModal;