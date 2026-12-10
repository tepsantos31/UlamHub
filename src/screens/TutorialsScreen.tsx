import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { colors, fonts } from '../theme/theme';
import { Screen } from '../components/Screen';
import { HeaderBar } from '../components/HeaderBar';
import { PillButton } from '../components/PillButton';
import { FindRecipesCard } from '../components/FindRecipesCard';
import { GroupedList, ListRow, SectionLabel } from '../components/GroupedList';
import { openTutorial, TutorialAnchor } from '../lib/helpLinks';

type Props = NativeStackScreenProps<RootStackParamList, 'Tutorials'>;

const GROUPS: { titleKey: string; items: { anchor: TutorialAnchor; labelKey: string }[] }[] = [
  {
    titleKey: 'tutorials.groupStart',
    items: [
      { anchor: 'add-recipe', labelKey: 'tutorials.addRecipe' },
      { anchor: 'explore-app', labelKey: 'tutorials.findYourWay' },
    ],
  },
  {
    titleKey: 'tutorials.groupCook',
    items: [
      { anchor: 'cook', labelKey: 'tutorials.cook' },
      { anchor: 'meal-planner', labelKey: 'tutorials.planner' },
      { anchor: 'grocery-list', labelKey: 'tutorials.grocery' },
    ],
  },
  {
    titleKey: 'tutorials.groupAI',
    items: [
      { anchor: 'what-can-i-make', labelKey: 'tutorials.whatCanIMake' },
      { anchor: 'leftover-alchemist', labelKey: 'tutorials.leftoverAlchemist' },
    ],
  },
  {
    titleKey: 'tutorials.groupTogether',
    items: [{ anchor: 'my-kitchen', labelKey: 'tutorials.myKitchen' }],
  },
];

export function TutorialsScreen({ navigation }: Props) {
  const { t } = useTranslation();

  return (
    <Screen withTabBarSpace={false}>
      <HeaderBar title={t('tutorials.title')} onBack={() => navigation.goBack()} />
      <Text style={styles.subline}>{t('tutorials.subline')}</Text>

      <PillButton label={`▶ ${t('tutorials.watchAll')}`} onPress={() => openTutorial()} style={{ marginTop: 18 }} />

      {GROUPS.map((g) => (
        <View key={g.titleKey}>
          <SectionLabel>{t(g.titleKey)}</SectionLabel>
          <GroupedList>
            {g.items.map((item, i) => (
              <ListRow key={item.anchor} label={t(item.labelKey)} isLast={i === g.items.length - 1} onPress={() => openTutorial(item.anchor)} />
            ))}
          </GroupedList>
        </View>
      ))}

      <SectionLabel>{t('tutorials.groupFind')}</SectionLabel>
      <FindRecipesCard />

      <SectionLabel>{t('tutorials.groupStuck')}</SectionLabel>
      <GroupedList>
        <ListRow label={t('profile.needHelp')} isLast onPress={() => navigation.navigate('SupportChat')} />
      </GroupedList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  subline: { fontSize: 13.5, color: colors.secondaryText, marginTop: 10, lineHeight: 20, fontFamily: fonts.bodyMedium },
});
