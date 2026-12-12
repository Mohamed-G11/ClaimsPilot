// Handler space (human-in-the-loop): claims the Decision agent sent to human review.
// Uses the API (GET /claims...) when available, otherwise the history stored on this phone.
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { fromRecord, getClaim, listClaims } from '../api';
import { ClaimRow } from '../components/ClaimRow';
import { EmptyState, GradientHeader, StatCard, T } from '../components/ui';
import { useI18n } from '../i18n';
import { outcomeOf } from '../labels';
import { colors } from '../theme';

const MAX_CLAIMS = 30;

export default function Review({ history, onOpen, onOpenRemote }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('todo');
  const [remote, setRemote] = useState(null); // null = loading, false = API unavailable, [] = claims
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const summaries = await listClaims({ decision: 'human_review' });
      const records = await Promise.all(
        summaries.slice(0, MAX_CLAIMS).map((s) => getClaim(s.claim_id).catch(() => null)),
      );
      setRemote(records.filter(Boolean).map(fromRecord));
    } catch {
      setRemote(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const serverMode = Array.isArray(remote);
  const flagged = serverMode ? remote : history.filter((i) => outcomeOf(i.analysis) === 'human_review');
  const todo = flagged.filter((i) => !i.review);
  const done = flagged.filter((i) => i.review);
  const items = tab === 'todo' ? todo : done;
  const open = (item) => (serverMode ? onOpenRemote(item) : onOpen(item.id));

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 140 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.blue]} />}
    >
      <GradientHeader eyebrow={t('review.eyebrow')} title={t('review.title')} icon="briefcase" />

      <View style={styles.body}>
        <View style={styles.info}>
          <Ionicons name="git-branch-outline" size={20} color={colors.blue} />
          <T size={13} color={colors.muted} style={{ flex: 1 }}>
            {t('review.info')}
          </T>
        </View>

        {remote !== null && (
          <View style={[styles.mode, { backgroundColor: serverMode ? colors.approveSoft : colors.reviewSoft }]}>
            <Ionicons
              name={serverMode ? 'cloud-done-outline' : 'phone-portrait-outline'}
              size={18}
              color={serverMode ? colors.approve : colors.review}
            />
            <T size={12} style={{ flex: 1 }}>
              {t(serverMode ? 'review.server' : 'review.local')}
            </T>
          </View>
        )}

        <View style={styles.stats}>
          <StatCard dark icon="hourglass-outline" value={String(todo.length)} label={t('review.todo')} />
          <StatCard icon="checkmark-done-outline" value={String(done.length)} label={t('review.done')} />
        </View>

        <View style={styles.segment}>
          {[
            ['todo', `${t('review.todo')} (${todo.length})`],
            ['done', `${t('review.done')} (${done.length})`],
          ].map(([key, label]) => (
            <Pressable key={key} onPress={() => setTab(key)} style={[styles.segItem, tab === key && styles.segOn]}>
              <T w="semibold" size={14} color={tab === key ? '#fff' : colors.muted}>
                {label}
              </T>
            </Pressable>
          ))}
        </View>

        {remote === null ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.blue} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={tab === 'todo' ? 'checkmark-done-circle-outline' : 'file-tray-outline'}
            title={t(tab === 'todo' ? 'review.emptyTodo' : 'review.emptyDone')}
            text={t(tab === 'todo' ? 'review.emptyTodoText' : 'review.emptyDoneText')}
          />
        ) : (
          items.map((item) => <ClaimRow key={item.id} item={item} onPress={() => open(item)} />)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, marginTop: 20 },
  info: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: 18,
    padding: 14,
  },
  mode: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 14, padding: 10, marginTop: 10 },
  stats: { flexDirection: 'row', gap: 14, marginTop: 16 },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#E8EDF5',
    borderRadius: 18,
    padding: 4,
    marginVertical: 18,
  },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14 },
  segOn: { backgroundColor: colors.navy2 },
});
