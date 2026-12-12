// Claim result: photo header + sheet with decision, damages, coverage, reasons,
// technical details. In "review" mode it adds the handler's approve/reject panel.
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, IconTile, Pill, ProgressBar, SectionTitle, T } from '../components/ui';
import { useI18n } from '../i18n';
import {
  TYPE_ICON,
  decisionMeta,
  formatDate,
  outcomeOf,
  partLabel,
  percent,
  policyInfo,
  severityLabel,
  translateReason,
  typeLabel,
} from '../labels';
import { colors, fonts, gradients } from '../theme';

function coverageOf(policy) {
  const covered = policy?.covered;
  if (covered === true) return { icon: 'shield-checkmark', color: colors.approve, soft: colors.approveSoft, key: 'cov.yes' };
  if (covered === false) return { icon: 'close-circle', color: colors.reject, soft: colors.rejectSoft, key: 'cov.no' };
  return { icon: 'help-circle', color: colors.review, soft: colors.reviewSoft, key: 'cov.unknown' };
}

function agentStatus(value = '') {
  if (value === 'real' || value === 'langgraph') return { key: 'status.real', color: colors.approve, soft: colors.approveSoft };
  if (value.startsWith('stub') || value.startsWith('rules') || value.startsWith('safety'))
    return { key: 'status.fallback', color: colors.review, soft: colors.reviewSoft };
  return { label: value || '—', color: colors.muted, soft: '#EEF2F7' };
}

const PHOTO_HEIGHT = 340;

// Draws the vision bboxes on the header photo (resizeMode "cover").
// bbox = [x1, y1, x2, y2] in pixels, or normalised 0-1 (both handled).
function DetectionBoxes({ uri, size, damages, lang, width, height }) {
  const [natural, setNatural] = useState(size?.w && size?.h ? size : null);

  useEffect(() => {
    if (size?.w && size?.h) {
      setNatural(size);
      return;
    }
    Image.getSize(uri, (w, h) => setNatural({ w, h }), () => setNatural(null));
  }, [uri, size]);

  if (!natural || !width) return null;
  const scale = Math.max(width / natural.w, height / natural.h);
  const ox = (width - natural.w * scale) / 2;
  const oy = (height - natural.h * scale) / 2;

  return damages.map((dm, i) => {
    const b = dm.bbox;
    if (!Array.isArray(b) || b.length < 4) return null;
    const normalised = b.every((v) => v <= 1.0001);
    const [x1, y1, x2, y2] = normalised
      ? [b[0] * natural.w, b[1] * natural.h, b[2] * natural.w, b[3] * natural.h]
      : b;
    const left = x1 * scale + ox;
    const top = y1 * scale + oy;
    return (
      <View
        key={i}
        pointerEvents="none"
        style={[styles.box, { left, top, width: (x2 - x1) * scale, height: (y2 - y1) * scale }]}
      >
        <View style={[styles.boxLabel, top < 26 ? { top: 2, left: 2 } : null]}>
          <T w="semibold" size={11} color={colors.navy} style={{ lineHeight: 17 }} numberOfLines={1}>
            {partLabel(dm.part, lang)} · {percent(dm.confidence)}
          </T>
        </View>
      </View>
    );
  });
}

