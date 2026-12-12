import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { claimTitle, decisionMeta, finalOutcome, formatDate } from '../labels';
import { colors, shadow } from '../theme';
import { IconTile, Pill, T } from './ui';

export function ClaimRow({ item, onPress }) {
  const { lang, t } = useI18n();
  const meta = decisionMeta(finalOutcome(item), t);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      {item.photos?.[0] ? (
        <Image source={{ uri: item.photos[0] }} style={styles.thumb} />
      ) : (
        <IconTile icon="car-sport-outline" size={64} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T w="semibold" size={15} numberOfLines={1}>
          {claimTitle(item, lang)}
        </T>
        <View style={styles.meta}>
          <Ionicons name="time-outline" size={14} color={colors.muted} />
          <T size={12} color={colors.muted} numberOfLines={1}>
            {formatDate(item.date, true, lang)} · {item.policyId}
          </T>
        </View>
        <Pill label={meta.short} color={meta.color} bg={meta.soft} icon={meta.icon} style={{ marginTop: 4 }} />
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  thumb: { width: 64, height: 64, borderRadius: 16 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
