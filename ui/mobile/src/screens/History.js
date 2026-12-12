import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ClaimRow } from '../components/ClaimRow';
import { EmptyState, GradientHeader, StatCard, T } from '../components/ui';
import { useI18n } from '../i18n';
import { claimTitle, finalOutcome } from '../labels';
import { colors, fonts } from '../theme';

const FILTERS = ['all', 'approve', 'human_review', 'reject'];

export default function History({ history, onOpen, onClear }) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const q = query.trim().toLowerCase();
  const items = history.filter(
    (i) =>
      (filter === 'all' || finalOutcome(i) === filter) &&
      (!q || `${claimTitle(i, lang)} ${i.policyId} ${i.text} ${i.id}`.toLowerCase().includes(q)),
  );
  const approved = history.filter((i) => finalOutcome(i) === 'approve').length;

  function confirmClear() {
    Alert.alert(t('history.clearTitle'), t('history.clearText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('history.clear'), style: 'destructive', onPress: onClear },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
      <GradientHeader eyebrow="CLAIMSPILOT" title={t('history.title')} />

      <View style={styles.body}>
        <T size={15} color={colors.muted}>
          {t('history.subtitle')}
        </T>

        <View style={styles.stats}>
          <StatCard dark icon="document-text-outline" value={String(history.length)} label={t('home.statClaims')} />
          <StatCard icon="checkmark-done-outline" value={String(approved)} label={t('history.approved')} />
        </View>

        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('history.search')}
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {FILTERS.map((key) => (
            <Pressable key={key} onPress={() => setFilter(key)} style={[styles.chip, filter === key && styles.chipOn]}>
              <T w="semibold" size={14} color={filter === key ? '#fff' : colors.text}>
                {t(`filter.${key}`)}
              </T>
            </Pressable>
          ))}
          {history.length > 0 && (
            <Pressable onPress={confirmClear} style={styles.clear}>
              <T w="semibold" size={14} color={colors.reject}>
                {t('history.clear')}
              </T>
            </Pressable>
          )}
        </ScrollView>

        {items.length === 0 ? (
          <EmptyState
            icon="file-tray-outline"
            title={t(history.length ? 'history.noResult' : 'history.empty')}
            text={t(history.length ? 'history.noResultText' : 'history.emptyText')}
          />
        ) : (
          items.map((item) => <ClaimRow key={item.id} item={item} onPress={() => onOpen(item.id)} />)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, marginTop: 20 },
  stats: { flexDirection: 'row', gap: 14, marginTop: 16 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    marginTop: 18,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 14, color: colors.text },
  filters: { gap: 10, paddingVertical: 16, alignItems: 'center' },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  chipOn: { backgroundColor: colors.navy2, borderColor: colors.navy2 },
  clear: { paddingHorizontal: 8, paddingVertical: 9 },
});
