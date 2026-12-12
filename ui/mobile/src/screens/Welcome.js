import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, LangToggle, T } from '../components/ui';
import { useI18n } from '../i18n';
import { colors, gradients, shadow } from '../theme';

function Corner({ style }) {
  return <View style={[styles.corner, style]} />;
}

export default function Welcome({ onStart }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <View style={[styles.page, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.brand}>
        <Ionicons name="shield-checkmark" size={30} color={colors.blue} />
        <T w="bold" size={24} style={{ flex: 1 }}>
          claimspilot
        </T>
        <LangToggle light />
      </View>

      <T w="semibold" size={13} color={colors.blue} style={styles.eyebrow}>
        {t('welcome.eyebrow')}
      </T>
      <T w="bold" size={34} style={{ lineHeight: 42 }}>
        {t('welcome.title')}
      </T>
      <T size={15} color={colors.muted} style={{ marginTop: 8 }}>
        {t('welcome.subtitle')}
      </T>

      <View style={styles.heroWrap}>
        <View style={styles.blob} />
        <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow]}>
          <Corner style={{ top: 18, left: 18, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 14 }} />
          <Corner style={{ top: 18, right: 18, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 14 }} />
          <Corner style={{ bottom: 18, left: 18, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 14 }} />
          <Corner style={{ bottom: 18, right: 18, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 14 }} />

          <Ionicons name="car-sport" size={190} color="rgba(255,255,255,0.92)" />

          <View style={styles.detection}>
            <View style={styles.detectionLabel}>
              <T w="semibold" size={11} color={colors.navy}>
                {t('welcome.detection')}
              </T>
            </View>
          </View>

          <View style={styles.sparkle}>
            <Ionicons name="sparkles" size={26} color={colors.blue} />
          </View>
          <View style={styles.trust}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.approve} />
            <T w="semibold" size={13}>
              {t('welcome.trust')}
            </T>
          </View>
        </LinearGradient>
      </View>

      <Button label={t('welcome.start')} icon="arrow-forward" onPress={onStart} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 24 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { letterSpacing: 2, marginTop: 32, marginBottom: 6 },
  heroWrap: {
    flex: 1,
    marginVertical: 24,
    borderRadius: 36,
    backgroundColor: colors.blueSoft,
    padding: 26,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  blob: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#DCE7FF',
    top: -60,
    right: -80,
  },
  hero: { flex: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: colors.accent },
  detection: {
    position: 'absolute',
    width: 74,
    height: 46,
    right: '20%',
    top: '42%',
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: 6,
  },
  detectionLabel: {
    position: 'absolute',
    top: -24,
    right: -2,
    backgroundColor: colors.accent,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    width: 150,
    alignItems: 'center',
  },
  sparkle: {
    position: 'absolute',
    top: 56,
    left: 34,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trust: {
    position: 'absolute',
    bottom: 40,
    right: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
});