export default function Result({ item, onBack, mode = 'client', onReview }) {
  const insets = useSafeAreaInsets();
  const { lang, t } = useI18n();
  const { width: screenWidth } = useWindowDimensions();
  const [showBoxes, setShowBoxes] = useState(true);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [showTech, setShowTech] = useState(false);
  const [note, setNote] = useState('');

  const a = item.analysis ?? {};
  const d = a.decision ?? {};
  const agentOutcome = outcomeOf(a);
  const outcome = item.review?.decision ?? agentOutcome;
  const meta = decisionMeta(outcome, t);
  const damages = a.vision?.damages ?? [];
  const reasons = Array.isArray(d.reasons) ? d.reasons : d.explanation ? [d.explanation] : [];
  const coverage = coverageOf(a.policy);
  const policyText = a.policy?.explanation ?? a.policy?.answer ?? a.policy?.summary;
  const clauses = Array.isArray(a.policy?.clauses) ? a.policy.clauses.slice(0, 3) : [];
  const photo = item.photos?.[photoIndex];
  const waiting = agentOutcome === 'human_review' && !item.review;
  const singlePhoto = item.photos?.length === 1;
  const canDrawBoxes = Boolean(photo) && singlePhoto && damages.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.photoWrap}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} />
          ) : (
            <LinearGradient colors={gradients.hero} style={[StyleSheet.absoluteFill, styles.center]}>
              <Ionicons name="car-sport" size={120} color="rgba(255,255,255,0.3)" />
            </LinearGradient>
          )}
          {canDrawBoxes && showBoxes && (
            <DetectionBoxes
              uri={photo}
              size={item.photoSizes?.[0]}
              damages={damages}
              lang={lang}
              width={screenWidth}
              height={PHOTO_HEIGHT}
            />
          )}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent']} style={styles.photoShade} pointerEvents="none" />
          <View style={[styles.photoBar, { top: insets.top + 8 }]}>
            <Pressable onPress={onBack} style={styles.back} hitSlop={8}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </Pressable>
            <View style={styles.photoActions}>
              {mode === 'review' && <Pill label={t('result.handlerBadge')} icon="briefcase" color="#fff" bg="rgba(0,0,0,0.35)" />}
              {canDrawBoxes && (
                <Pressable onPress={() => setShowBoxes(!showBoxes)} style={styles.back} hitSlop={8}>
                  <Ionicons name={showBoxes ? 'scan' : 'scan-outline'} size={22} color={showBoxes ? colors.accent : '#fff'} />
                </Pressable>
              )}
            </View>
          </View>
        </View>

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {item.photos?.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {item.photos.map((uri, i) => (
                <Pressable key={`${uri}-${i}`} onPress={() => setPhotoIndex(i)}>
                  <Image source={{ uri }} style={[styles.stripPhoto, i === photoIndex && styles.stripOn]} />
                </Pressable>
              ))}
            </ScrollView>
          )}

          <View style={[styles.decision, { backgroundColor: meta.soft, borderColor: `${meta.color}33` }]}>
            <View style={[styles.decisionIcon, { backgroundColor: meta.color }]}>
              <Ionicons name={meta.icon} size={30} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <T size={12} w="medium" color={meta.color} style={{ letterSpacing: 1.2 }}>
                {t(item.review ? 'result.handlerDecision' : 'result.decision')}
              </T>
              <T w="bold" size={24} color={meta.color}>
                {meta.label}
              </T>
              <T size={13} color={colors.text}>
                {item.review ? t('result.reviewedOn', { date: formatDate(item.review.date, true, lang) }) : meta.message}
              </T>
            </View>
          </View>
          {item.review?.note ? (
            <Card style={{ marginTop: 12, flexDirection: 'row', gap: 10 }}>
              <Ionicons name="chatbox-ellipses-outline" size={20} color={colors.blue} />
              <T size={14} style={{ flex: 1 }}>
                {item.review.note}
              </T>
            </Card>
          ) : null}
          {waiting && mode === 'client' && (
            <View style={styles.info}>
              <Ionicons name="information-circle" size={20} color={colors.review} />
              <T size={13} style={{ flex: 1 }}>
                {t('result.waiting')}
              </T>
            </View>
          )}

          <View style={styles.metaRow}>
            <Pill label={t('result.confidence', { v: percent(d.confidence) })} icon="analytics-outline" />
            <Pill label={policyInfo(item.policyId, lang).insurer} icon="shield-half-outline" />
            <Pill label={formatDate(item.date, false, lang)} icon="calendar-outline" />
            {a.vision?.severity && (
              <Pill
                label={t('result.overallSeverity', { v: severityLabel(a.vision.severity, lang) })}
                icon="speedometer-outline"
                color={colors.review}
                bg={colors.reviewSoft}
              />
            )}
          </View>
          {damages.length > 0 && item.photos?.length > 1 && (
            <T size={12} color={colors.muted} style={{ marginTop: 8 }}>
              {t('result.boxesHint')}
            </T>
          )}

          <SectionTitle
            title={t('result.damages')}
            right={<Pill label={String(damages.length)} color="#fff" bg={colors.navy2} />}
          />
          {damages.length === 0 ? (
            <Card style={styles.rowCard}>
              <IconTile icon="eye-off-outline" />
              <T size={14} color={colors.muted} style={{ flex: 1 }}>
                {t('result.noDamage')}
              </T>
            </Card>
          ) : (
            damages.map((dm, i) => (
              <Card key={i} style={[styles.rowCard, { marginBottom: 12 }]}>
                <IconTile icon={TYPE_ICON[dm.damage_type] ?? 'construct-outline'} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.between}>
                    <T w="semibold" size={15} style={{ flex: 1 }}>
                      {partLabel(dm.part, lang)} · {typeLabel(dm.damage_type, lang)}
                    </T>
                    <T w="semibold" size={14} color={colors.blue}>
                      {percent(dm.confidence)}
                    </T>
                  </View>
                  <ProgressBar value={dm.confidence} />
                  {dm.severity && (
                    <Pill label={t('result.severity', { v: severityLabel(dm.severity, lang) })} color={colors.review} bg={colors.reviewSoft} />
                  )}
                </View>
              </Card>
            ))
          )}

          <SectionTitle title={t('result.coverage')} />
          <Card style={{ gap: 12 }}>
            <View style={styles.rowCardInner}>
              <IconTile icon={coverage.icon} color={coverage.color} bg={coverage.soft} />
              <View style={{ flex: 1 }}>
                <T w="semibold" size={15}>
                  {t(coverage.key)}
                </T>
                <T size={13} color={colors.muted}>
                  {policyInfo(item.policyId, lang).formula} · {item.policyId}
                </T>
              </View>
            </View>
            {policyText ? <T size={14}>{policyText}</T> : null}
            {clauses.map((c, i) => (
              <View key={i} style={styles.clause}>
                <T w="semibold" size={13} color={colors.blue}>
                  {c.article ?? c.title ?? c.clause_id ?? t('result.clause', { n: i + 1 })}
                </T>
                {(c.text ?? c.content) && (
                  <T size={13} color={colors.muted} numberOfLines={3}>
                    {c.text ?? c.content}
                  </T>
                )}
              </View>
            ))}
          </Card>

          <SectionTitle title={t('result.why')} />
          <Card style={{ gap: 12 }}>
            {reasons.length === 0 ? (
              <T color={colors.muted}>{t('result.noReason')}</T>
            ) : (
              reasons.map((r, i) => (
                <View key={i} style={styles.reason}>
                  <View style={styles.reasonNum}>
                    <T w="bold" size={12} color={colors.blue} style={{ lineHeight: 16 }}>
                      {i + 1}
                    </T>
                  </View>
                  <T size={14} style={{ flex: 1 }}>
                    {translateReason(r, lang)}
                  </T>
                </View>
              ))
            )}
          </Card>

          <Pressable onPress={() => setShowTech(!showTech)} style={{ marginTop: 24 }}>
            <LinearGradient colors={gradients.tech} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.techHeader}>
              <T w="semibold" size={17} color="#fff">
                {t('result.tech')}
              </T>
              <View style={styles.techChevron}>
                <Ionicons name={showTech ? 'chevron-up' : 'chevron-down'} size={20} color={colors.navy} />
              </View>
            </LinearGradient>
          </Pressable>
          {showTech && (
            <View style={{ marginTop: 12, gap: 12 }}>
              <View style={styles.tiles}>
                <View style={styles.techTile}>
                  <T size={12} color={colors.muted}>
                    {t('result.claimId')}
                  </T>
                  <T w="semibold" size={13} numberOfLines={1}>
                    {item.id}
                  </T>
                </View>
                <View style={styles.techTile}>
                  <T size={12} color={colors.muted}>
                    {t('result.visionModel')}
                  </T>
                  <T w="semibold" size={13} numberOfLines={1}>
                    {(a.vision?.model_version ?? '—').split('@')[0]}
                  </T>
                </View>
              </View>
              <Card style={{ gap: 10 }}>
                {Object.entries(a.agents ?? {}).map(([name, value]) => {
                  const s = agentStatus(value);
                  return (
                    <View key={name} style={styles.between}>
                      <View style={{ flex: 1 }}>
                        <T w="semibold" size={14}>
                          {t('result.agent', { name: t(`agent.${name}`) })}
                        </T>
                        <T size={12} color={colors.muted} numberOfLines={2}>
                          {value}
                        </T>
                      </View>
                      <Pill label={s.key ? t(s.key) : s.label} color={s.color} bg={s.soft} />
                    </View>
                  );
                })}
              </Card>
            </View>
          )}

          {mode === 'review' && !item.review && (
            <Card style={{ marginTop: 24, gap: 12, borderColor: colors.blue }}>
              <T w="bold" size={17}>
                {t('result.yourDecision')}
              </T>
              <T size={13} color={colors.muted}>
                {t('result.reviewHint')}
              </T>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                placeholder={t('result.note')}
                placeholderTextColor={colors.muted}
                style={styles.note}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button variant="danger" iconLeft="close" label={t('result.reject')} onPress={() => onReview('reject', note.trim())} style={{ flex: 1 }} />
                <Button variant="success" iconLeft="checkmark" label={t('result.approve')} onPress={() => onReview('approve', note.trim())} style={{ flex: 1 }} />
              </View>
            </Card>
          )}

          <T size={12} color={colors.muted} style={{ textAlign: 'center', marginTop: 24 }}>
            {t('result.disclaimer')}
          </T>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  photoWrap: { height: PHOTO_HEIGHT, backgroundColor: colors.navy, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  photoShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  photoBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { position: 'absolute', borderWidth: 2, borderColor: colors.accent, borderRadius: 6 },
  boxLabel: {
    position: 'absolute',
    top: -22,
    left: -2,
    backgroundColor: colors.accent,
    borderRadius: 6,
    paddingHorizontal: 6,
    maxWidth: 220,
  },
  back: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: { alignSelf: 'center', width: 52, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1', marginBottom: 18 },
  strip: { gap: 10, paddingBottom: 16 },
  stripPhoto: { width: 64, height: 64, borderRadius: 14, opacity: 0.6 },
  stripOn: { opacity: 1, borderWidth: 3, borderColor: colors.blue },
  decision: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 26, borderWidth: 1, padding: 18 },
  decisionIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  info: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowCardInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clause: { backgroundColor: colors.bg, borderRadius: 14, padding: 12, gap: 2 },
  reason: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  reasonNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  techHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  techChevron: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 12 },
  techTile: { flex: 1, backgroundColor: '#E9F0FB', borderRadius: 18, padding: 14, gap: 2 },
  note: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    textAlignVertical: 'top',
  },
});
