import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { getOptions, uploadClaim } from './src/api';

const LABELS = {
  approve: { text: 'Approuvé', color: '#1e8e3e' },
  reject: { text: 'Rejeté', color: '#d93025' },
  human_review: { text: 'Revue humaine', color: '#e37400' },
};

function Chip({ label, selected, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Button({ label, onPress, disabled, secondary }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, secondary && styles.buttonSecondary, disabled && { opacity: 0.4 }]}
    >
      <Text style={[styles.buttonText, secondary && { color: '#1a4fd6' }]}>{label}</Text>
    </Pressable>
  );
}

function Result({ analysis, onReset }) {
  const [raw, setRaw] = useState(false);
  const d = analysis.decision ?? {};
  const outcome = d.decision ?? d.outcome ?? d.status;
  const label = LABELS[outcome] ?? { text: String(outcome), color: '#555' };
  const reasons = Array.isArray(d.reasons) ? d.reasons : d.explanation ? [d.explanation] : [];
  const damages = analysis.vision?.damages ?? [];

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Résultat</Text>
      <View style={[styles.badge, { backgroundColor: label.color }]}>
        <Text style={styles.badgeText}>{label.text}</Text>
        {typeof d.confidence === 'number' && (
          <Text style={styles.badgeSub}>confiance {Math.round(d.confidence * 100)} %</Text>
        )}
      </View>

      <Text style={styles.section}>Raisons</Text>
      {reasons.length ? reasons.map((r, i) => <Text key={i} style={styles.item}>• {r}</Text>)
        : <Text style={styles.muted}>Aucune raison fournie.</Text>}

      <Text style={styles.section}>Dommages détectés</Text>
      {damages.length ? damages.map((dm, i) => (
        <Text key={i} style={styles.item}>
          • {dm.part} — {dm.damage_type}{dm.severity ? ` (${dm.severity})` : ''}
          {typeof dm.confidence === 'number' ? `  ${Math.round(dm.confidence * 100)} %` : ''}
        </Text>
      )) : <Text style={styles.muted}>Aucun dommage détecté sur les photos.</Text>}

      <Pressable onPress={() => setRaw(!raw)}>
        <Text style={styles.link}>{raw ? 'Masquer' : 'Voir'} la réponse complète</Text>
      </Pressable>
      {raw && <Text style={styles.raw}>{JSON.stringify(analysis, null, 2)}</Text>}

      <Button label="Nouvelle déclaration" onPress={onReset} />
    </ScrollView>
  );
}

export default function App() {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState(null);
  const [policyId, setPolicyId] = useState(null);
  const [language, setLanguage] = useState('fr');
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [sending, setSending] = useState(false);
  const [analysis, setAnalysis] = useState(null);

  useEffect(() => {
    getOptions()
      .then((o) => { setOptions(o); setPolicyId(o.policies?.[0]?.policy_id ?? null); })
      .catch((e) => setError(`API injoignable : ${e.message}`));
  }, []);

  const maxPhotos = options?.max_photos ?? 5;

  async function addFromCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission refusée', 'Autorise la caméra.');
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!res.canceled) setPhotos((p) => [...p, ...res.assets].slice(0, maxPhotos));
  }

  async function addFromGallery() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.7,
      selectionLimit: maxPhotos - photos.length,
    });
    if (!res.canceled) setPhotos((p) => [...p, ...res.assets].slice(0, maxPhotos));
  }

  async function send() {
    setSending(true);
    try {
      setAnalysis(await uploadClaim({ photos, policyId, text, language }));
    } catch (e) {
      Alert.alert('Envoi impossible', e.message);
    } finally {
      setSending(false);
    }
  }

  function reset() { setAnalysis(null); setPhotos([]); setText(''); }

  if (analysis) return <Result analysis={analysis} onReset={reset} />;

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <StatusBar style="dark" />
      <Text style={styles.title}>ClaimsPilot</Text>
      <Text style={styles.muted}>Déclarer un sinistre auto</Text>

      {error && <Text style={styles.error}>{error}</Text>}
      {!options && !error && <ActivityIndicator style={{ marginTop: 24 }} />}

      {options && (
        <>
          <Text style={styles.section}>1. Contrat</Text>
          <View style={styles.row}>
            {options.policies.map((p) => (
              <Chip key={p.policy_id} label={p.name ?? p.label ?? p.policy_id}
                selected={p.policy_id === policyId} onPress={() => setPolicyId(p.policy_id)} />
            ))}
          </View>

          <Text style={styles.section}>2. Que s'est-il passé ?</Text>
          <TextInput style={styles.input} multiline value={text} onChangeText={setText}
            placeholder="Ex. : un véhicule a heurté mon pare-chocs arrière au feu rouge…" />
          <View style={styles.row}>
            {options.languages.map((l) => (
              <Chip key={l} label={l} selected={l === language} onPress={() => setLanguage(l)} />
            ))}
          </View>

          <Text style={styles.section}>3. Photos ({photos.length}/{maxPhotos})</Text>
          <View style={styles.row}>
            {photos.map((p, i) => (
              <Pressable key={i} onLongPress={() => setPhotos(photos.filter((_, j) => j !== i))}>
                <Image source={{ uri: p.uri }} style={styles.thumb} />
              </Pressable>
            ))}
          </View>
          {photos.length > 0 && <Text style={styles.muted}>Appui long sur une photo pour la retirer.</Text>}
          <View style={styles.row}>
            <Button secondary label="📷 Caméra" onPress={addFromCamera} disabled={photos.length >= maxPhotos} />
            <Button secondary label="🖼️ Galerie" onPress={addFromGallery} disabled={photos.length >= maxPhotos} />
          </View>

          {sending ? (
            <View style={{ marginTop: 24, alignItems: 'center' }}>
              <ActivityIndicator size="large" />
              <Text style={styles.muted}>Analyse en cours (vision, texte, contrat)…</Text>
            </View>
          ) : (
            <Button label="Envoyer la déclaration" onPress={send}
              disabled={!policyId || photos.length === 0} />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 56, paddingBottom: 48, backgroundColor: '#fff', flexGrow: 1 },
  title: { fontSize: 28, fontWeight: '700', color: '#111' },
  section: { fontSize: 17, fontWeight: '600', marginTop: 24, marginBottom: 8, color: '#111' },
  muted: { color: '#666', marginTop: 4 },
  error: { color: '#d93025', marginTop: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: '#ccc', borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#1a4fd6', borderColor: '#1a4fd6' },
  chipText: { color: '#333' },
  chipTextOn: { color: '#fff' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10, minHeight: 90, textAlignVertical: 'top' },
  thumb: { width: 90, height: 90, borderRadius: 8 },
  button: { backgroundColor: '#1a4fd6', borderRadius: 8, paddingVertical: 12, paddingHorizontal: 16, marginTop: 16, alignItems: 'center' },
  buttonSecondary: { backgroundColor: '#eef2fd', marginTop: 8 },
  buttonText: { color: '#fff', fontWeight: '600' },
  badge: { borderRadius: 12, padding: 16, marginTop: 16, alignItems: 'center' },
  badgeText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  badgeSub: { color: '#fff', marginTop: 4 },
  item: { marginTop: 4, color: '#222' },
  link: { color: '#1a4fd6', marginTop: 24 },
  raw: { fontFamily: 'monospace', fontSize: 11, marginTop: 8, color: '#333' },
});