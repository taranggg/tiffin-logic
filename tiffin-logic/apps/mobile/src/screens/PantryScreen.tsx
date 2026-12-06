import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type IngredientInfo } from '../api';
import { useApp } from '../appState';
import { useAuth } from '../auth';
import {
  Above,
  Banner,
  Blob,
  Chip,
  ErrorNote,
  FadeIn,
  InlineError,
  IngredientArt,
  PrimaryButton,
  Screen,
  Sheet,
  SkeletonRows,
  Sparkle,
  Sprig,
  Tap,
  TealBrushButton,
  TextLink,
  TopBar,
  WEB_INPUT_RESET,
  WavyRule,
} from '../components';
import { useFeedback } from '../feedback';
import { gramsWeight } from '../format';
import { Camera, CaretDown, CloudCheck, Jar, Lock, MagnifyingGlass, Microphone, Minus, Plus, Trash } from '../icons';
import { friendly } from '../logic/errors';
import { clampPantry } from '../logic/validation';
import { colors, font, radius, space, type } from '../theme';
import { useVoice } from '../voice';

const QUICK_GRAMS = [250, 500, 1000, 2000];

/**
 * 07 · Pantry — "Use what you already have."
 * Signed in, this writes to `pantry` on the server; as a guest it lives in
 * app memory and travels with the next plan.
 */
