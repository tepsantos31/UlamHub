import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../../navigation/types';
import { colors, fonts, radii } from '../../theme/theme';
import { PlaceholderImage } from '../../components/PlaceholderImage';
import { PillButton } from '../../components/PillButton';
import { openTutorial } from '../../lib/helpLinks';

type Props = NativeStackScreenProps<RootStackParamList, 'OnboardingCarousel'>;

const SLIDE_PHOTOS = [
  require('../../../assets/dishes/adobo.jpg'),
  require('../../../assets/dishes/sinigang.jpg'),
  require('../../../assets/dishes/pinakbet.jpg'),
  require('../../../assets/dishes/bicol.jpg'),
];

export function CarouselScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const [slide, setSlide] = useState(0);
  const insets = useSafeAreaInsets();
  // The photo keeps its full 470px on any normal phone, but shrinks on a short
  // window (e.g. an iPad running this iPhone-only app in its small phone-sized
  // frame) so the title, text and button below it never get pushed off-screen.
  const { height: windowHeight } = useWindowDimensions();
  const imageHeight = Math.min(470, Math.max(240, windowHeight - 380));
  const slides = t('onboardingCarousel.slides', { returnObjects: true }) as { title: string; body: string }[];
  const isLast = slide === slides.length - 1;

  const next = () => {
    if (isLast) navigation.navigate('OnboardingAuth');
    else setSlide((s) => s + 1);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.screenBg }}>
      <View style={[styles.imageArea, { height: imageHeight }]}>
        <PlaceholderImage source={SLIDE_PHOTOS[slide]} style={{ flex: 1 }} />
        <Pressable style={[styles.skip, { top: insets.top + 16 }]} onPress={() => navigation.navigate('OnboardingAuth')}>
          <Text style={styles.skipText}>{t('onboardingCarousel.skip')}</Text>
        </Pressable>
      </View>
      <View style={styles.bottom}>
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, { width: i === slide ? 22 : 7, backgroundColor: i === slide ? colors.tealDark : 'rgba(35,51,28,0.15)' }]} />
          ))}
        </View>
        <Text style={styles.title}>{slides[slide].title}</Text>
        <Text style={styles.body}>{slides[slide].body}</Text>
        {slide === 0 && (
          <Pressable onPress={() => openTutorial('add-recipe')} hitSlop={10}>
            <Text style={styles.demoLink}>▶ {t('onboardingCarousel.seeHowItWorks')}</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        <PillButton label={isLast ? t('onboardingCarousel.getStarted') : t('onboardingCarousel.next')} onPress={next} style={{ width: '100%' }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  imageArea: { height: 470 }, // overridden at runtime from the window height
  skip: { position: 'absolute', right: 22 },
  skipText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.sage },
  bottom: { flex: 1, paddingHorizontal: 30, paddingBottom: 34, paddingTop: 8, alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 7, marginBottom: 26 },
  dot: { height: 7, borderRadius: radii.pill },
  title: {
    fontFamily: fonts.heading,
    fontSize: 29,
    lineHeight: 33,
    color: colors.ink,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  demoLink: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.tealLink, marginTop: 14 },
  body: {
    fontSize: 15,
    lineHeight: 22.5,
    color: colors.sageMuted,
    marginTop: 14,
    maxWidth: 300,
    textAlign: 'center',
  },
});
