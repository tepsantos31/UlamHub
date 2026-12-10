import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors, fonts, radii, shadow } from '../theme/theme';
import { getPlan } from '../storage/plan';
import { getGrocery } from '../storage/grocery';
import { getTutorialState, updateTutorialState } from '../storage/tutorial';
import { openTutorial } from '../lib/helpLinks';
import { MainTabParamList, RootStackParamList } from '../navigation/types';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

interface Props {
  hasRecipe: boolean;
}

/** A four-step checklist for a first-time user. Each step ticks itself off
 * from what the person actually did, and the card hides itself for good once
 * every step is done (or when they dismiss it). */
export function GetStartedCard({ hasRecipe }: Props) {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [hasPlan, setHasPlan] = useState(false);
  const [hasGrocery, setHasGrocery] = useState(false);
  const [kitchenVisited, setKitchenVisited] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        const [state, plan, grocery] = await Promise.all([getTutorialState(), getPlan(), getGrocery()]);
        if (!mounted) return;
        setDismissed(state.checklistDismissed);
        setKitchenVisited(state.kitchenVisited);
        setHasPlan(plan.some((d) => d.dishes.some(Boolean)));
        setHasGrocery(grocery.some((g) => g.items.length > 0));
        setLoaded(true);
      })();
      return () => {
        mounted = false;
      };
    }, []),
  );

  const steps = [
    { key: 'recipe', done: hasRecipe, title: t('getStarted.addRecipe'), desc: t('getStarted.addRecipeDesc'), onPress: () => navigation.navigate('AddRecipe') },
    { key: 'plan', done: hasPlan, title: t('getStarted.planMeal'), desc: t('getStarted.planMealDesc'), onPress: () => navigation.navigate('Planner') },
    { key: 'grocery', done: hasGrocery, title: t('getStarted.groceryList'), desc: t('getStarted.groceryListDesc'), onPress: () => navigation.navigate('Grocery') },
    { key: 'kitchen', done: kitchenVisited, title: t('getStarted.kitchen'), desc: t('getStarted.kitchenDesc'), onPress: () => navigation.navigate('Kitchen') },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;

  const hide = async () => {
    setDismissed(true);
    await updateTutorialState({ checklistDismissed: true });
  };

  // Finishing everything is the end of the checklist — remember it so a later
  // deleted recipe or cleared list doesn't bring the card back.
  React.useEffect(() => {
    if (loaded && allDone && !dismissed) hide();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, allDone, dismissed]);

  if (!loaded || dismissed) return null;

  return (
    <View style={[styles.card, shadow.card]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t('getStarted.title')}</Text>
          <Text style={styles.progress}>{t('getStarted.progress', { done: doneCount, total: steps.length })}</Text>
        </View>
        <Pressable onPress={hide} hitSlop={10}>
          <Text style={styles.hide}>{t('getStarted.hide')}</Text>
        </Pressable>
      </View>

      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(doneCount / steps.length) * 100}%` }]} />
      </View>

      {steps.map((s, i) => (
        <Pressable key={s.key} onPress={s.onPress} style={[styles.step, i !== steps.length - 1 && styles.stepBorder]}>
          <View style={[styles.check, s.done && styles.checkDone]}>
            {s.done && <Text style={styles.checkMark}>✓</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.stepTitle, s.done && styles.stepTitleDone]}>{s.title}</Text>
            {!s.done && <Text style={styles.stepDesc}>{s.desc}</Text>}
          </View>
          {!s.done && <Text style={styles.arrow}>→</Text>}
        </Pressable>
      ))}

      <Pressable onPress={() => openTutorial()} style={styles.watchRow}>
        <Text style={styles.watchText}>▶ {t('getStarted.watchHowItWorks')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 22, backgroundColor: colors.white, borderRadius: radii.xl, padding: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontFamily: fonts.heading, fontSize: 18, color: colors.ink },
  progress: { fontSize: 12, color: colors.sageMuted, fontFamily: fonts.bodySemiBold, marginTop: 2 },
  hide: { fontSize: 12.5, color: colors.tertiaryText, fontFamily: fonts.bodyBold },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.mint, marginTop: 12, marginBottom: 6, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.tealDark },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  stepBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderMuted },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.borderMuted, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.tealDark, borderColor: colors.tealDark },
  checkMark: { color: colors.white, fontSize: 13, fontFamily: fonts.bodyBold },
  stepTitle: { fontFamily: fonts.bodyBold, fontSize: 14.5, color: colors.ink },
  stepTitleDone: { color: colors.tertiaryText, textDecorationLine: 'line-through' },
  stepDesc: { fontSize: 12.5, color: colors.secondaryText, marginTop: 2, lineHeight: 17 },
  arrow: { fontSize: 16, color: colors.tealLink, fontFamily: fonts.bodyBold },
  watchRow: { marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderMuted },
  watchText: { fontFamily: fonts.bodyBold, fontSize: 13.5, color: colors.tealLink },
});