export function PantryScreen() {
  const { pantry: value, setPantry, plan, go } = useApp();
  const { user } = useAuth();
  const signedIn = !!user;
  const { notify } = useFeedback();
  const [catalogue, setCatalogue] = useState<IngredientInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [sheet, setSheet] = useState<'none' | 'browse' | 'words'>('none');
  const [wordsMode, setWordsMode] = useState<'voice' | 'fridge'>('voice');
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [phrase, setPhrase] = useState('');
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [grams, setGrams] = useState(500);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [changed, setChanged] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voice = useVoice((text) => setPhrase((p) => (p ? `${p}, ${text}` : text)));

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    api
      .ingredients()
      .then((rows) => alive && setCatalogue(rows))
      .catch((e) => alive && setLoadError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [attempt]);

  useEffect(() => () => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
  }, []);

  const byId = useMemo(() => new Map(catalogue.map((i) => [i.id, i])), [catalogue]);
  const rows = useMemo(
    () =>
      Object.entries(value)
        .map(([id, qty]) => ({ id, qty, info: byId.get(id) }))
        .sort((a, b) => (a.info?.name ?? a.id).localeCompare(b.info?.name ?? b.id)),
    [value, byId],
  );

  /** Optimistic: the screen changes now; a failed save rolls it back. */
  const persist = async (next: Record<string, number>) => {
    const previous = value;
    setPantry(next);
    setChanged(true);
    if (!signedIn) return true;
    setSaveState('saving');
    setSaveError(null);
    try {
      await api.savePantry(Object.entries(next).map(([ingredient_id, qty_g]) => ({ ingredient_id, qty_g })));
      setSaveState('saved');
      if (savedTimer.current) clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setSaveState('idle'), 1800);
      return true;
    } catch (e) {
      setPantry(previous);
      setSaveError(e);
      setSaveState('idle');
      notify(friendly(e, 'pantry').title, 'error');
      return false;
    }
  };

  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const add = async (id: string) => {
    if (await persist({ ...value, [id]: clampPantry((value[id] ?? 0) + grams) })) notify(`Added ${gramsWeight(grams)} ${nameOf(id)}`, 'success');
  };
  const setQty = (id: string, qty: number) => void persist({ ...value, [id]: clampPantry(qty) });
  const remove = async (id: string) => {
    const next = { ...value };
    delete next[id];
    setEditing(null);
    if (await persist(next)) notify(`Removed ${nameOf(id)}`, 'info');
  };

  const openWords = (mode: 'voice' | 'fridge') => {
    setWordsMode(mode);
    setParseNote(null);
    setSheet('words');
    if (mode === 'voice' && voice.supported) voice.start();
  };

  const runParse = async () => {
    if (!phrase.trim()) {
      setParseNote('Type or say at least one ingredient.');
      return;
    }
    setParsing(true);
    setParseNote(null);
    try {
      const result = await api.parsePantry(phrase);
      if (result.matched.length === 0) {
        setParseNote('We did not recognise anything there. Try "1 kg rice and paneer".');
        return;
      }
      const next = { ...value };
      for (const item of result.matched) next[item.ingredient_id] = clampPantry((next[item.ingredient_id] ?? 0) + item.qty_g);
      if (!(await persist(next))) return;
      notify(`Added ${result.matched.map((m) => m.name).join(', ')}`, 'success');
      setParseNote(result.unmatched.length > 0 ? `Not sure about: ${result.unmatched.join(', ')}` : null);
      setPhrase('');
      if (result.unmatched.length === 0) setSheet('none');
    } catch (e) {
      setParseNote(friendly(e, 'pantry').message);
    } finally {
      setParsing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? catalogue.filter((i) => i.name.toLowerCase().includes(q) || i.id.includes(q) || i.hindi_name?.toLowerCase().includes(q)) : catalogue;
    return list.slice(0, 40);
  }, [catalogue, query]);

  return (
    <Screen testID="screen-pantry" decor={<Sprig size={64} rotate="12deg" style={styles.sprig} />}>
      <TopBar
        right={
          saveState === 'saving' ? (
            <View style={styles.saveState}>
              <Text style={styles.saving}>Saving…</Text>
            </View>
          ) : saveState === 'saved' ? (
            <View style={styles.saveState}>
              <CloudCheck size={18} color={colors.tealDark} weight="bold" />
              <Text style={[styles.saving, { color: colors.tealDark }]}>Saved</Text>
            </View>
          ) : undefined
        }
      />

      <View style={styles.head}>
        <Jar size={46} color={colors.ink} />
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={styles.title} accessibilityRole="header">
              My Pantry
            </Text>
            <Sparkle size={20} style={{ marginLeft: 4, marginTop: -2 }} />
          </View>
          <Text style={styles.sub}>Keep track of what you already have, so we plan smarter.</Text>
        </View>
      </View>

      {loadError ? <ErrorNote error={loadError} context="pantry" onRetry={() => setAttempt((a) => a + 1)} /> : null}
      {saveError ? <ErrorNote error={saveError} context="pantry" /> : null}

      {!signedIn ? (
        <Tap onPress={() => go({ name: 'signin', reason: 'pantry' })} style={styles.guest} scaleTo={0.98} accessibilityLabel="Sign in to keep your pantry">
          <Lock size={18} color={colors.ink} weight="bold" />
          <Text style={styles.guestText}>
            Saved for this visit only. <Text style={styles.guestLink}>Sign in to keep it</Text>
          </Text>
        </Tap>
      ) : null}

      {changed && plan ? (
        <Banner
          tone="info"
          message="Your pantry changed. Rebuild your week so we use these first."
          action="Rebuild my week"
          onAction={() => go({ name: 'planner', step: 'review' })}
          onClose={() => setChanged(false)}
          style={{ marginBottom: space.md }}
        />
      ) : null}

      {loading ? <SkeletonRows label="Checking your shelves…" /> : null}

      {rows.length === 0 && !loading ? (
        <View style={styles.empty}>
          <View style={styles.emptyArt}>
            <IngredientArt id="atta" size={58} />
            <IngredientArt id="onion" size={48} />
            <IngredientArt id="tomato" size={48} />
          </View>
          <Text style={styles.emptyTitle}>Your shelves are empty</Text>
          <Text style={styles.emptyBody}>Add what is already in your kitchen and the next plan will not buy it again.</Text>
        </View>
      ) : null}

      {!loading &&
        rows.map((row, i) => {
          const open = editing === row.id;
          return (
            <FadeIn key={row.id} delay={i * 30}>
              <View style={styles.row}>
                <IngredientArt id={row.id} name={row.info?.name} section={row.info?.shop_section} size={54} />
                <Text style={styles.rowName} numberOfLines={1}>
                  {row.info?.name ?? row.id}
                </Text>
                <Tap
                  onPress={() => setEditing(open ? null : row.id)}
                  style={[styles.qtyPill, open && styles.qtyPillOn]}
                  scaleTo={0.92}
                  accessibilityLabel={`Change amount of ${row.info?.name ?? row.id}, now ${gramsWeight(row.qty)}`}
                  accessibilityState={{ expanded: open }}
                  testID={`pantry-qty-${row.id}`}
                >
                  <Text style={styles.qtyText}>{gramsWeight(row.qty)}</Text>
                  <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
                    <CaretDown size={12} color={colors.ink} weight="bold" />
                  </View>
                </Tap>
              </View>
              {open ? (
                <View style={styles.editor}>
                  <View style={styles.chipRow}>
                    {QUICK_GRAMS.map((g) => (
                      <Chip key={g} label={gramsWeight(g)} active={row.qty === g} onPress={() => setQty(row.id, g)} />
                    ))}
                  </View>
                  <View style={styles.editorActions}>
                    <Tap onPress={() => setQty(row.id, row.qty - 250)} disabled={row.qty <= 50} style={[styles.stepBtn, row.qty <= 50 && { opacity: 0.35 }]} accessibilityLabel="250 grams less" scaleTo={0.85}>
                      <Minus size={16} color={colors.tealDark} weight="bold" />
                    </Tap>
                    <Text style={styles.stepVal}>{gramsWeight(row.qty)}</Text>
                    <Tap onPress={() => setQty(row.id, row.qty + 250)} style={styles.stepBtn} accessibilityLabel="250 grams more" scaleTo={0.85}>
                      <Plus size={16} color={colors.tealDark} weight="bold" />
                    </Tap>
                    <View style={{ flex: 1 }} />
                    <TextLink title="Remove" onPress={() => void remove(row.id)} color={colors.red} icon={<Trash size={16} color={colors.red} weight="bold" />} />
                  </View>
                </View>
              ) : null}
              <WavyRule color={colors.line} style={{ marginLeft: 66, width: 'auto' }} />
            </FadeIn>
          );
        })}

      <TealBrushButton title="Add item" onPress={() => setSheet('browse')} icon={<Plus size={20} color={colors.white} weight="bold" />} style={{ marginTop: space.xl, minWidth: 210 }} testID="pantry-add" />

      <View style={styles.tiles}>
        <Tap onPress={() => openWords('fridge')} style={styles.tile} accessibilityLabel="Scan fridge, type what you see" scaleTo={0.95}>
          <Blob color={colors.tealSoft} variant={0} />
          <Sparkle size={20} flip style={{ position: 'absolute', left: -8, top: -6 }} />
          <Above style={styles.tileInner}>
            <Camera size={26} color={colors.ink} />
            <Text style={styles.tileTitle}>Scan fridge</Text>
            <Text style={styles.tileSub}>(type it for now)</Text>
          </Above>
        </Tap>
        <Tap onPress={() => openWords('voice')} style={styles.tile} accessibilityLabel="Add by voice" scaleTo={0.95}>
          <Blob color={colors.amberSoft} variant={1} />
          <Sparkle size={20} style={{ position: 'absolute', right: -8, top: -6 }} />
          <Above style={styles.tileInner}>
            <Microphone size={26} color={colors.ink} />
            <Text style={styles.tileTitle}>Add by</Text>
            <Text style={styles.tileTitle}>voice</Text>
          </Above>
        </Tap>
      </View>

      {/* Browse */}
      <Sheet visible={sheet === 'browse'} onClose={() => setSheet('none')} title="Add to pantry">
        <View style={styles.searchWrap}>
          <MagnifyingGlass size={18} color={colors.inkFaint} weight="bold" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search atta, dal, onion…"
            placeholderTextColor={colors.inkFaint}
            style={styles.searchInput}
            accessibilityLabel="Search ingredients"
            testID="pantry-search"
          />
        </View>
        <Text style={styles.howMuch}>How much do you have?</Text>
        <View style={styles.chipRow}>
          {QUICK_GRAMS.map((g) => (
            <Chip key={g} label={gramsWeight(g)} active={grams === g} onPress={() => setGrams(g)} />
          ))}
        </View>
        <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {loading ? <SkeletonRows label="Finding ingredients…" /> : null}
          {filtered.map((item) => (
            <Tap key={item.id} onPress={() => void add(item.id)} style={styles.pickRow} scaleTo={0.98} accessibilityLabel={`Add ${gramsWeight(grams)} ${item.name}`} testID={`pick-${item.id}`}>
              <IngredientArt id={item.id} name={item.name} section={item.shop_section} size={36} />
              <Text style={styles.pickName} numberOfLines={1}>
                {item.name}
              </Text>
              {value[item.id] ? <Text style={styles.pickHave}>{gramsWeight(value[item.id])} now</Text> : null}
              <View style={styles.pickAdd}>
                <Plus size={14} color={colors.tealDark} weight="bold" />
              </View>
            </Tap>
          ))}
          {!loading && filtered.length === 0 ? <Text style={styles.noMatch}>No ingredient matches “{query}”. Try a shorter word.</Text> : null}
        </ScrollView>
        <TextLink title="Done" onPress={() => setSheet('none')} />
      </Sheet>

      {/* Words: voice or "fridge" typing */}
      <Sheet
        visible={sheet === 'words'}
        onClose={() => {
          voice.stop();
          setSheet('none');
        }}
        title={wordsMode === 'voice' ? 'Tell us what you have' : "What's in your fridge?"}
      >
        <Text style={styles.wordsBody}>
          {wordsMode === 'fridge'
            ? 'Photo scanning is coming soon. For now, type what you see and we will match it.'
            : voice.supported
              ? 'Speak naturally, for example "two kilos of atta, some paneer and a packet of moong dal".'
              : 'Voice is not available here, so type it in plain words, for example "2 kg atta, paneer, moong dal".'}
        </Text>
        <View style={[styles.wordsInputWrap, !!parseNote && phrase.trim() === '' && { borderColor: colors.red }]}>
          <TextInput
            value={phrase}
            onChangeText={(t) => {
              setPhrase(t);
              setParseNote(null);
            }}
            placeholder={voice.listening ? 'Listening…' : '1 kg rice, paneer, 2 kg atta'}
            placeholderTextColor={colors.inkFaint}
            style={styles.wordsInput}
            multiline
            maxLength={300}
            accessibilityLabel="Ingredients you have"
            testID="pantry-words"
          />
          {voice.supported ? (
            <Tap
              onPress={voice.listening ? voice.stop : voice.start}
              style={[styles.micBtn, voice.listening && { backgroundColor: colors.red }]}
              accessibilityLabel={voice.listening ? 'Stop listening' : 'Start listening'}
              scaleTo={0.85}
            >
              <Microphone size={22} color={voice.listening ? colors.white : colors.ink} weight="fill" />
            </Tap>
          ) : null}
        </View>
        {voice.listening ? <Text style={styles.listening}>Listening… speak now</Text> : null}
        {parseNote ? <InlineError message={parseNote} style={{ marginBottom: space.md, marginTop: -space.sm }} /> : null}
        <PrimaryButton
          title="Add these"
          loadingTitle="Reading your list…"
          loading={parsing}
          onPress={() => void runParse()}
          arrow={false}
          icon={<Plus size={18} color={colors.white} weight="bold" />}
          testID="pantry-words-add"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sprig: { position: 'absolute', right: 6, top: 62 },
  saveState: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  saving: { fontFamily: font.bodySemi, fontSize: 13, color: colors.inkFaint },

  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.lg, paddingRight: 56 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { ...type.display },
  sub: { ...type.small },

  guest: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.md, marginBottom: space.md },
  guestText: { flex: 1, ...type.small },
  guestLink: { fontFamily: font.bodyBold, color: colors.ink, textDecorationLine: 'underline' },

  empty: { alignItems: 'center', paddingVertical: space.xl },
  emptyArt: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  emptyTitle: { ...type.h2, marginTop: space.sm },
  emptyBody: { ...type.body, textAlign: 'center', marginTop: 4, maxWidth: 290 },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  rowName: { flex: 1, fontFamily: font.displayBold, fontSize: 17, color: colors.ink },
  qtyPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 34, backgroundColor: colors.surface },
  qtyPillOn: { borderColor: colors.teal, backgroundColor: colors.tealMist },
  qtyText: { ...type.moneySm, fontSize: 14 },

  editor: { marginLeft: 66, paddingBottom: space.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  editorActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  stepVal: { ...type.moneySm, minWidth: 56, textAlign: 'center' },

  tiles: { flexDirection: 'row', gap: space.lg, marginTop: space.xl, paddingHorizontal: space.sm },
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.lg, minHeight: 104 },
  tileInner: { alignItems: 'center' },
  tileTitle: { fontFamily: font.bodyBold, fontSize: 15, color: colors.ink, lineHeight: 19, marginTop: 2 },
  tileSub: { ...type.caption, color: colors.inkSoft },

  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, marginBottom: space.md, backgroundColor: colors.paperWarm },
  searchInput: { flex: 1, minWidth: 0, fontFamily: font.bodyMedium, fontSize: 16, color: colors.ink, paddingVertical: 12, ...WEB_INPUT_RESET },
  howMuch: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.inkSoft, marginBottom: 6 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  pickName: { flex: 1, fontFamily: font.bodyMedium, fontSize: 15, color: colors.ink },
  pickHave: { fontFamily: font.bodySemi, fontSize: 12, color: colors.tealDark },
  pickAdd: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  noMatch: { ...type.small, paddingVertical: space.lg },

  wordsBody: { ...type.body },
  wordsInputWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, marginVertical: space.md, backgroundColor: colors.paperWarm },
  wordsInput: { flex: 1, minWidth: 0, minHeight: 64, fontFamily: font.bodyMedium, fontSize: 16, color: colors.ink, paddingVertical: 10, ...WEB_INPUT_RESET },
  micBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  listening: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.red, marginTop: -space.sm, marginBottom: space.md },
});
