import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, AppState, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Picker from 'expo-image-picker';
import { Activity, ArrowRight, CalendarDays, ChevronRight, Droplet, House, Moon, Plus, Sparkles } from 'lucide-react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { storePhoto } from './localStorage';
import { day, empty, forecast, readRecords, sleepDuration, sleepSummary, validDay, writeRecords } from './model';
import { photoLink, readAccountRecords, supabase, uploadResultPhoto, writeAccountRecords } from './supabaseClient';

const tabs = [['홈', House], ['검사', Activity], ['물 섭취', Droplet], ['수면', Moon], ['월경 주기', CalendarDays]];
const fields = [['weight', '체중', 'kg'], ['muscle', '골격근량', 'kg'], ['fat', '체지방률', '%']];
const sleepRatings = ['매우 나쁨', '나쁨', '보통', '좋음', '매우 좋음'];
const formatDate = (value, options) => new Intl.DateTimeFormat('ko-KR', options).format(new Date(value + 'T12:00:00'));
const formatDuration = minutes => [Math.floor(minutes / 60) && Math.floor(minutes / 60) + '시간', minutes % 60 && minutes % 60 + '분'].filter(Boolean).join(' ') || '0분';
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const positiveInt = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
const number = value => Number(value.replace(',', '.'));

function Button({ title, onPress, primary, selected, disabled, icon: Icon }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, primary && styles.primary, (pressed || disabled) && styles.pressed]}>
    {Icon && <Icon size={16} color={primary ? '#FFFFFF' : color.accent} />}
    <Text style={[styles.buttonText, primary && styles.primaryText]}>{title}</Text>
  </Pressable>;
}
function Card({ title, children }) {
  return <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>{title}</Text>{children}</View>;
}
function OverviewLink({ icon: Icon, title, detail, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.overview, pressed && styles.pressed]}>
    <View style={styles.iconTile}><Icon size={19} color={color.accent} /></View>
    <View style={styles.grow}><Text style={styles.overviewTitle}>{title}</Text>
      <Text style={styles.body}>{detail}</Text></View>
    <ChevronRight size={18} color={color.secondary} />
  </Pressable>;
}
function Field({ label, value, onChangeText, numeric, ...inputProps }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
      keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize="none" style={styles.input} {...inputProps} />
  </View>;
}
function Metrics({ record }) {
  return <View style={styles.row}>{fields.filter(([key]) => record[key] != null).map(([key, label, unit]) =>
    <View key={key} style={styles.metric}><Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{record[key]} {unit}</Text></View>)}</View>;
}

