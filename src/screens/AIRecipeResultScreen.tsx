import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { colors, fonts, radii } from '../theme/theme';
import { Screen } from '../components/Screen';
import { HeaderBar } from '../components/HeaderBar';
import { PillButton } from '../components/PillButton';

type Props = NativeStackScreenProps<RootStackParamList, 'AIRecipeResult'>;

// Where a Leftover Alchemist idea lands before it's anything permanent. The
// suggestion exists only in memory: the user can cook it straight away and
// decide afterwards (Cook Mode asks), save it now, or go back and leave it.
export function AIRecipeResultScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { extracted, method } = route.params;
  const canCook = extracted.steps.length > 0;

  return (
    <Screen withTabBarSpace={false}>
      <HeaderBar onBack={() => navigation.goBack()} />
      <View style={styles.badge}>
        <Text style={{ fontSize: 22 }}>{method === 'leftover' ? '🧪' : '💡'}</Text>
      </View>
      <Text style={styles.title}>{t('aiResult.title')}</Text>
      <Text style={styles.subtitle}>{t('aiResult.notSavedNote')}</Text>

      <View style={styles.resultCard}>
        <View style={styles.badgeRow}>
          <Text style={[styles.resultBadge, { backgroundColor: colors.mint, color: colors.tealLink }]}>{extracted.country}</Text>
          <Text style={[styles.resultBadge, { backgroundColor: colors.gold, color: colors.goldText }]}>{extracted.type}</Text>
        </View>
        <Text style={styles.resultName}>{extracted.name}</Text>
        <Text style={styles.resultMeta}>
          {t('recipeDetail.timeMinutes', { count: extracted.timeMinutes })} · {extracted.kcal} kcal · {t('aiResult.stepCount', { count: extracted.steps.length })}
        </Text>

        <Text style={styles.ingHeader}>{t('aiResult.ingredients')}</Text>
        {extracted.ingredients.map((ing, i) => (
          <Text key={i} style={styles.ingLine}>
            • {ing.qty} {ing.unit} {ing.name}
          </Text>
        ))}
      </View>

      <PillButton
        label={t('aiResult.startCooking')}
        onPress={() => navigation.navigate('CookMode', { draft: extracted, draftMethod: method })}
        disabled={!canCook}
        style={{ marginTop: 20 }}
      />
      <PillButton
        label={t('aiResult.saveToCookbook')}
        onPress={() =>
          // Home underneath, so backing out of the review lands there rather
          // than back on a form whose suggestion has just been saved.
          navigation.reset({ index: 1, routes: [{ name: 'Main' }, { name: 'AddRecipeReview', params: { method, extracted } }] })
        }
        variant="secondary"
        style={{ marginTop: 10 }}
      />
      <PillButton label={t('aiResult.tryAgain')} onPress={() => navigation.goBack()} variant="ghost" style={{ marginTop: 10 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  title: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, marginTop: 14 },
  subtitle: { fontSize: 14, color: colors.sageMuted, marginTop: 8, lineHeight: 21 },
  resultCard: { backgroundColor: colors.white, borderRadius: radii.xl, padding: 18, marginTop: 20 },
  badgeRow: { flexDirection: 'row', gap: 8 },
  resultBadge: { fontFamily: fonts.bodyBold, fontSize: 11.5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  resultName: { fontFamily: fonts.heading, fontSize: 21, color: colors.ink, marginTop: 12 },
  resultMeta: { fontSize: 13, color: colors.sageMuted, marginTop: 6 },
  ingHeader: { fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.ink, marginTop: 16, marginBottom: 6 },
  ingLine: { fontSize: 14, color: colors.ink, lineHeight: 22 },
});
