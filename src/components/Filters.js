import { memo, useMemo } from 'react';
import { 
  Box, 
  Heading, 
  Stack, 
  Divider, 
  Checkbox, 
  CheckboxGroup, 
  Text, 
  useBreakpointValue 
} from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import useColors from '../hooks/useColors';
import { styleEmojis, styleLabelKeys } from '../constants';
import { useAppState } from '../state/AppStateContext';

// Composants optimisés pour éviter les re-renders
const LanguageFilter = memo(({ availableLanguages, selectedLanguages, setSelectedLanguages, stackDirection, t }) => (
  <Box>
    <Text fontWeight="bold" mb={2}>
      {t("settings.language")}
    </Text>
    <CheckboxGroup value={selectedLanguages} onChange={setSelectedLanguages}>
      <Stack direction={stackDirection} wrap="wrap" spacing={2}>
        {availableLanguages.map((lang) => (
          <Checkbox key={lang} value={lang} size={["sm", "md"]}>
            {lang === 'french'
              ? t("filters.language.french")
              : lang === 'italian'
                ? t("filters.language.italian")
                : lang === 'english'
                  ? t("filters.language.english")
                  : undefined}
          </Checkbox>
        ))}
      </Stack>
    </CheckboxGroup>
  </Box>
));

const DecadesFilter = memo(({ availableDecades, selectedDecades, setSelectedDecades, stackDirection, t }) => {
  const handleChange = useMemo(() => 
    (vals) => setSelectedDecades(vals.map(Number)), 
    [setSelectedDecades]
  );
  
  return (
    <Box>
      <Text fontWeight="bold" mb={2}>
        {t("filters.decades")}
      </Text>
      <CheckboxGroup
        value={selectedDecades.map(String)}
        onChange={handleChange}
      >
        <Stack direction={stackDirection} wrap="wrap" spacing={2}>
          {availableDecades.map((decade) => (
            <Checkbox key={decade} value={String(decade)} size={["sm", "md"]}>
              {decade}s
            </Checkbox>
          ))}
        </Stack>
      </CheckboxGroup>
    </Box>
  );
});

const StyleFilter = memo(({ availableStyles, selectedStyles, setSelectedStyles, stackDirection, t }) => (
  <Box>
    <Text fontWeight="bold" mb={2}>
      {t("filters.style")}
    </Text>
    <CheckboxGroup value={selectedStyles} onChange={setSelectedStyles}>
      <Stack direction={stackDirection} wrap="wrap" spacing={2}>
        {availableStyles.map((style) => (
          <Checkbox key={style} value={style} size={["sm", "md"]}>
            {styleLabelKeys[style] ? t(styleLabelKeys[style]) : style} {styleEmojis[style]}
          </Checkbox>
        ))}
      </Stack>
    </CheckboxGroup>
  </Box>
));

const StatusFilter = memo(({ 
  filterAvailable, 
  setFilterAvailable, 
  selectedStatuses, 
  setSelectedStatuses, 
  stackDirection, 
  t 
}) => {
  const handleFilterAvailableChange = useMemo(() => 
    (e) => setFilterAvailable(e.target.checked), 
    [setFilterAvailable]
  );
  
  return (
    <Box>
      <Text fontWeight="bold" mb={2}>
        {t("filters.songStatus")}
      </Text>
      <CheckboxGroup value={selectedStatuses} onChange={setSelectedStatuses}>
        <Stack direction={stackDirection} wrap="wrap" spacing={2}>
          <Checkbox
            isChecked={filterAvailable}
            onChange={handleFilterAvailableChange}
            size={["sm", "md"]}
          >
            {t("filters.status.unlocked")}
          </Checkbox>
          <Checkbox value="not_found" size={["sm", "md"]}>{t("filters.status.notFound")}</Checkbox>
          <Checkbox value="hardcore" size={["sm", "md"]}>{t("filters.status.foundHardcore")}</Checkbox>
          <Checkbox value="normal" size={["sm", "md"]}>{t("filters.status.foundNormal")}</Checkbox>
          <Checkbox value="abandonned" size={["sm", "md"]}>{t("filters.status.abandoned")}</Checkbox>
        </Stack>
      </CheckboxGroup>
    </Box>
  );
});

// Composant principal
const Filters = memo(({
  availableLanguages,
  availableDecades,
  availableStyles,
  selectedLanguages,
  setSelectedLanguages,
  selectedDecades,
  setSelectedDecades,
  selectedStyles,
  setSelectedStyles,
  filterAvailable,
  setFilterAvailable,
  selectedStatuses,
  setSelectedStatuses,
}) => {
  const { game: { mode: gameMode } } = useAppState();
  const colors = useColors();
  const { t } = useTranslation();
  // Utiliser directement les arrays pour les breakpoints plutôt que des objets
  // Cela évite de recalculer à chaque rendu ou redimensionnement
  const padding = useBreakpointValue([3, 3, 6]);
  const stackDirection = useBreakpointValue(["row", "row", "row"]);
  const headingSize = useBreakpointValue(["md", "md", "lg"]);

  // Mémoriser les props pour les sous-composants
  const languageFilterProps = useMemo(() => ({
    availableLanguages,
    selectedLanguages,
    setSelectedLanguages,
    stackDirection,
    t
  }), [availableLanguages, selectedLanguages, setSelectedLanguages, stackDirection, t]);

  const decadesFilterProps = useMemo(() => ({
    availableDecades,
    selectedDecades,
    setSelectedDecades,
    stackDirection,
    t
  }), [availableDecades, selectedDecades, setSelectedDecades, stackDirection, t]);

  const styleFilterProps = useMemo(() => ({
    availableStyles,
    selectedStyles,
    setSelectedStyles,
    stackDirection,
    t
  }), [availableStyles, selectedStyles, setSelectedStyles, stackDirection, t]);

  const statusFilterProps = useMemo(() => ({
    filterAvailable,
    setFilterAvailable,
    selectedStatuses,
    setSelectedStatuses,
    stackDirection,
    t
  }), [filterAvailable, setFilterAvailable, selectedStatuses, setSelectedStatuses, stackDirection, t]);

  return (
    <Box 
      bg={colors.filtersBg} 
      p={padding} 
      borderRadius="3xl" 
      boxShadow="md" 
      mt={[3, 3, 3, 6]} 
      width="100%"
    >
      <Heading size={headingSize} textAlign="center" mb={4}>
        {t("filters.title")}
      </Heading>
      <Divider 
        width="80%" 
        borderWidth="2px" 
        borderColor={colors.text} 
        mx="auto" 
        mb={[2, 2, 4]} 
      />
      <Stack spacing={4}>
        <LanguageFilter {...languageFilterProps} />
        <DecadesFilter {...decadesFilterProps} />
        <StyleFilter {...styleFilterProps} />
        {gameMode !== 'battle' && <StatusFilter {...statusFilterProps} />}
      </Stack>
    </Box>
  );
});

export default Filters;