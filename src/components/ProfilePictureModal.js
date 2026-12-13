import React from 'react';
import {
    Modal,
    ModalOverlay,
    ModalContent,
    ModalHeader,
    ModalFooter,
    ModalBody,
    ModalCloseButton,
    Button,
    Image,
    Grid,
    useDisclosure,
} from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import { useAppState, useAppActions } from '../state/AppStateContext';

const ProfilePictureModal = () => {
    const { multiplayer: { selectedImage } } = useAppState();
    const { patchMultiplayer } = useAppActions();
    const setSelectedImage = (selectedImage) => patchMultiplayer({ selectedImage });
    const { isOpen, onOpen, onClose } = useDisclosure();
    const { t } = useTranslation();

    const handleImageClick = (image) => {
        setSelectedImage(image);
        onClose();
    };

    // fetch image from public folder
    const images = [...Array.from({ length: 22 }, (_, i) => `pdp${i + 1}`)];

    const handleSave = () => {
        // Save the selected image
        onClose();
    };

    return (
        <>
            <Button
                variant="unstyled"
                onClick={onOpen}
                aria-label={t("modals.profilePicture.select")}
                height="auto"
                _hover={{ transform: 'scale(1.1)', transition: 'transform 0.2s' }}
            >
                <Image
                    src={`/characters/${selectedImage}.png`}
                    alt=""
                    boxSize={{ base: '70px', sm: '80px', md: '110px' }}
                    objectFit="cover"
                    border={'3px solid black'}
                />
            </Button>

            <Modal isOpen={isOpen} onClose={onClose} size={{ base: "xs", xl: "md" }}>
                <ModalOverlay />
                <ModalContent mx={2}>
                    <ModalHeader fontSize={{ base: "md", xl: "xl" }}>{t("modals.profilePicture.select")}</ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        <Grid templateColumns={{ base: "repeat(4, 1fr)", sm: "repeat(4, 1fr)", xl: "repeat(5, 1fr)" }} gap={2}>
                            {images.map((image, index) => (
                                <Button
                                    key={index}
                                    variant="unstyled"
                                    height="auto"
                                    aria-label={t("modals.profilePicture.selectNumber", { number: index + 1 })}
                                    aria-pressed={selectedImage === image}
                                    onClick={() => handleImageClick(image)}
                                    _hover={{ transform: 'scale(1.1)' }}
                                >
                                    <Image
                                        src={`/characters/${image}.png`}
                                        alt=""
                                        loading="lazy"
                                        boxSize={{ base: '50px', sm: '70px', xl: '100px' }}
                                        objectFit="cover"
                                        border={selectedImage === image ? '3px solid blue' : 'none'}
                                    />
                                </Button>
                            ))}
                        </Grid>
                    </ModalBody>

                    <ModalFooter>
                        <Button colorScheme="blue" mr={3} onClick={handleSave} size={{ base: "sm", sm: "md" }}>
                            {t("common.save")}
                        </Button>
                        <Button variant="ghost" onClick={onClose} size={{ base: "sm", sm: "md" }}>{t("common.cancel")}</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    );
};

export default ProfilePictureModal;