function ResultPhoto({ record }) {
  const [signed, setSigned] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!record.photoPath) return;
    let active = true;
    photoLink(record.photoPath).then(
      uri => { if (active) setSigned(uri); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [record.photoPath]);
  if (!record.photo && !record.photoPath) return null;
  const uri = record.photo ?? signed;
  return uri ? <Image accessibilityLabel="저장한 인바디 결과표" source={{ uri }} style={styles.photo} />
    : <Text style={styles.body}>{failed ? '결과표 사진을 열지 못했어요.' : '결과표 사진을 불러오는 중…'}</Text>;
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit() {
    const address = email.trim();
    if (!address.includes('@') || !password || (register && password.length < 8)) {
      setMessage(register ? '이메일과 8자 이상의 비밀번호를 입력해 주세요.' : '이메일과 비밀번호를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const credentials = { email: address, password };
      const { data, error } = register ? await supabase.auth.signUp({
        ...credentials,
        ...(Platform.OS === 'web' ? { options: { emailRedirectTo: window.location.origin + '/' } } : {}),
      }) : await supabase.auth.signInWithPassword(credentials);
      if (error) {
        const description = {
          invalid_credentials: '이메일이나 비밀번호를 확인해 주세요.',
          email_not_confirmed: '받은 이메일에서 주소를 인증한 뒤 로그인해 주세요.',
          weak_password: '다른 비밀번호를 선택해 주세요.',
          over_email_send_rate_limit: '이메일 발송이 잠시 제한됐어요. 잠시 후 다시 시도해 주세요.',
        }[error.code];
        setMessage(description ?? '요청을 완료하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      } else if (register && !data.session) {
        setRegister(false);
        setPassword('');
        setMessage('가입 확인 이메일을 보냈어요. 이메일 주소를 인증한 뒤 로그인해 주세요.');
      }
    } catch {
      setMessage('연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.accountHeader}>
        <View style={styles.iconTile}><Sparkles size={20} color={color.accent} /></View>
        <Text accessibilityRole="header" style={styles.title}>오늘의 웰니스</Text>
        <Text style={styles.body}>로그인하면 다른 기기에서도 내 건강 기록을 이어볼 수 있어요.</Text>
      </View>
      <Card title={register ? '이메일로 가입' : '이메일로 로그인'}>
        <Field label="이메일" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
        <Field label="비밀번호" value={password} onChangeText={setPassword} secureTextEntry autoComplete={register ? 'new-password' : 'current-password'} />
        {!!message && <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text>}
        <Button title={busy ? '처리 중…' : register ? '가입하기' : '로그인'} disabled={busy} primary onPress={submit} />
        <Button title={register ? '로그인으로 돌아가기' : '이메일로 가입하기'} disabled={busy}
          onPress={() => { setRegister(!register); setMessage(''); }} />
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function AccountApp() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    const activity = Platform.OS === 'web' ? null : AppState.addEventListener('change', state => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => { subscription.unsubscribe(); activity?.remove(); };
  }, []);
  if (session === undefined) return <View style={styles.content}><Text style={styles.body}>로그인 상태를 확인하고 있어요…</Text></View>;
  return session ? <Wellness key={session.user.id} user={session.user} /> : <SignIn />;
}

function Trend({ records, metric }) {
  const points = records.filter(item => item[metric] != null).slice(0, 8).reverse();
  const unit = fields.find(([key]) => key === metric)[2];
  if (!points.length) return <Text style={styles.body}>이 지표의 기록이 없어요.</Text>;
  const values = points.map(item => item[metric]);
  const low = Math.min(...values);
  const spread = Math.max(...values) - low;
  const times = points.map(item => Date.parse(item.date + 'T00:00:00Z'));
  const span = times.at(-1) - times[0];
  const coords = values.map((value, index) => [
    span ? 13 + 294 * (times[index] - times[0]) / span : 160,
    spread ? 96 - 72 * (value - low) / spread : 60,
  ]);
  const path = coords.map(([x, y], index) => (index ? 'L' : 'M') + x + ' ' + y).join(' ');
  return <>
    {points.length > 1 && <View style={styles.chart}>
      <Svg width="100%" height={116} viewBox="0 0 320 116" accessible={false}>
        {[24, 60, 96].map(y => <Line key={y} x1={0} x2={320} y1={y} y2={y} stroke={color.border} strokeDasharray="4 5" />)}
        <Path d={path} fill="none" stroke={color.accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        {coords.map(([x, y], index) => <Circle key={points[index].id} cx={x} cy={y} r={4} fill={color.surface} stroke={color.accent} strokeWidth={2} />)}
      </Svg>
    </View>}
    {points.map(item => <View key={item.id} style={[styles.record, styles.waterSummary]}>
      <Text style={styles.label}>{item.date}</Text><Text style={styles.value}>{item[metric]} {unit}</Text>
    </View>)}
  </>;
}

function Sleep({ records, today, save, notify, showForm }) {
  const [entry, setEntry] = useState({ date: today, bed: '', wake: '', quality: null });
  const { week, averageMinutes, averageQuality } = sleepSummary(records, today);
  const recent = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const latest = recent[0];
  const longest = Math.max(1, ...week.map(record => record.minutes));
  const duration = sleepDuration(entry.bed, entry.wake);
  const previous = recent.find(record => record.date === entry.date);

  function saveEntry() {
    if (!validDay(entry.date) || entry.date > today) return notify('기상일을 YYYY-MM-DD 형식으로 입력해 주세요.');
    if (!duration) return notify('잠든 시각과 일어난 시각을 24시간제 HH:MM 형식으로 다르게 입력해 주세요.');
    if (!entry.quality) return notify('아침에 느낀 수면의 질을 선택해 주세요.');
    save({ ...entry, minutes: duration });
  }

  return <>
    {latest && <View style={styles.sleepHero}>
      <View style={styles.dateRow}><Moon size={16} color={color.accent} /><Text style={styles.waterTitle}>최근 수면</Text></View>
      <Text style={styles.cycleDate}>{formatDuration(latest.minutes)}</Text>
      <Text style={styles.body}>{formatDate(latest.date, { month: 'long', day: 'numeric' })} 기상 · 수면의 질 {sleepRatings[latest.quality - 1]} ({latest.quality}/5)</Text>
    </View>}
    <Card title="수면 기록">
      <Field label="기상일 (YYYY-MM-DD)" value={entry.date} onChangeText={date => setEntry({ ...entry, date })} />
      <View style={styles.sleepTimes}>
        <View style={styles.grow}><Field label="잠든 시각 (HH:MM)" value={entry.bed} onChangeText={bed => setEntry({ ...entry, bed })} /></View>
        <View style={styles.grow}><Field label="일어난 시각 (HH:MM)" value={entry.wake} onChangeText={wake => setEntry({ ...entry, wake })} /></View>
      </View>
      {duration ? <Text style={styles.body}>계산된 수면 시간 · {formatDuration(duration)}{entry.bed > entry.wake ? ' · 전날 잠듦' : ''}</Text> :
        <Text style={styles.body}>예를 들어 23:30에 잠들고 07:00에 일어나면 7시간 30분으로 계산해요.</Text>}
      <Text style={styles.label}>아침에 느낀 수면의 질</Text>
      <View style={styles.row}>{sleepRatings.map((label, index) => <Button key={label}
        title={label} selected={entry.quality === index + 1} primary={entry.quality === index + 1}
        onPress={() => setEntry({ ...entry, quality: index + 1 })} />)}</View>
      <Button title={previous ? '이 날짜의 기록 업데이트' : '수면 기록 저장'} primary onPress={saveEntry} />
    </Card>
    <Card title="최근 7일 분석">
      <Text style={styles.body}>기상일 기준 · 기록 {week.length}/7일</Text>
      {week.length ? <>
        <View style={styles.row}>
          <View style={styles.metric}><Text style={styles.label}>평균 수면 시간</Text><Text style={styles.value}>{formatDuration(averageMinutes)}</Text></View>
          <View style={styles.metric}><Text style={styles.label}>평균 수면의 질</Text><Text style={styles.value}>{averageQuality.toFixed(1)} / 5</Text></View>
        </View>
        {recent.filter(record => week.includes(record)).reverse().map(record => <View key={record.date} style={styles.record}>
          <View style={styles.waterSummary}><Text style={styles.label}>{formatDate(record.date, { month: 'numeric', day: 'numeric' })}</Text>
            <Text style={styles.label}>{formatDuration(record.minutes)} · {sleepRatings[record.quality - 1]} ({record.quality}/5)</Text></View>
          <View style={styles.track}><View style={[styles.fill, { width: record.minutes / longest * 100 + '%' }]} /></View>
        </View>)}
        <Text style={styles.body}>평균은 기록한 날만 반영해요. 수면의 질은 직접 남긴 평가를 기준으로 보여줘요.</Text>
      </> : <Text style={styles.body}>수면을 기록하면 평균 시간과 수면의 질을 확인할 수 있어요.</Text>}
    </Card>
    {!!recent.length && <Card title="수면 이력">
      {recent.map(record => <View key={record.date} style={[styles.record, styles.waterSummary]}>
        <View style={styles.grow}><Text style={styles.label}>{record.date}</Text>
          <Text style={styles.body}>{formatDuration(record.minutes)} · {sleepRatings[record.quality - 1]}</Text></View>
        <Button title="수정" onPress={() => { setEntry(record); showForm(); notify(record.date + ' 기록을 불러왔어요.'); }} />
      </View>)}
    </Card>}
  </>;
}
function Wellness({ user }) {
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('홈');
  const [today, setToday] = useState(day);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [selected, setSelected] = useState(null);
  const [compare, setCompare] = useState(null);
  const [trend, setTrend] = useState('weight');
  const [waterGoal, setWaterGoal] = useState('');
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState(null);
  const [cycleStart, setCycleStart] = useState('');
  const [cycleDays, setCycleDays] = useState('');
  const [symptom, setSymptom] = useState('');
  const savedState = useRef(empty);
  const confirmedState = useRef(empty);
  const writes = useRef(Promise.resolve());
  const photoSaving = useRef(false);
  const jump = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const scroll = useRef(null);

  async function initialize() {
    setLoadError(false);
    try {
      const records = user ? await readAccountRecords(user.id) : await readRecords();
      savedState.current = records;
      confirmedState.current = records;
      setState(records);
      setWaterGoal(String(Object.entries(records.goals).filter(([date]) => date <= day()).sort().at(-1)?.[1] ?? ''));
      setCycleStart(records.cycle?.start ?? '');
      setCycleDays(records.cycle ? String(records.cycle.days) : '');
      setSymptom(records.cycle?.symptom ?? '');
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    initialize();
    const subscription = AppState.addEventListener('change', activity => { if (activity === 'active') setToday(day()); });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { reduceMotion.current = value; });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduceMotion.current = value; });
    return () => { subscription.remove(); motion.remove(); };
  }, []);

  function queueSave(next, success) {
    setSaveFailed(false);
    if (user) setMessage('기록을 저장하는 중…');
    writes.current = writes.current.catch(() => {}).then(async () => {
      if (user) await writeAccountRecords(user.id, confirmedState.current, next);
      else await writeRecords(next);
      confirmedState.current = next;
      if (user && savedState.current === next) setMessage(previous => previous === '기록을 저장하는 중…' ? success : previous);
    });
    writes.current.catch(() => {
      if (savedState.current !== next) return;
      setSaveFailed(true);
      setMessage(user ? '계정에 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.' : '기기에 저장하지 못했어요. 다시 시도해 주세요.');
    });
  }

  function update(change, success) {
    const next = change(savedState.current);
    savedState.current = next;
    setState(next);
    if (!user) setMessage(success);
    queueSave(next, success);
  }

  async function logout() {
    if (photoSaving.current || signingOut) return;
    setSigningOut(true);
    try {
      await writes.current;
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setMessage('로그아웃하지 못했어요. 저장 상태를 확인하고 다시 시도해 주세요.');
    } finally {
      setSigningOut(false);
    }
  }

  function navigate(next) {
    setTab(next);
    setMessage('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  async function pickPhoto(camera) {
    try {
      if (camera && Platform.OS !== 'web' && !(await Picker.requestCameraPermissionsAsync()).granted) {
        setMessage('카메라 권한이 필요해요. 앨범 선택이나 직접 입력도 가능해요.');
        return;
      }
      const result = await (camera ? Picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.75 }) :
        Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 }));
      if (!result.canceled) {
        const { uri, mimeType } = result.assets[0];
        setForm(current => current && ({ ...current, photo: { uri, type: mimeType } }));
      }
    } catch {
      setMessage('사진을 열 수 없어요. 다시 선택하거나 직접 입력해 주세요.');
    }
  }

  function openResult() {
    navigate('검사');
    setForm({ date: day(), weight: '', muscle: '', fat: '' });
  }

  async function saveResult() {
    if (photoSaving.current) return;
    if (!validDay(form.date) || form.date > day()) return setMessage('측정일을 YYYY-MM-DD 형식으로 입력해 주세요.');
    const values = Object.fromEntries(fields.filter(([key]) => form[key].trim()).map(([key]) => [key, number(form[key])]));
    if (!Object.keys(values).length || Object.values(values).some(value => !Number.isFinite(value) || value < 0) || values.fat > 100) {
      return setMessage('유효한 수치를 하나 이상 입력해 주세요. 체지방률은 0–100%예요.');
    }
    if (savedState.current.tests.some(record => record.date === form.date && fields.every(([key]) => record[key] === values[key]))) {
      return setMessage('같은 날짜와 수치의 기록이 이미 있어요.');
    }
    const record = { id: id(), date: form.date, ...values };
    if (form.photo) {
      photoSaving.current = true;
      setPhotoBusy(true);
      try {
        if (user) record.photoPath = await uploadResultPhoto(user.id, record.id, form.photo);
        else record.photo = await storePhoto(form.photo.uri, record.id);
      } catch {
        return setMessage('사진을 저장하지 못했어요. 8MB 이하의 사진으로 다시 시도해 주세요.');
      } finally {
        photoSaving.current = false;
        setPhotoBusy(false);
      }
    }
    update(current => ({ ...current, tests: [record, ...current.tests] }), '검사 결과를 저장했어요.');
    setSelected(record.id);
    setCompare(null);
    setForm(null);
  }

  function addWater(raw) {
    if (!positiveInt(raw)) return setMessage('마신 양을 양의 정수 mL로 입력해 주세요.');
    const date = day();
    setToday(date);
    const current = savedState.current;
    const target = Object.entries(current.goals).filter(([d]) => d <= date).sort().at(-1)?.[1];
    const before = current.water.filter(item => item.date === date).reduce((sum, item) => sum + item.amount, 0);
    const value = Number(raw);
    const reached = target && before < target && before + value >= target && !current.celebrated[date];
    update(records => ({
      ...records, water: [{ id: id(), date, amount: value }, ...records.water],
      celebrated: reached ? { ...records.celebrated, [date]: true } : records.celebrated,
    }), value + ' mL 기록했어요.' + (reached ? ' 오늘 목표에 도달했어요!' : ''));
    setAmount('');
    if (!reduceMotion.current) {
      jump.stopAnimation();
      jump.setValue(0);
      Animated.sequence([
        Animated.timing(jump, { toValue: -11, duration: 160, useNativeDriver: Platform.OS !== 'web' }),
        Animated.spring(jump, { toValue: 0, speed: 19, bounciness: 9, useNativeDriver: Platform.OS !== 'web' }),
      ]).start();
    }
  }

  if (!state) return <View style={styles.content}>
    <Text style={styles.body}>{loadError ? '저장된 기록을 열 수 없어요.' : '기록을 불러오는 중…'}</Text>
    {loadError && <Button title="다시 시도" onPress={initialize} />}
    {loadError && user && <Button title="로그아웃" disabled={signingOut} onPress={logout} />}
  </View>;

  const latest = [...state.tests].sort((a, b) => b.date.localeCompare(a.date));
  const current = latest.find(item => item.id === selected) ?? latest[0];
  const other = latest.find(item => item.id === compare);
  const goal = Object.entries(state.goals).filter(([date]) => date <= today).sort().at(-1)?.[1];
  const total = state.water.filter(item => item.date === today).reduce((sum, item) => sum + item.amount, 0);
  const progress = goal ? Math.min(100, Math.round(total / goal * 100)) : 0;
  const expected = forecast(state.cycle, today);
  const latestSleep = state.sleep.reduce((latest, record) => !latest || record.date > latest.date ? record : latest, null);
  const timeline = [
    ...latest.map(item => ({ key: item.id, date: item.date, kind: 'test', label: fields.filter(([key]) => item[key] != null).map(([key, label, unit]) => label + ' ' + item[key] + ' ' + unit).join(' · ') })),
    ...(state.cycle ? [{ key: 'actual', date: state.cycle.start, kind: 'actual', label: '실제 월경 시작' },
      ...expected.map(date => ({ key: date, date, kind: 'expected', label: '예상 월경 시작' }))] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const waterCard = <View style={styles.waterCard}>
    <View style={styles.waterSummary}>
      <View style={styles.grow}>
        <View style={styles.waterLabel}><Droplet size={16} color={color.accent} /><Text accessibilityRole="header" style={styles.waterTitle}>오늘의 물 섭취</Text></View>
        <Text style={styles.heroNumber}>{total.toLocaleString()} <Text style={styles.heroUnit}>mL</Text></Text>
        <Text style={styles.body}>{goal ? '목표 ' + goal.toLocaleString() + ' mL' : '하루 목표를 설정해 보세요.'}</Text>
      </View>
      {state.mascot && <View style={styles.puppyStage} pointerEvents="none">
        <View style={styles.puppyHalo} /><Sparkles style={styles.sparkle} size={21} color={color.accent} />
        <Animated.Image source={require('./assets/puppy.png')} style={[styles.puppy, { transform: [{ translateY: jump }] }]} />
      </View>}
    </View>
    {!!goal && <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={styles.track}><View style={[styles.fill, { width: progress + '%' }]} /></View>}
    {!!goal && <View style={styles.waterSummary}>
      <Text style={styles.label}>남은 양 {Math.max(0, goal - total).toLocaleString()} mL</Text>
      <Text style={styles.progressLabel}>{total >= goal ? '목표 달성' : progress + '%'}</Text>
    </View>}
    <View style={styles.quickRow}>{[150, 250, 500].map(value => <Pressable key={value} accessibilityRole="button"
      onPress={() => addWater(value)} style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}>
      <Text style={styles.buttonText}>+{value} mL</Text>
    </Pressable>)}</View>
  </View>;

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.pageHeader}>
        <View style={styles.dateRow}><CalendarDays size={15} color={color.secondary} />
          <Text style={styles.label}>{formatDate(today, { month: 'long', day: 'numeric', weekday: 'long' })}</Text></View>
        <Text accessibilityRole="header" style={styles.title}>{tab === '홈' ? '오늘의 웰니스' : tab === '검사' ? '체성분 기록' : tab}</Text>
      </View>
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.notice}>{message}</Text>}
      {saveFailed && <Button title="기록 저장 다시 시도" onPress={() => queueSave(savedState.current, '기록을 저장했어요.')} />}
      {tab === '홈' && <>
        {waterCard}
        <OverviewLink icon={Droplet} title={goal ? '물 섭취 기록' : '물 목표 설정'} detail={goal ? '오늘의 기록 및 지난 이력' : '하루에 마실 양을 정해 보세요.'} onPress={() => navigate('물 섭취')} />
        <View style={styles.sectionHeader}><Text accessibilityRole="header" style={styles.heading}>건강 기록</Text></View>
        {latest[0] ? <Card title="최근 체성분">
          <Text style={styles.label}>{formatDate(latest[0].date, { year: 'numeric', month: 'long', day: 'numeric' })}</Text>
          <Metrics record={latest[0]} />
          <Button title="검사 이력 보기" icon={ArrowRight} onPress={() => navigate('검사')} />
        </Card> : <OverviewLink icon={Activity} title="검사 결과 추가" detail="체중·골격근량·체지방률" onPress={openResult} />}
        <OverviewLink icon={Moon} title="수면" detail={latestSleep ?
          '최근 수면 · ' + formatDuration(latestSleep.minutes) + ' · ' + sleepRatings[latestSleep.quality - 1] :
          '수면 시간과 아침에 느낀 컨디션 기록'} onPress={() => navigate('수면')} />
        <OverviewLink icon={CalendarDays} title="월경 주기" detail={expected.length ?
          '다음 예상 시작일 · ' + formatDate(expected[0], { month: 'long', day: 'numeric' }) :
          '주기를 설정하고 체성분 변화와 함께 보기'} onPress={() => navigate('월경 주기')} />
        {user && <Card title="내 계정">
          <Text style={styles.body}>{user.email}</Text>
          <View style={styles.row}>
            <Button title="기록 새로 불러오기" onPress={() => {
              if (savedState.current !== confirmedState.current) return setMessage('저장을 마친 뒤 다시 불러올 수 있어요.');
              setState(null);
              initialize();
            }} />
            <Button title={signingOut ? '처리 중…' : '로그아웃'} disabled={signingOut || photoBusy} onPress={logout} />
          </View>
        </Card>}
      </>}
      {tab === '검사' && <>
        <Card title="검사 기록"><Button title={form ? '입력 닫기' : '결과 추가'} icon={form ? undefined : Plus} primary disabled={photoBusy} onPress={form ? () => setForm(null) : openResult} />
          {form && <>
            <Text style={styles.body}>직접 입력하거나, 결과표를 첨부해 보면서 입력할 수 있어요. 원격 조회와 사진 수치 자동 추출은 연결 전이에요.</Text>
            <View style={styles.row}><Button title="결과표 촬영" disabled={photoBusy} onPress={() => pickPhoto(true)} /><Button title="앨범에서 첨부" disabled={photoBusy} onPress={() => pickPhoto(false)} /></View>
            {!!form.photo && <><Image accessibilityLabel="선택한 인바디 결과표" source={{ uri: form.photo.uri }} style={styles.photo} /><Button title="첨부 제거" disabled={photoBusy} onPress={() => setForm({ ...form, photo: null })} /></>}
            <Field label="측정일 (YYYY-MM-DD)" value={form.date} onChangeText={date => setForm({ ...form, date })} />
            {fields.map(([key, label, unit]) => <Field key={key} label={label + ' (' + unit + ')'} numeric value={form[key]} onChangeText={value => setForm({ ...form, [key]: value })} />)}
            <Button title={photoBusy ? '사진 저장 중…' : '저장'} disabled={photoBusy} primary onPress={saveResult} />
          </>}
          {!latest.length && !form && <Text style={styles.body}>아직 검사 기록이 없어요.</Text>}
          <View style={styles.row}>{latest.map(item => <Button key={item.id} title={item.date} selected={item.id === current?.id} primary={item.id === current?.id} onPress={() => { setSelected(item.id); setCompare(null); }} />)}</View>
        </Card>
        {!!current && <Card title={current.date + ' 검사 결과'}>
          <Metrics record={current} />
          <ResultPhoto key={current.id} record={current} />
          <Text style={styles.body}>골격근량은 움직임에 쓰이는 근육의 양이고, 체지방률은 체중에서 지방이 차지하는 비율이에요.</Text>
          {latest.length > 1 && <><Text style={styles.label}>비교할 검사일</Text><View style={styles.row}>
            {latest.filter(item => item.id !== current.id).map(item => <Button key={item.id} title={item.date} selected={item.id === compare} primary={item.id === compare} onPress={() => setCompare(item.id)} />)}
          </View></>}
          {!!other && <Text style={styles.body}>{fields.filter(([key]) => other[key] != null && current[key] != null).map(([key, label, unit]) => {
            const diff = current[key] - other[key];
            return label + ' ' + (diff > 0 ? '+' : '') + diff.toFixed(1) + ' ' + (unit === '%' ? '%p' : unit);
          }).join(' · ') || '두 검사에 공통으로 기록된 지표가 없어요.'}</Text>}
        </Card>}
        {!!latest.length && <Card title="지표별 변화">
          <View style={styles.row}>{fields.map(([key, label]) => <Button key={key} title={label} selected={key === trend} primary={key === trend} onPress={() => setTrend(key)} />)}</View>
          <Trend records={latest} metric={trend} />
        </Card>}
      </>}
      {tab === '물 섭취' && <>
        {waterCard}
        <Card title="목표와 직접 기록">
          <Field label="하루 목표 (mL)" numeric value={waterGoal} onChangeText={setWaterGoal} />
          <Button title="오늘부터 목표 적용" primary onPress={() => positiveInt(waterGoal)
            ? update(current => ({ ...current, goals: { ...current.goals, [day()]: Number(waterGoal) } }), '하루 목표를 저장했어요.')
            : setMessage('목표량을 양의 정수 mL로 입력해 주세요.')} />
          <Field label="마신 양 (mL)" numeric value={amount} onChangeText={setAmount} />
          <Button title="섭취 기록 추가" onPress={() => addWater(amount)} />
          <Button title={state.mascot ? '강아지 숨기기' : '강아지 표시'} onPress={() => update(current => ({ ...current, mascot: !current.mascot }), '')} />
        </Card>
        <Card title="날짜별 섭취 이력">
          {!state.water.length && <Text style={styles.body}>아직 섭취 기록이 없어요.</Text>}
          {state.water.map((item, index) => <View key={item.id} style={styles.record}>
            {item.date !== state.water[index - 1]?.date && <Text style={styles.label}>{item.date}</Text>}
            {editing?.id === item.id ? <>
              <Field label="수정할 양 (mL)" numeric value={editing.amount} onChangeText={value => setEditing({ ...editing, amount: value })} />
              <View style={styles.row}><Button title="수정 저장" primary onPress={() => {
                if (!positiveInt(editing.amount)) return setMessage('양을 양의 정수 mL로 입력해 주세요.');
                update(current => ({ ...current, water: current.water.map(record => record.id === item.id ? { ...record, amount: Number(editing.amount) } : record) }), '섭취 기록을 수정했어요.');
                setEditing(null);
              }} /><Button title="취소" onPress={() => setEditing(null)} /></View>
            </> : <View style={styles.waterSummary}>
              <Text style={styles.value}>{item.amount} mL</Text>
              <View style={styles.row}><Button title="수정" onPress={() => setEditing({ id: item.id, amount: String(item.amount) })} />
                <Button title="삭제" onPress={() => update(current => ({ ...current, water: current.water.filter(record => record.id !== item.id) }), '섭취 기록을 삭제했어요.')} /></View>
            </View>}
          </View>)}
        </Card>
      </>}
      {tab === '수면' && <Sleep records={state.sleep} today={today} notify={setMessage}
        showForm={() => scroll.current?.scrollTo({ y: 0, animated: !reduceMotion.current })}
        save={entry => update(current => ({ ...current, sleep: [entry, ...current.sleep.filter(record => record.date !== entry.date)] }), '수면 기록을 저장했어요.')} />}
      {tab === '월경 주기' && <>
        {!!expected.length && <View style={styles.cycleHero}>
          <View style={styles.dateRow}><CalendarDays size={16} color={color.cycle} /><Text style={styles.cycleLabel}>다음 예상 시작일</Text></View>
          <Text style={styles.cycleDate}>{formatDate(expected[0], { month: 'long', day: 'numeric' })}</Text>
          <Text style={styles.body}>최근 실제 시작일 {state.cycle.start}</Text>
        </View>}
        <Card title="주기 설정">
          <Text style={styles.body}>한 번 설정하면 다음 예상 시작일을 계산해요. 실제 시작일이 달랐다면 날짜를 수정하면 돼요.</Text>
          <Field label="최근 실제 시작일 (YYYY-MM-DD)" value={cycleStart} onChangeText={setCycleStart} />
          <Field label="평소 주기 길이 (일)" numeric value={cycleDays} onChangeText={setCycleDays} />
          <Field label="증상 메모 (선택)" value={symptom} onChangeText={setSymptom} />
          <Button title="주기 저장" primary onPress={() => {
            if (!validDay(cycleStart) || cycleStart > day() || !positiveInt(cycleDays) || Number(cycleDays) > 365) return setMessage('실제 시작일과 1–365일 사이의 주기 길이를 입력해 주세요.');
            update(current => ({ ...current, cycle: { start: cycleStart, days: Number(cycleDays), symptom: symptom.trim() } }), '이후 예상 시작일을 계산했어요.');
          }} />
          {!!state.cycle && <Button title="월경 정보 삭제" onPress={() => Alert.alert('월경 정보를 삭제할까요?', '저장된 주기 설정과 메모가 삭제돼요.', [
            { text: '취소', style: 'cancel' },
            { text: '삭제', style: 'destructive', onPress: () => {
              update(current => ({ ...current, cycle: null }), '월경 정보를 삭제했어요.');
              setCycleStart(''); setCycleDays(''); setSymptom('');
            } },
          ])} />}
        </Card>
        <Card title="월경과 체성분 타임라인">
          <Text style={styles.body}>실제 기록과 예상 시작일을 구분해 표시해요.</Text>
          {!timeline.length && <Text style={styles.body}>표시할 기록이 없어요.</Text>}
          {timeline.map(item => <View key={item.key} style={[styles.record, styles.timelineRecord]}>
            <View style={[styles.timelineMarker, item.kind === 'expected' && styles.markerExpected, item.kind === 'actual' && styles.markerActual]} />
            <View style={styles.grow}><Text style={styles.label}>{item.date}{item.kind === 'test' ? ' · 체성분 검사' : ''}</Text>
            <Text style={styles.body}>{item.label}</Text></View>
          </View>)}
        </Card>
      </>}
    </ScrollView>
    <View style={styles.nav}>{tabs.map(([name, Icon]) => <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: name === tab }} onPress={() => navigate(name)} style={styles.tab}>
      <View style={[styles.tabIcon, tab === name && styles.tabActive]}><Icon size={19} color={tab === name ? color.accent : color.secondary} /></View>
      <Text style={[styles.tabLabel, name === tab && styles.activeLabel]}>{name}</Text></Pressable>)}</View>
  </KeyboardAvoidingView>;
}

