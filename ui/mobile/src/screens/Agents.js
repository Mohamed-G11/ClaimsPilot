// The 4 AI agents behind ClaimsPilot + live API status (/health).
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { getHealth } from '../api';
import { Button, Card, GradientHeader, IconTile, Pill, SectionTitle, T } from '../components/ui';
import { API_URL } from '../config';
import { useI18n } from '../i18n';
import { colors } from '../theme';

const AGENTS = [
  { key: 'vision', icon: 'eye-outline' },
  { key: 'nlp', icon: 'chatbubble-ellipses-outline' },
  { key: 'policy', icon: 'document-text-outline' },
  { key: 'decision', icon: 'git-branch-outline' },
];

export default function Agents({ onIntro }) {
  const { t } = useI18n();
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    getHealth()
      .then(setHealth)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const online = health?.status === 'ok';

  function warmupStatus(value) {
    if (value === 'done') return { label: t('warmup.done'), color: colors.approve, soft: colors.approveSoft };
    if (value === 'failed') return { label: t('warmup.failed'), color: colors.review, soft: colors.reviewSoft };
    return { label: String(value ?? '—'), color: colors.muted, soft: '#EEF2F7' };
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
      <GradientHeader eyebrow="CLAIMSPILOT" title={t('agents.title')} icon="hardware-chip" />

      <View style={styles.body}>
        <Card style={{ gap: 12 }}>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: loading ? colors.muted : online ? colors.approve : colors.reject }]} />
            <View style={{ flex: 1 }}>
              <T w="semibold" size={15}>
                {t(loading ? 'agents.connecting' : online ? 'agents.online' : 'agents.offline')}
              </T>
              <T size={12} color={colors.muted} numberOfLines={1}>
                {API_URL}
              </T>
            </View>
            {loading ? (
              <ActivityIndicator color={colors.blue} />
            ) : (
              <Pressable onPress={refresh} hitSlop={8} style={styles.refresh}>
                <Ionicons name="refresh" size={20} color={colors.blue} />
              </Pressable>
            )}
          </View>
          {error && (
            <T size={13} color={colors.reject}>
              {error}
            </T>
          )}
          {health?.warmup &&
            Object.entries(health.warmup).map(([key, value]) => {
              const s = warmupStatus(value);
              return (
                <View key={key} style={styles.row}>
                  <T size={14} style={{ flex: 1 }}>
                    {t(`warmup.${key}`)}
                  </T>
                  <Pill label={s.label} color={s.color} bg={s.soft} />
                </View>
              );
            })}
        </Card>

        <SectionTitle title={t('agents.pipeline')} subtitle={t('agents.pipelineSub')} />
        {AGENTS.map((agent, i) => (
          <View key={agent.key} style={styles.agentRow}>
            <View style={styles.rail}>
              <View style={styles.railNum}>
                <T w="bold" size={13} color="#fff" style={{ lineHeight: 18 }}>
                  {i + 1}
                </T>
              </View>
              {i < AGENTS.length - 1 && <View style={styles.railLine} />}
            </View>
            <Card style={styles.agentCard}>
              <View style={styles.row}>
                <IconTile icon={agent.icon} size={44} />
                <T w="bold" size={17} style={{ flex: 1 }}>
                  {t('result.agent', { name: t(`agent.${agent.key}`) })}
                </T>
              </View>
              <T size={14} style={{ marginTop: 10 }}>
                {t(`agents.${agent.key}.role`)}
              </T>
              <T size={12} color={colors.blue} w="medium" style={{ marginTop: 6 }}>
                {t(`agents.${agent.key}.tech`)}
              </T>
            </Card>
          </View>
        ))}

        <Button variant="ghost" iconLeft="play-circle-outline" label={t('agents.intro')} onPress={onIntro} style={{ marginTop: 12 }} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, marginTop: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  refresh: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentRow: { flexDirection: 'row', gap: 12 },
  rail: { width: 28, alignItems: 'center' },
  railNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.navy2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  railLine: { flex: 1, width: 2, backgroundColor: '#C9D6F2', marginTop: 4 },
  agentCard: { flex: 1, marginBottom: 14 },
});
