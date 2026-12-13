// Shared building blocks: text, buttons, cards, pills, header, tab bar.
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { colors, fonts, gradients, shadow } from '../theme';

export function T({ w = 'regular', size = 15, color = colors.text, style, children, ...rest }) {
  return (
    <Text
      style={[{ fontFamily: fonts[w], fontSize: size, lineHeight: Math.round(size * 1.45), color }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

const VARIANTS = {
  primary: { bg: colors.blue, fg: '#fff' },
  accent: { bg: colors.accent, fg: colors.navy },
  outline: { bg: '#fff', fg: colors.blue, border: colors.border },
  success: { bg: colors.approve, fg: '#fff' },
  danger: { bg: '#fff', fg: colors.reject, border: '#F5C2C2' },
  ghost: { bg: colors.blueSoft, fg: colors.blue },
};

export function Button({ label, onPress, variant = 'primary', icon, iconLeft, disabled, style, compact }) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: v.bg, borderColor: v.border ?? v.bg },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {iconLeft && <Ionicons name={iconLeft} size={compact ? 18 : 20} color={v.fg} />}
      <T w="semibold" size={compact ? 14 : 16} color={v.fg}>
        {label}
      </T>
      {icon && <Ionicons name={icon} size={compact ? 18 : 20} color={v.fg} />}
    </Pressable>
  );
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Pill({ label, color = colors.blue, bg = colors.blueSoft, icon, style }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      {icon && <Ionicons name={icon} size={14} color={color} />}
      <T w="semibold" size={13} color={color}>
        {label}
      </T>
    </View>
  );
}

export function IconTile({ icon, color = colors.blue, bg = colors.blueSoft, size = 48 }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg }]}>
      <Ionicons name={icon} size={size * 0.48} color={color} />
    </View>
  );
}

export function ProgressBar({ value = 0, color = colors.blue }) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

export function SectionTitle({ title, subtitle, right }) {
  return (
    <View style={styles.section}>
      <View style={{ flex: 1 }}>
        <T w="bold" size={19}>
          {title}
        </T>
        {subtitle && (
          <T size={13} color={colors.muted}>
            {subtitle}
          </T>
        )}
      </View>
      {right}
    </View>
  );
}

export function LinkButton({ label, onPress }) {
  return (
    <Pressable onPress={onPress} style={styles.link} hitSlop={8}>
      <T w="semibold" size={14} color={colors.blue}>
        {label}
      </T>
      <Ionicons name="arrow-forward" size={16} color={colors.blue} />
    </Pressable>
  );
}

// FR | EN switch. `light` = for white backgrounds (welcome screen).
export function LangToggle({ light }) {
  const { lang, setLang } = useI18n();
  return (
    <View style={[styles.langToggle, light && { backgroundColor: colors.blueSoft }]}>
      {['fr', 'en'].map((l) => {
        const on = l === lang;
        return (
          <Pressable
            key={l}
            onPress={() => setLang(l)}
            hitSlop={6}
            style={[styles.langItem, on && { backgroundColor: light ? colors.blue : '#fff' }]}
          >
            <T
              w="semibold"
              size={13}
              color={on ? (light ? '#fff' : colors.navy) : light ? colors.blue : 'rgba(255,255,255,0.8)'}
            >
              {l.toUpperCase()}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function GradientHeader({ eyebrow, title, right = <LangToggle />, children, icon = 'shield-checkmark' }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient
      colors={gradients.header}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.header, { paddingTop: insets.top + 16 }]}
    >
      <View style={styles.headerRow}>
        <View style={styles.logoTile}>
          <Ionicons name={icon} size={26} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          {eyebrow && (
            <T size={12} w="medium" color="rgba(255,255,255,0.7)" style={{ letterSpacing: 1.5 }}>
              {eyebrow}
            </T>
          )}
          <T w="bold" size={24} color="#fff">
            {title}
          </T>
        </View>
        {right}
      </View>
      {children}
    </LinearGradient>
  );
}

export function StatCard({ icon, caption, value, label, dark }) {
  const fg = dark ? '#fff' : colors.text;
  const sub = dark ? 'rgba(255,255,255,0.75)' : colors.muted;
  return (
    <View style={[styles.stat, shadow, dark && { backgroundColor: colors.navy2 }]}>
      <View style={styles.statTop}>
        <IconTile
          icon={icon}
          size={44}
          bg={dark ? 'rgba(255,255,255,0.14)' : colors.blueSoft}
          color={dark ? '#fff' : colors.blue}
        />
        {caption && (
          <T size={12} color={sub} style={{ flexShrink: 1, textAlign: 'right' }}>
            {caption}
          </T>
        )}
      </View>
      <T w="bold" size={30} color={fg} style={{ marginTop: 12 }}>
        {value}
      </T>
      <T size={13} color={sub}>
        {label}
      </T>
    </View>
  );
}

export function EmptyState({ icon, title, text }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 30 }}>
      <IconTile icon={icon} size={60} />
      <T w="semibold" size={16} style={{ marginTop: 14, textAlign: 'center' }}>
        {title}
      </T>
      {text && (
        <T size={13} color={colors.muted} style={{ textAlign: 'center', marginTop: 4 }}>
          {text}
        </T>
      )}
    </Card>
  );
}

const TABS = [
  { key: 'home', icon: 'home' },
  { key: 'history', icon: 'time' },
  null, // central button
  { key: 'review', icon: 'briefcase' },
  { key: 'agents', icon: 'hardware-chip' },
];

export function TabBar({ tab, onTab, onScan, badge }) {
  const insets = useSafeAreaInsets();
  const { t: translate } = useI18n();
  const tLabel = (key) => translate(`tab.${key}`);
  return (
    <View style={[styles.tabbar, { paddingBottom: insets.bottom + 8 }]}>
      {TABS.map((t) =>
        t ? (
          <Pressable key={t.key} onPress={() => onTab(t.key)} style={styles.tabItem}>
            <View>
              <Ionicons
                name={tab === t.key ? t.icon : `${t.icon}-outline`}
                size={24}
                color={tab === t.key ? colors.blue : colors.muted}
              />
              {t.key === 'review' && badge > 0 && (
                <View style={styles.badge}>
                  <T w="bold" size={10} color="#fff" style={{ lineHeight: 14 }}>
                    {badge}
                  </T>
                </View>
              )}
            </View>
            <T size={12} w={tab === t.key ? 'semibold' : 'regular'} color={tab === t.key ? colors.blue : colors.muted}>
              {tLabel(t.key)}
            </T>
          </Pressable>
        ) : (
          <View key="fab" style={styles.tabItem}>
            <Pressable onPress={onScan} style={({ pressed }) => [styles.fabRing, pressed && { transform: [{ scale: 0.95 }] }]}>
              <LinearGradient colors={gradients.fab} style={styles.fab}>
                <Ionicons name="scan" size={30} color="#fff" />
              </LinearGradient>
            </Pressable>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    paddingVertical: 15,
    paddingHorizontal: 22,
    borderWidth: 1,
  },
  buttonCompact: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  tile: { alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: '#EDF1F7', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  section: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 28, marginBottom: 12, gap: 12 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 999,
    padding: 3,
  },
  langItem: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  header: {
    paddingHorizontal: 22,
    paddingBottom: 28,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logoTile: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 22, padding: 16 },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  tabbar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    ...shadow,
    shadowOffset: { width: 0, height: -4 },
    elevation: 16,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 2 },
  fabRing: {
    marginTop: -38,
    padding: 6,
    borderRadius: 44,
    backgroundColor: '#fff',
    ...shadow,
  },
  fab: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.review,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});
