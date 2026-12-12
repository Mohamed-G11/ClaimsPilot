import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ClaimRow } from '../components/ClaimRow';
import { Button, Card, EmptyState, GradientHeader, IconTile, LinkButton, SectionTitle, StatCard, T } from '../components/ui';
import { useI18n } from '../i18n';
import { formatDate } from '../labels';
import { colors, gradients, shadow } from '../theme';

const STEPS = [
  { icon: 'camera-outline', n: 1 },
  { icon: 'chatbubble-ellipses-outline', n: 2 },
  { icon: 'sparkles-outline', n: 3 },
];

export default function Home({ history, onDeclare, onOpen, onSeeAll }) {
  const { lang, t } = useI18n();
  const now = new Date();
  const hour = now.getHours();
  const greeting = t(hour < 12 ? 'home.morning' : hour < 18 ? 'home.afternoon' : 'home.evening');
  const confidences = history.map((i) => i.analysis?.decision?.confidence).filter((c) => typeof c === 'number');
  const avg = confidences.length
    ? `${Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100)}%`
    : '—';

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
      <GradientHeader eyebrow={t('home.eyebrow')} title="ClaimsPilot">
        <T size={14} color="rgba(255,255,255,0.75)" style={{ marginTop: 22 }}>
          {t('home.today', { date: formatDate(now.toISOString(), false, lang) })}
        </T>
        <T w="bold" size={30} color="#fff">
          {greeting} 👋
        </T>
        <T size={15} color="rgba(255,255,255,0.82)">
          {t('home.tagline')}
        </T>
      </GradientHeader>

      <View style={styles.body}>
        <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow]}>
          <Ionicons name="car-sport" size={180} color="rgba(255,255,255,0.08)" style={styles.heroIcon} />
          <View style={styles.heroBadge}>
            <Ionicons name="sparkles" size={14} color={colors.accent} />
            <T w="semibold" size={12} color="#fff" style={{ letterSpacing: 1.5 }}>
              {t('home.heroBadge')}
            </T>
          </View>
          <T w="bold" size={24} color="#fff" style={{ marginTop: 16 }}>
            {t('home.heroTitle')}
          </T>
          <T size={14} color="rgba(255,255,255,0.8)" style={{ marginTop: 4, maxWidth: '85%' }}>
            {t('home.heroText')}
          </T>
          <Button
            label={t('home.heroCta')}
            icon="arrow-forward"
            variant="accent"
            onPress={onDeclare}
            style={{ alignSelf: 'flex-start', marginTop: 18 }}
          />
        </LinearGradient>

        <View style={styles.stats}>
          <StatCard icon="document-text-outline" caption={t('home.statSince')} value={String(history.length)} label={t('home.statClaims')} />
          <StatCard icon="analytics-outline" caption={t('home.statAll')} value={avg} label={t('home.statConfidence')} />
        </View>

        <SectionTitle
          title={t('home.recent')}
          subtitle={t('home.recentSub')}
          right={history.length > 0 ? <LinkButton label={t('common.seeAll')} onPress={onSeeAll} /> : null}
        />
        {history.length === 0 ? (
          <EmptyState icon="car-outline" title={t('home.emptyTitle')} text={t('home.emptyText')} />
        ) : (
          history.slice(0, 3).map((item) => <ClaimRow key={item.id} item={item} onPress={() => onOpen(item.id)} />)
        )}

        <SectionTitle title={t('home.how')} />
        <Card style={{ gap: 16 }}>
          {STEPS.map((s) => (
            <View key={s.n} style={styles.step}>
              <IconTile icon={s.icon} size={46} />
              <View style={{ flex: 1 }}>
                <T w="semibold" size={15}>
                  {s.n}. {t(`home.step${s.n}t`)}
                </T>
                <T size={13} color={colors.muted}>
                  {t(`home.step${s.n}`)}
                </T>
              </View>
            </View>
          ))}
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, marginTop: 22 },
  hero: { borderRadius: 30, padding: 22, overflow: 'hidden' },
  heroIcon: { position: 'absolute', right: -30, bottom: -40 },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  stats: { flexDirection: 'row', gap: 14, marginTop: 18 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
