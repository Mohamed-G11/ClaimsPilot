// Claim declaration: 3-step wizard (photos -> description -> contract) + animated analysis.
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getOptions, uploadClaim } from '../api';
import { Button, Card, IconTile, T } from '../components/ui';
import { useI18n } from '../i18n';
import { LANGUAGE_NAME, policyInfo } from '../labels';
import { colors, fonts, shadow } from '../theme';

const TIPS = [
  { icon: 'resize-outline', key: 'declare.tip1' },
  { icon: 'sunny-outline', key: 'declare.tip2' },
  { icon: 'albums-outline', key: 'declare.tip3' },
];

const SUGGESTION_KEYS = ['declare.sugg1', 'declare.sugg2', 'declare.sugg3', 'declare.sugg4'];
const ANALYSIS_KEYS = ['analysis.s1', 'analysis.s2', 'analysis.s3', 'analysis.s4'];

const FRAME = 230;

function AnalysisOverlay({ photoUri }) {
  const { t } = useI18n();
  const line = useRef(new Animated.Value(0)).current;
  const [step, setStep] = useState(0);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(line, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(line, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, ANALYSIS_KEYS.length - 1)), 2600);
    return () => {
      loop.stop();
      clearInterval(timer);
    };
  }, [line]);

  const translateY = line.interpolate({ inputRange: [0, 1], outputRange: [0, FRAME - 6] });

  return (
    <View style={styles.overlay}>
      {photoUri && <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} blurRadius={20} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,12,28,0.82)' }]} />

      <View style={styles.frame}>
        {photoUri && <Image source={{ uri: photoUri }} style={[StyleSheet.absoluteFill, { opacity: 0.85 }]} />}
        <Animated.View style={[styles.scanLine, { transform: [{ translateY }] }]} />
      </View>

      <T w="semibold" size={20} color="#fff" style={{ marginTop: 28 }}>
        {t('analysis.title')}
      </T>
      <View style={{ marginTop: 18, gap: 10 }}>
        {ANALYSIS_KEYS.map((key, i) => (
          <View key={key} style={styles.analysisRow}>
            {i < step ? (
              <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
            ) : i === step ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="ellipse-outline" size={20} color="rgba(255,255,255,0.35)" />
            )}
            <T size={14} color={i <= step ? '#fff' : 'rgba(255,255,255,0.45)'}>
              {t(key)}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function Declare({ onCancel, onDone }) {
  const insets = useSafeAreaInsets();
  const { lang, t } = useI18n();
  const [options, setOptions] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [step, setStep] = useState(0);
  const [photos, setPhotos] = useState([]);
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('fr');
  const [policyId, setPolicyId] = useState(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    getOptions()
      .then((o) => {
        setOptions(o);
        setPolicyId((p) => p ?? o.policies?.[0]?.policy_id ?? null);
      })
      .catch((e) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const maxPhotos = options?.max_photos ?? 5;
  const full = photos.length >= maxPhotos;

  async function addFromCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('declare.cameraDenied'), t('declare.cameraDeniedText'));
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!res.canceled) setPhotos((p) => [...p, ...res.assets].slice(0, maxPhotos));
  }

  async function addFromGallery() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: maxPhotos - photos.length,
      quality: 0.7,
    });
    if (!res.canceled) setPhotos((p) => [...p, ...res.assets].slice(0, maxPhotos));
  }

  function addSuggestion(s) {
    setText((t) => (t.trim() ? `${t.trim()} ${s}` : s));
  }

  async function send() {
    setSending(true);
    try {
      const analysis = await uploadClaim({ photos, policyId, text: text.trim(), language });
      onDone({
        id: analysis?.decision?.claim_id ?? `LOCAL-${Date.now()}`,
        date: new Date().toISOString(),
        policyId,
        text: text.trim(),
        language,
        photos: photos.map((p) => p.uri),
        photoSizes: photos.map((p) => ({ w: p.width, h: p.height })),
        analysis,
        review: null,
      });
    } catch (e) {
      setSending(false);
      Alert.alert(t('declare.sendError'), e.message);
    }
  }

  const canNext = [photos.length > 0, true, Boolean(policyId)][step];

  function next() {
    if (step < 2) setStep(step + 1);
    else send();
  }

  function back() {
    if (step === 0) onCancel();
    else setStep(step - 1);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <View style={styles.topRow}>
          <Pressable onPress={back} style={styles.round} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <T size={12} w="medium" color={colors.muted} style={{ letterSpacing: 1.2 }}>
              {t('declare.eyebrow', { n: step + 1 })}
            </T>
            <T w="bold" size={20}>
              {t(`declare.step${step}`)}
            </T>
          </View>
        </View>
        <View style={styles.progress}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.segment, i <= step && { backgroundColor: colors.blue }]} />
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <>
            <View style={styles.drop}>
              <IconTile icon="images-outline" size={64} />
              <T w="semibold" size={17} style={{ marginTop: 12 }}>
                {t('declare.addPhotos')}
              </T>
              <T size={13} color={colors.muted}>
                {t('declare.photoLimit', { n: maxPhotos })}
              </T>
              <View style={styles.dropButtons}>
                <Button compact iconLeft="camera" label={t('declare.camera')} onPress={addFromCamera} disabled={full} style={{ flex: 1 }} />
                <Button compact variant="outline" iconLeft="image-outline" label={t('declare.gallery')} onPress={addFromGallery} disabled={full} style={{ flex: 1 }} />
              </View>
            </View>

            {photos.length > 0 && (
              <View style={styles.grid}>
                {photos.map((p, i) => (
                  <View key={`${p.uri}-${i}`}>
                    <Image source={{ uri: p.uri }} style={styles.photo} />
                    <Pressable
                      onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                      style={styles.remove}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={16} color="#fff" />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            <Card style={{ marginTop: 18, gap: 12 }}>
              <T w="semibold" size={15}>
                {t('declare.tipsTitle')}
              </T>
              {TIPS.map((tip) => (
                <View key={tip.key} style={styles.tip}>
                  <Ionicons name={tip.icon} size={20} color={colors.blue} />
                  <T size={14} color={colors.muted} style={{ flex: 1 }}>
                    {t(tip.key)}
                  </T>
                </View>
              ))}
            </Card>
          </>
        )}

        {step === 1 && (
          <>
            <Card style={{ padding: 6 }}>
              <TextInput
                multiline
                value={text}
                onChangeText={setText}
                placeholder={t('declare.placeholder')}
                placeholderTextColor={colors.muted}
                style={styles.textarea}
              />
            </Card>
            <T w="semibold" size={14} style={styles.label}>
              {t('declare.suggestions')}
            </T>
            <View style={styles.wrap}>
              {SUGGESTION_KEYS.map((k) => (
                <Pressable key={k} onPress={() => addSuggestion(t(k))} style={styles.suggestion}>
                  <Ionicons name="add" size={16} color={colors.blue} />
                  <T size={13} color={colors.blue} style={{ flexShrink: 1 }}>
                    {t(k)}
                  </T>
                </Pressable>
              ))}
            </View>
            <T w="semibold" size={14} style={styles.label}>
              {t('declare.language')}
            </T>
            <View style={styles.wrap}>
              {(options?.languages ?? ['fr', 'en', 'ar']).map((l) => (
                <Pressable key={l} onPress={() => setLanguage(l)} style={[styles.chip, l === language && styles.chipOn]}>
                  <T w="semibold" size={14} color={l === language ? '#fff' : colors.text}>
                    {LANGUAGE_NAME[l] ?? l}
                  </T>
                </Pressable>
              ))}
            </View>
            <T size={12} color={colors.muted} style={{ marginTop: 12 }}>
              {t('declare.textHint')}
            </T>
          </>
        )}

        {step === 2 && (
          <>
            <T w="semibold" size={14} style={[styles.label, { marginTop: 0 }]}>
              {t('declare.policy')}
            </T>
            {loadError && (
              <Card style={{ gap: 10 }}>
                <T color={colors.reject}>{t('declare.apiError', { msg: loadError })}</T>
                <Button compact variant="outline" label={t('common.retry')} iconLeft="refresh" onPress={load} />
              </Card>
            )}
            {!options && !loadError && <ActivityIndicator style={{ marginVertical: 20 }} color={colors.blue} />}
            {options?.policies?.map((p) => {
              const info = policyInfo(p.policy_id, lang);
              const on = p.policy_id === policyId;
              return (
                <Pressable key={p.policy_id} onPress={() => setPolicyId(p.policy_id)} style={[styles.policy, on && styles.policyOn]}>
                  <IconTile icon="shield-half-outline" size={46} bg={on ? colors.blue : colors.blueSoft} color={on ? '#fff' : colors.blue} />
                  <View style={{ flex: 1 }}>
                    <T w="semibold" size={15}>
                      {p.name ?? p.label ?? info.insurer}
                    </T>
                    <T size={13} color={colors.muted}>
                      {info.formula} · {p.policy_id}
                    </T>
                  </View>
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.blue : colors.muted} />
                </Pressable>
              );
            })}

            <T w="semibold" size={14} style={styles.label}>
              {t('declare.recap')}
            </T>
            <Card style={{ gap: 12 }}>
              <View style={styles.recapRow}>
                <Ionicons name="images-outline" size={20} color={colors.blue} />
                <T size={14} style={{ flex: 1 }}>
                  {t('declare.photos', { n: photos.length })}
                </T>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {photos.slice(0, 4).map((p, i) => (
                    <Image key={`${p.uri}-${i}`} source={{ uri: p.uri }} style={styles.mini} />
                  ))}
                </View>
              </View>
              <View style={styles.recapRow}>
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.blue} />
                <T size={14} style={{ flex: 1 }} numberOfLines={2} color={text.trim() ? colors.text : colors.muted}>
                  {text.trim() || t('declare.noText')}
                </T>
              </View>
              <View style={styles.recapRow}>
                <Ionicons name="language-outline" size={20} color={colors.blue} />
                <T size={14}>{LANGUAGE_NAME[language] ?? language}</T>
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
        <Button variant="outline" label={t(step === 0 ? 'common.cancel' : 'common.back')} onPress={back} style={{ flex: 1 }} />
        <Button
          label={t(step < 2 ? 'common.next' : 'declare.submit')}
          icon={step < 2 ? 'arrow-forward' : 'sparkles'}
          onPress={next}
          disabled={!canNext}
          style={{ flex: 1.6 }}
        />
      </View>

      {sending && <AnalysisOverlay photoUri={photos[0]?.uri} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: '#fff', paddingHorizontal: 20, paddingBottom: 16, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, ...shadow },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', gap: 8, marginTop: 16 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E5EAF3' },
  body: { padding: 20, paddingBottom: 40 },
  drop: {
    alignItems: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#C9D6F2',
    borderRadius: 26,
    backgroundColor: '#fff',
    padding: 22,
  },
  dropButtons: { flexDirection: 'row', gap: 10, marginTop: 18, alignSelf: 'stretch' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18 },
  photo: { width: 100, height: 100, borderRadius: 18 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(15,23,42,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textarea: {
    minHeight: 150,
    padding: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  label: { marginTop: 22, marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.blueSoft,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  chipOn: { backgroundColor: colors.navy2, borderColor: colors.navy2 },
  policy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#fff',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 12,
  },
  policyOn: { borderColor: colors.blue, backgroundColor: '#F7FAFF' },
  recapRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mini: { width: 34, height: 34, borderRadius: 8 },
  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    ...shadow,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050C1C' },
  frame: {
    width: FRAME,
    height: FRAME,
    borderRadius: 34,
    borderWidth: 3,
    borderColor: colors.accent,
    overflow: 'hidden',
  },
  scanLine: {
    height: 4,
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },
  analysisRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
