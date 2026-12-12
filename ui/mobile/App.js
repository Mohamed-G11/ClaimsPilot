// ClaimsPilot mobile: client space (declare, history) + handler space (human review).
import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fromRecord, getClaim, reviewClaim as sendReview } from './src/api';
import { TabBar } from './src/components/ui';
import { I18nProvider } from './src/i18n';
import { outcomeOf } from './src/labels';
import Agents from './src/screens/Agents';
import Declare from './src/screens/Declare';
import History from './src/screens/History';
import Home from './src/screens/Home';
import Result from './src/screens/Result';
import Review from './src/screens/Review';
import Welcome from './src/screens/Welcome';
import { loadHistory, saveHistory } from './src/storage';
import { colors } from './src/theme';

export default function App() {
  const [fontsLoaded] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });
  const [history, setHistory] = useState([]);
  const [stack, setStack] = useState([{ name: 'welcome' }]);
  const [tab, setTab] = useState('home');
  const [remote, setRemote] = useState({}); // claims loaded from the API (handler space)

  useEffect(() => {
    loadHistory().then(setHistory);
  }, []);

  const route = stack[stack.length - 1];
  const push = useCallback((r) => setStack((s) => [...s, r]), []);
  const pop = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  // Android back button: close the current screen, then go back to the home tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        pop();
        return true;
      }
      if (route.name === 'tabs' && tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack, route, tab, pop]);

  function updateHistory(change) {
    setHistory((h) => {
      const next = change(h);
      saveHistory(next);
      return next;
    });
  }

  function addClaim(item) {
    updateHistory((h) => [item, ...h.filter((i) => i.id !== item.id)]);
    setStack([{ name: 'tabs' }, { name: 'result', id: item.id, mode: 'client' }]);
  }

  function setLocalReview(id, review) {
    updateHistory((h) => h.map((i) => (i.id === id ? { ...i, review } : i)));
  }

  // Server claim -> POST /claims/{id}/review; local claim -> stored on the phone.
  async function reviewClaim(id, decision, note) {
    if (remote[id]) {
      try {
        const item = fromRecord(await sendReview(id, decision, note));
        setRemote((r) => ({ ...r, [id]: item }));
        setLocalReview(id, item.review);
      } catch (e) {
        Alert.alert('ClaimsPilot', e.message);
      }
      return;
    }
    setLocalReview(id, { decision, note, date: new Date().toISOString() });
  }

  function openRemote(item) {
    setRemote((r) => ({ ...r, [item.id]: item }));
    push({ name: 'result', id: item.id, mode: 'review', remote: true });
  }

  // Client side: pick up the handler's decision when the API has it.
  function syncReview(id) {
    getClaim(id)
      .then((record) => {
        const review = fromRecord(record).review;
        if (review) updateHistory((h) => h.map((i) => (i.id === id && !i.review ? { ...i, review } : i)));
      })
      .catch(() => {});
  }

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.blue} />
      </View>
    );
  }

  const openClaim = (mode) => (id) => {
    if (mode === 'client') syncReview(id);
    push({ name: 'result', id, mode });
  };
  const pending = history.filter((i) => outcomeOf(i.analysis) === 'human_review' && !i.review).length;

  let screen;
  if (route.name === 'welcome') {
    screen = <Welcome onStart={() => setStack([{ name: 'tabs' }])} />;
  } else if (route.name === 'declare') {
    screen = <Declare onCancel={pop} onDone={addClaim} />;
  } else if (route.name === 'result') {
    const item = route.remote ? remote[route.id] : history.find((i) => i.id === route.id);
    screen = item ? (
      <Result item={item} mode={route.mode} onBack={pop} onReview={(d, note) => reviewClaim(item.id, d, note)} />
    ) : null;
  } else {
    screen = (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {tab === 'home' && (
          <Home
            history={history}
            onDeclare={() => push({ name: 'declare' })}
            onOpen={openClaim('client')}
            onSeeAll={() => setTab('history')}
          />
        )}
        {tab === 'history' && (
          <History history={history} onOpen={openClaim('client')} onClear={() => updateHistory(() => [])} />
        )}
        {tab === 'review' && <Review history={history} onOpen={openClaim('review')} onOpenRemote={openRemote} />}
        {tab === 'agents' && <Agents onIntro={() => setStack([{ name: 'welcome' }])} />}
        <TabBar tab={tab} onTab={setTab} onScan={() => push({ name: 'declare' })} badge={pending} />
      </View>
    );
  }

  const lightStatus = route.name === 'tabs' || route.name === 'result';
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <StatusBar style={lightStatus ? 'light' : 'dark'} />
        {screen}
      </I18nProvider>
    </SafeAreaProvider>
  );
}
