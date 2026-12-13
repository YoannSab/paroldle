import React, { useRef, useCallback, useState } from 'react';
import {
  Button,
  Flex,
  AlertDialog,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogBody,
  AlertDialogFooter,
} from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';

// Bornes de l'import de sauvegarde : seules les clés du jeu, en chaînes,
// en nombre et taille raisonnables. Un fichier piégé ne doit pas pouvoir
// écrire n'importe quelle clé du localStorage de l'origine.
const MAX_IMPORT_KEYS = 2000;
const MAX_IMPORT_VALUE_LENGTH = 200000;
const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;

const DBManager = () => {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  const cancelRef = useRef(null);
  const [isResetOpen, setIsResetOpen] = useState(false);

  const resetDB = useCallback(() => {
    Object.keys(localStorage)
      .filter(key => key.startsWith('paroldle_'))
      .forEach(key => localStorage.removeItem(key));
    setIsResetOpen(false);
    window.location.reload();
  }, []);

  const handleSaveDB = useCallback(() => {
    const data = Object.keys(localStorage)
      .filter(key => key.startsWith('paroldle_'))
      .reduce((acc, key) => {
        acc[key] = localStorage.getItem(key);
        return acc;
      }, {});

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "paroldle_db_backup.json";
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleLoadDB = useCallback(() => fileInputRef.current?.click(), []);

  const handleFileUpload = useCallback((e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_SIZE) {
      alert(t("settings.db.loadError"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new Error("Invalid backup format");
        }
        const entries = Object.entries(data).filter(([key, value]) =>
          key.startsWith('paroldle_') &&
          key.length <= 200 &&
          typeof value === 'string' &&
          value.length <= MAX_IMPORT_VALUE_LENGTH
        );
        if (entries.length === 0 || entries.length > MAX_IMPORT_KEYS) {
          throw new Error("Invalid backup content");
        }
        entries.forEach(([key, value]) => {
          localStorage.setItem(key, value);
        });
        alert(t("settings.db.loaded"));
        window.location.reload();
      } catch (error) {
        console.error("Error loading DB", error);
        alert(t("settings.db.loadError"));
      }
    };
    reader.onerror = () => alert(t("settings.db.loadError"));
    reader.readAsText(file);
  }, [t]);

  return (
    <>
      <Flex gap={[2, 4]} direction={['column', 'row']}>
        <Button colorScheme="red" onClick={() => setIsResetOpen(true)} size={['sm', 'md']}>
          {t("settings.db.reset")}
        </Button>
        <Button colorScheme="blue" onClick={handleSaveDB} size={['sm', 'md']}>
          {t("settings.db.save")}
        </Button>
        <Button colorScheme="green" onClick={handleLoadDB} size={['sm', 'md']}>
          {t("settings.db.load")}
        </Button>
      </Flex>
      <input
        type="file"
        accept="application/json,.json"
        ref={fileInputRef}
        style={{ display: 'none' }}
        onChange={handleFileUpload}
        aria-label={t("settings.db.load")}
      />
      <AlertDialog
        isOpen={isResetOpen}
        leastDestructiveRef={cancelRef}
        onClose={() => setIsResetOpen(false)}
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="lg" fontWeight="bold">
              {t("settings.db.reset")}
            </AlertDialogHeader>
            <AlertDialogBody>
              {t("settings.db.resetConfirm")}
            </AlertDialogBody>
            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={() => setIsResetOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button colorScheme="red" onClick={resetDB} ml={3}>
                {t("settings.db.reset")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </>
  );
};

export default DBManager;
