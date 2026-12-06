import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type IngredientInfo } from '../../api';
import { useApp, useAuth, useFeedback } from '../../providers';
import { Banner, Sparkle, WavyRule, Chip, ErrorNote, FadeIn, InlineError, IngredientArt, PrimaryButton, Screen, SecondaryButton, Sheet, SkeletonRows, Tap, TextLink, TopBar } from '../../components';
import { WEB_INPUT_RESET, colors, font, radius, space, type } from '../../theme';
import { gramsWeight, rupees } from '../../utils';
import { ArrowCounterClockwise, CaretDown, CloudCheck, Jar, Lock, MagnifyingGlass, Microphone, Minus, NotePencil, Plus, Tag, Trash } from '../../constants';
import { friendly, clampPantry } from '../../logic';
import { useVoice } from '../../hooks';

const QUICK_GRAMS = [250, 500, 1000, 2000];
/** Same ceiling as the API: anything above is a typo, not a price. */
const MAX_PRICE_PER_KG = 500_000;

/** "55", "55.5", "₹ 55" → 55; anything else → NaN. */
function parsePrice(text: string): number {
  const clean = text.replace(/[₹,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
}

/**
 * 07 · Pantry — "Use what you already have."
 * Signed in, this writes to `pantry` on the server; as a guest it lives in
 * app memory and travels with the next plan.
 */
export function PantryScreen() {
  const { pantry: value, setPantry, prices, setPrices, plan, go } = useApp();
  const { user } = useAuth();
  const signedIn = !!user;
  const { notify } = useFeedback();
  const [catalogue, setCatalogue] = useState<IngredientInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [sheet, setSheet] = useState<'none' | 'browse' | 'words' | 'price'>('none');
  /** Price sheet: which ingredient is being priced (null = still picking one), and the typed ₹/kg. */
  const [priceFor, setPriceFor] = useState<string | null>(null);
  const [priceText, setPriceText] = useState('');
  const [priceError, setPriceError] = useState<string | null>(null);
  const [wordsMode, setWordsMode] = useState<'voice' | 'fridge'>('voice');
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [phrase, setPhrase] = useState('');
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [grams, setGrams] = useState(500);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  /** What changed since the plan was built, so the banner can say why to rebuild. */
  const [changed, setChanged] = useState<'pantry' | 'prices' | null>(null);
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
    setChanged('pantry');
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

  const priceRows = useMemo(
    () =>
      Object.entries(prices)
        .map(([id, perKg]) => ({ id, perKg, info: byId.get(id) }))
        .sort((a, b) => (a.info?.name ?? a.id).localeCompare(b.info?.name ?? b.id)),
    [prices, byId],
  );

  /** Open the price sheet, either on one ingredient or on the picker. */
  const openPrice = (id: string | null) => {
    setPriceFor(id);
    setPriceText(id && prices[id] ? String(prices[id]) : '');
    setPriceError(null);
    setQuery('');
    setEditing(null);
    setSheet('price');
  };

  const savePrice = () => {
    if (!priceFor) return;
    const perKg = parsePrice(priceText);
    if (!Number.isFinite(perKg) || perKg < 1) {
      setPriceError('Enter what you pay per kg, for example 60.');
      return;
    }
    if (perKg > MAX_PRICE_PER_KG) {
      setPriceError(`That looks too high. Prices go up to ${rupees(MAX_PRICE_PER_KG)} per kg.`);
      return;
    }
    setPrices({ ...prices, [priceFor]: perKg });
    setChanged('prices');
    notify(`${nameOf(priceFor)} set to ${rupees(perKg)}/kg`, 'success');
    setSheet('none');
  };

  const clearPrice = (id: string) => {
    const next = { ...prices };
    delete next[id];
    setPrices(next);
    setChanged('prices');
    notify(`${nameOf(id)} back to the market rate`, 'info');
    setSheet('none');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? catalogue.filter((i) => i.name.toLowerCase().includes(q) || i.id.includes(q) || i.hindi_name?.toLowerCase().includes(q)) : catalogue;
    return list.slice(0, 40);
  }, [catalogue, query]);

  return (
    <Screen testID="screen-pantry">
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
        <View style={styles.headIcon}>
          <Jar size={30} color={colors.tealDark} weight="duotone" />
          <Sparkle size={16} style={styles.headSparkle} />
        </View>
        <View style={styles.headText}>
          {/* One line, shrinking if it must: Android measured the wrapped title one line short and hid "Pantry". */}
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
            My Pantry
          </Text>
          <Text style={styles.sub}>{rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'item' : 'items'} at home, used before we buy.` : 'What you already have, so we never buy it twice.'}</Text>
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
          message={changed === 'prices' ? 'Your prices changed. Rebuild your week to cost it at your market.' : 'Your pantry changed. Rebuild your week so we use these first.'}
          action="Rebuild my week"
          onAction={() => go({ name: 'planner', step: 'review' })}
          onClose={() => setChanged(null)}
          style={{ marginBottom: space.md }}
        />
      ) : null}

      {loading ? <SkeletonRows label="Checking your shelves…" /> : null}

      {rows.length === 0 && !loading ? (
        <View style={styles.empty}>
          <View style={styles.shelf}>
            <IngredientArt id="atta" size={56} />
            <IngredientArt id="onion" size={46} />
            <IngredientArt id="tomato" size={46} />
          </View>
          <View style={styles.shelfBoard} />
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
                    <TextLink title="Price" onPress={() => openPrice(row.id)} color={colors.tealDark} icon={<Tag size={16} color={colors.tealDark} weight="bold" />} testID={`pantry-price-${row.id}`} />
                    <TextLink title="Remove" onPress={() => void remove(row.id)} color={colors.red} icon={<Trash size={16} color={colors.red} weight="bold" />} />
                  </View>
                </View>
              ) : null}
              <WavyRule color={colors.line} style={{ marginLeft: 66, width: 'auto' }} />
            </FadeIn>
          );
        })}

      {/* Three ways to fill the shelves: pick, type a list, or say it. */}
      <Text style={styles.addLabel}>{rows.length ? 'Add more' : 'Fill your shelves'}</Text>
      <View style={styles.actions}>
        <Tap onPress={() => setSheet('browse')} style={[styles.action, styles.actionMain]} accessibilityLabel="Add items: pick from the list" scaleTo={0.96} testID="pantry-add">
          <View style={[styles.actionIcon, styles.actionIconMain]}>
            <Plus size={20} color={colors.white} weight="bold" />
          </View>
          <Text style={[styles.actionTitle, { color: colors.white }]}>Add items</Text>
          <Text style={[styles.actionSub, { color: 'rgba(255,255,255,0.85)' }]}>Pick from list</Text>
        </Tap>
        <Tap onPress={() => openWords('fridge')} style={styles.action} accessibilityLabel="Type what is in your fridge" scaleTo={0.96} testID="pantry-type">
          <View style={[styles.actionIcon, { backgroundColor: colors.tealSoft }]}>
            <NotePencil size={20} color={colors.tealDark} weight="bold" />
          </View>
          <Text style={styles.actionTitle}>Type it</Text>
          <Text style={styles.actionSub}>A quick list</Text>
        </Tap>
        <Tap onPress={() => openWords('voice')} style={styles.action} accessibilityLabel="Add by voice" scaleTo={0.96} testID="pantry-voice">
          <View style={[styles.actionIcon, { backgroundColor: colors.amberSoft }]}>
            <Microphone size={20} color={colors.amberDark} weight="bold" />
          </View>
          <Text style={styles.actionTitle}>Say it</Text>
          <Text style={styles.actionSub}>By voice</Text>
        </Tap>
      </View>

      {/* Prices at your market */}
      <View style={styles.prices} testID="pantry-prices">
        <View style={styles.pricesHead}>
          <View style={styles.pricesIcon}>
            <Tag size={20} color={colors.amberDark} weight="duotone" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pricesTitle} accessibilityRole="header">
              Prices at your market
            </Text>
            <Text style={styles.pricesSub}>Paying more or less than our Ranchi rates? Set what you pay and your next plan is costed with it.</Text>
          </View>
        </View>
        {priceRows.map((p) => {
          const market = p.info?.price_per_kg_inr;
          return (
            <Tap key={p.id} onPress={() => openPrice(p.id)} style={styles.priceRow} scaleTo={0.98} accessibilityLabel={`${p.info?.name ?? p.id}: your price ${rupees(p.perKg)} per kg. Change it`} testID={`price-row-${p.id}`}>
              <IngredientArt id={p.id} name={p.info?.name} section={p.info?.shop_section} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.priceName} numberOfLines={1}>
                  {p.info?.name ?? p.id}
                </Text>
                {market ? <Text style={styles.priceMarket}>Ranchi rate {rupees(market)}/kg</Text> : null}
              </View>
              <View style={styles.pricePill}>
                <Text style={styles.pricePillText}>{rupees(p.perKg)}/kg</Text>
              </View>
            </Tap>
          );
        })}
        <SecondaryButton title={priceRows.length ? 'Set another price' : 'Set a price'} onPress={() => openPrice(null)} icon={<Tag size={18} color={colors.tealDark} weight="bold" />} compact style={styles.priceBtn} testID="price-add" />
      </View>

      {/* Price: pick an item, then type what you pay */}
      <Sheet visible={sheet === 'price'} onClose={() => setSheet('none')} title={priceFor ? `Price of ${nameOf(priceFor)}` : 'Which item?'}>
        {priceFor ? (
          <>
            <View style={styles.priceHero}>
              <IngredientArt id={priceFor} name={byId.get(priceFor)?.name} section={byId.get(priceFor)?.shop_section} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.priceName}>{nameOf(priceFor)}</Text>
                {byId.get(priceFor) ? <Text style={styles.priceMarket}>Our Ranchi rate: {rupees(byId.get(priceFor)!.price_per_kg_inr)}/kg</Text> : null}
              </View>
            </View>
            <Text style={styles.howMuch}>What do you pay at your market?</Text>
            <View style={[styles.priceInputWrap, !!priceError && { borderColor: colors.red }]}>
              <Text style={styles.priceRupee}>₹</Text>
              <TextInput
                value={priceText}
                onChangeText={(t) => {
                  setPriceText(t);
                  setPriceError(null);
                }}
                placeholder={byId.get(priceFor) ? String(Math.round(byId.get(priceFor)!.price_per_kg_inr)) : '60'}
                placeholderTextColor={colors.inkFaint}
                keyboardType="decimal-pad"
                maxLength={9}
                autoFocus
                onSubmitEditing={savePrice}
                style={styles.priceInput}
                accessibilityLabel={`Your price for ${nameOf(priceFor)}, rupees per kg`}
                testID="price-input"
              />
              <Text style={styles.priceUnit}>per kg</Text>
            </View>
            <Text style={styles.priceHint}>For milk and oil, a litre counts as a kg.</Text>
            {priceError ? <InlineError message={priceError} style={{ marginBottom: space.sm }} /> : null}
            <PrimaryButton title="Save price" onPress={savePrice} arrow={false} icon={<Tag size={18} color={colors.white} weight="bold" />} testID="price-save" />
            <View style={styles.priceSheetLinks}>
              {prices[priceFor] ? (
                <TextLink title="Use the Ranchi rate" onPress={() => clearPrice(priceFor)} icon={<ArrowCounterClockwise size={16} color={colors.ink} weight="bold" />} testID="price-reset" />
              ) : (
                <TextLink title="Pick another item" onPress={() => setPriceFor(null)} />
              )}
            </View>
          </>
        ) : (
          <>
            <View style={styles.searchWrap}>
              <MagnifyingGlass size={18} color={colors.inkFaint} weight="bold" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search atta, dal, onion…"
                placeholderTextColor={colors.inkFaint}
                style={styles.searchInput}
                accessibilityLabel="Search ingredients to price"
                testID="price-search"
              />
            </View>
            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {filtered.map((item) => (
                <Tap
                  key={item.id}
                  onPress={() => {
                    setPriceFor(item.id);
                    setPriceText(prices[item.id] ? String(prices[item.id]) : '');
                  }}
                  style={styles.pickRow}
                  scaleTo={0.98}
                  accessibilityLabel={`Set a price for ${item.name}`}
                  testID={`price-pick-${item.id}`}
                >
                  <IngredientArt id={item.id} name={item.name} section={item.shop_section} size={36} />
                  <Text style={styles.pickName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={prices[item.id] ? styles.pickOwn : styles.pickRate}>{rupees(prices[item.id] ?? item.price_per_kg_inr)}/kg</Text>
                </Tap>
              ))}
              {!loading && filtered.length === 0 ? <Text style={styles.noMatch}>No ingredient matches “{query}”. Try a shorter word.</Text> : null}
            </ScrollView>
          </>
        )}
      </Sheet>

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
  saveState: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  saving: { fontFamily: font.bodySemi, fontSize: 13, color: colors.inkFaint },

  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  headIcon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.tealMist, alignItems: 'center', justifyContent: 'center' },
  headSparkle: { position: 'absolute', right: -6, top: -6 },
  headText: { flex: 1, minWidth: 0 },
  title: { ...type.display },
  sub: { ...type.small, marginTop: 2 },

  guest: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.md, marginBottom: space.md },
  guestText: { flex: 1, ...type.small },
  guestLink: { fontFamily: font.bodyBold, color: colors.ink, textDecorationLine: 'underline' },

  empty: { alignItems: 'center', paddingVertical: space.xl, paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: colors.paperWarm, borderWidth: 1, borderColor: colors.lineSoft },
  shelf: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  shelfBoard: { width: 170, height: 6, borderRadius: 3, backgroundColor: colors.amberSoft, marginTop: 2 },
  emptyTitle: { ...type.h2, marginTop: space.md },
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

  addLabel: { fontFamily: font.bodyBold, fontSize: 13, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.inkFaint, marginTop: space.xl, marginBottom: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, minWidth: 0, minHeight: 112, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.line, justifyContent: 'flex-end' },
  actionMain: { backgroundColor: colors.teal, borderColor: colors.teal, borderBottomWidth: 3, borderBottomColor: colors.tealDark },
  actionIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginBottom: 'auto' },
  actionIconMain: { backgroundColor: 'rgba(255,255,255,0.22)' },
  actionTitle: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink, marginTop: space.md },
  actionSub: { ...type.caption, color: colors.inkSoft },

  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, marginBottom: space.md, backgroundColor: colors.paperWarm },
  searchInput: { flex: 1, minWidth: 0, fontFamily: font.bodyMedium, fontSize: 16, color: colors.ink, paddingVertical: 12, ...WEB_INPUT_RESET },
  howMuch: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.inkSoft, marginBottom: 6 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  pickName: { flex: 1, fontFamily: font.bodyMedium, fontSize: 15, color: colors.ink },
  pickHave: { fontFamily: font.bodySemi, fontSize: 12, color: colors.tealDark },
  pickAdd: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  noMatch: { ...type.small, paddingVertical: space.lg },

  prices: { marginTop: space.xxl, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.paperWarm, borderWidth: 1, borderColor: colors.lineSoft },
  pricesHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.sm },
  pricesIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' },
  pricesTitle: { ...type.h2 },
  pricesSub: { ...type.small, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  priceName: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink },
  priceMarket: { ...type.caption },
  pricePill: { backgroundColor: colors.tealMist, borderColor: colors.teal, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 },
  pricePillText: { ...type.moneySm, color: colors.tealDark },
  priceBtn: { marginTop: space.md, alignSelf: 'flex-start' },
  priceHero: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  priceInputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.lg, minHeight: 64, backgroundColor: colors.paperWarm },
  priceRupee: { fontFamily: font.bodyBold, fontSize: 26, color: colors.red, marginRight: 6 },
  priceInput: { flex: 1, minWidth: 0, fontFamily: font.bodyBold, fontSize: 28, color: colors.ink, paddingVertical: 8, fontVariant: ['tabular-nums'], ...WEB_INPUT_RESET },
  priceUnit: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkFaint },
  priceHint: { ...type.caption, marginTop: 6, marginBottom: space.md },
  priceSheetLinks: { alignItems: 'center', marginTop: space.sm },
  pickRate: { ...type.moneySm, fontSize: 13, color: colors.inkFaint },
  pickOwn: { ...type.moneySm, fontSize: 13, color: colors.tealDark },

  wordsBody: { ...type.body },
  wordsInputWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, marginVertical: space.md, backgroundColor: colors.paperWarm },
  wordsInput: { flex: 1, minWidth: 0, minHeight: 64, fontFamily: font.bodyMedium, fontSize: 16, color: colors.ink, paddingVertical: 10, ...WEB_INPUT_RESET },
  micBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  listening: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.red, marginTop: -space.sm, marginBottom: space.md },
});
