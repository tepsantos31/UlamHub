import React, { useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, fonts, radii, shadow } from '../theme/theme';
import { openRecipeSearch, RecipeSource } from '../lib/helpLinks';

const SOURCES: { key: RecipeSource; label: string; tint: string }[] = [
  { key: 'youtube', label: 'YouTube', tint: colors.coralBg },
  { key: 'tiktok', label: 'TikTok', tint: colors.mint },
  { key: 'instagram', label: 'Instagram', tint: colors.gold },
  { key: 'google', label: 'Google', tint: '#E9EBDD' },
];

/** Sends a new user out to the places recipes already live, with the shortest
 * possible instructions for getting one back into UlamHub. */
export function FindRecipesCard() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  return (
    <View style={[styles.card, shadow.soft]}>
      <Text style={styles.title}>{t('findRecipes.title')}</Text>
      <Text style={styles.body}>{t('findRecipes.body')}</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('findRecipes.placeholder')}
        placeholderTextColor={colors.tertiaryText}
        autoCorrect={false}
        returnKeyType="search"
        style={styles.input}
      />
      <View style={styles.row}>
        {SOURCES.map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="button"
            accessibilityLabel={t('findRecipes.searchOn', { source: s.label })}
            onPress={() => openRecipeSearch(s.key, query, t('findRecipes.couldNotOpenTitle'), t('findRecipes.couldNotOpenBody'))}
            style={[styles.chip, { backgroundColor: s.tint }]}
          >
            <Text style={styles.chipText}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>{t('findRecipes.hint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 16, borderWidth: 1, borderColor: colors.borderMuted },
  title: { fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.ink },
  body: { fontSize: 13, color: colors.secondaryText, marginTop: 4, lineHeight: 19 },
  input: { height: 44, backgroundColor: colors.screenBg, borderRadius: 12, paddingHorizontal: 14, marginTop: 12, fontSize: 14, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingHorizontal: 14, height: 38, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: fonts.bodyBold, fontSize: 13, color: '#2C4642' },
  hint: { fontSize: 12.5, color: colors.sageMuted, marginTop: 12, lineHeight: 18 },
});