export default function App() {
  return <SafeAreaProvider style={styles.backdrop}><SafeAreaView style={[styles.screen, Platform.OS === 'web' && styles.preview]}>
    {supabase ? <AccountApp /> : <Wellness />}
  </SafeAreaView></SafeAreaProvider>;
}

const color = {
  background: '#F8F7FB', surface: '#FFFFFF', ink: '#242039', secondary: '#59536C',
  border: '#E6E1EF', accent: '#5241A4', subtle: '#F0ECFA',
  water: '#ECE9FC', waterBorder: '#DED6F7', cycle: '#8B4F65', cycleSurface: '#F9EBEF',
};
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#F0EDF5' },
  screen: { flex: 1, backgroundColor: color.background },
  preview: { width: '100%', maxWidth: 440, alignSelf: 'center', boxShadow: '0 0 32px rgba(36,32,57,.08)' },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 24, gap: 12 },
  pageHeader: { gap: 5, paddingBottom: 9 },
  accountHeader: { gap: 8, paddingTop: 34, paddingBottom: 12 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontSize: 32, lineHeight: 40, color: color.ink, fontWeight: '800', letterSpacing: -1.2 },
  sectionHeader: { marginTop: 9 },
  heading: { fontSize: 19, color: color.ink, fontWeight: '700', letterSpacing: -0.35 },
  body: { color: color.secondary, fontSize: 15, lineHeight: 22 },
  label: { color: color.secondary, fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: 21, padding: 16, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  value: { color: color.ink, fontSize: 18, fontWeight: '700' },
  metric: { padding: 10, backgroundColor: color.background, borderRadius: 13, flexGrow: 1, gap: 4 },
  overview: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: 17, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: color.subtle, alignItems: 'center', justifyContent: 'center' },
  overviewTitle: { color: color.ink, fontWeight: '700', fontSize: 15 },
  waterCard: { backgroundColor: color.water, borderRadius: 24, borderWidth: 1, borderColor: color.waterBorder, padding: 16, gap: 9 },
  waterLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  waterTitle: { color: color.accent, fontWeight: '700', fontSize: 14 },
  heroNumber: { color: color.ink, fontSize: 39, fontWeight: '800', letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  heroUnit: { fontSize: 21, letterSpacing: 0 },
  waterSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  puppyStage: { width: 116, height: 111, alignItems: 'center', justifyContent: 'center' },
  puppy: { width: 122, height: 122, resizeMode: 'contain' },
  puppyHalo: { position: 'absolute', width: 93, height: 93, borderRadius: 48, backgroundColor: '#F8F5FF' },
  sparkle: { position: 'absolute', top: 3, right: 1 },
  track: { height: 8, borderRadius: 6, overflow: 'hidden', backgroundColor: '#DCD5F4' },
  fill: { height: '100%', backgroundColor: color.accent },
  progressLabel: { color: color.accent, fontSize: 13, fontWeight: '700' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 3 },
  quickButton: { minHeight: 44, minWidth: 67, flexGrow: 1, flexBasis: 0, backgroundColor: '#FAF8FF', alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 4 },
  chart: { backgroundColor: color.background, borderRadius: 13, paddingHorizontal: 8 },
  cycleHero: { padding: 16, backgroundColor: color.cycleSurface, borderRadius: 21, gap: 5 },
  sleepHero: { padding: 16, backgroundColor: color.water, borderRadius: 21, gap: 5 },
  sleepTimes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cycleLabel: { color: color.cycle, fontWeight: '700' },
  cycleDate: { color: color.ink, fontSize: 27, fontWeight: '800' },
  timelineRecord: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  timelineMarker: { marginTop: 4, width: 10, height: 10, borderRadius: 6, backgroundColor: color.accent },
  markerActual: { backgroundColor: color.cycle },
  markerExpected: { backgroundColor: color.surface, borderWidth: 2, borderColor: color.cycle },
  field: { gap: 4 },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#D6CEE4', borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: color.ink, backgroundColor: color.surface },
  photo: { width: '100%', height: 220, resizeMode: 'contain', backgroundColor: color.background, borderRadius: 12 },
  record: { borderTopWidth: 1, borderColor: color.border, paddingTop: 8, gap: 6 },
  notice: { padding: 10, backgroundColor: color.subtle, borderRadius: 10, color: color.ink },
  button: { minHeight: 44, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, backgroundColor: color.subtle, borderRadius: 12 },
  primary: { backgroundColor: color.accent },
  buttonText: { color: color.ink, fontWeight: '600', textAlign: 'center' },
  primaryText: { color: '#FFFFFF' },
  pressed: { opacity: 0.68 },
  nav: { flexDirection: 'row', padding: 7, gap: 4, backgroundColor: color.surface, borderTopWidth: 1, borderColor: color.border },
  tab: { flex: 1, gap: 2, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 12 },
  tabIcon: { minWidth: 44, height: 27, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: color.subtle },
  tabLabel: { color: color.secondary, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  activeLabel: { color: color.accent, fontWeight: '700' },
});



