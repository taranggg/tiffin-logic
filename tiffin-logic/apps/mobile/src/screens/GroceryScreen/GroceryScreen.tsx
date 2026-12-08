import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '../../api';
import { useApp, useFeedback, useCelebrate } from '../../providers';
import {
  Banner,
  BrushLabel,
  Columns,
  ReceiptEdge,
  Sparkle,
  Empty,
  IconButton,
  IngredientArt,
  Sprig,
  MascotSays,
  Tap,
  PrimaryButton,
  ProgressBar,
  Screen,
  SecondaryButton,
  TextLink,
  TickBox,
  Title,
  TopBar,
} from '../../components';
import { gramsWeight, rupees } from '../../utils';
import { Export, Eye, EyeSlash, Microphone, Plus, ShoppingCart, WhatsappLogo, X } from '../../constants';
import {
  EXTRAS_SECTION,
  extrasSection,
  shopSections,
  groceryShareText,
  groceryTotal,
  grocerySections,
  type ListItem,
} from '../../logic';
import { useLayout, useVoice, voiceLang } from '../../hooks';
import { WEB_INPUT_RESET, colors, font, radius, shadow, space, type } from '../../theme';

/** Which portrait stands for a shop section. */
const SECTION_ART: Record<string, string> = {
  'Sabzi-wala': 'tomato',
  Dairy: 'milk',
  'Meat shop': 'chicken',
  'Kirana store': 'atta',
  Vegetables: 'tomato',
  Fruits: 'lemon',
  'Dairy & Eggs': 'milk',
  'Meat & Poultry': 'chicken',
  'Pulses & Lentils': 'masoor',
  'Staples & Grains': 'atta',
  'Spices & Masalas': 'masala',
  'Oils & Fats': 'oil',
};
SECTION_ART[EXTRAS_SECTION] = 'atta';

/** 05 · Grocery list — "One list. One shopping trip." */
export function GroceryScreen() {
  const { plan, bought, toggleBought, setBought, go, tab, extras, addExtras, removeExtras, prices, settings } =
    useApp();
  const { notify } = useFeedback();
  const [hideBought, setHideBought] = useState(false);
  const { split } = useLayout();
  const [sharing, setSharing] = useState(false);

  const [groupBy, setGroupBy] = useState<'aisle' | 'shop'>('aisle');
  const sections = useMemo(() => {
    const base = plan
      ? groupBy === 'shop'
        ? shopSections(plan.grocery_list)
        : grocerySections(plan.grocery_list)
      : [];
    const own = extrasSection(extras);
    return own ? [...base, own] : base;
  }, [plan, groupBy, extras]);

  // Add an item by typing or by voice: "2 kg sugar, dish soap". The engine prices it.
  const [adding, setAdding] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const addItems = async (text: string) => {
    const clean = text.trim();
    if (!clean || addBusy) return;
    setAddBusy(true);
    try {
      const { items: added } = await api.groceryQuote(clean, prices);
      if (added.length === 0) notify('Could not tell what to add. Try "2 kg sugar".', 'info');
      else {
        addExtras(added);
        setAdding('');
        notify(`Added ${added.map((a) => a.name).join(', ')}`, 'success');
      }
    } catch {
      notify('Could not add that just now. Try again.', 'error');
    } finally {
      setAddBusy(false);
    }
  };
  const voice = useVoice((text) => void addItems(text), voiceLang(settings.lang));
  const celebrate = useCelebrate();
  const items = sections.flatMap((s) => s.items);
  const total = groceryTotal(sections);
  const boughtCount = items.filter((i) => bought[i.ingredient_id]).length;
  const allDone = items.length > 0 && boughtCount === items.length;

  // A small cheer the moment the basket is full — once, not on every visit.
  const wasDone = useRef(allDone);
  useEffect(() => {
    if (allDone && !wasDone.current) {
      notify('Shopping done! Time to cook', 'success');
      celebrate();
    }
    wasDone.current = allDone;
  }, [allDone, notify, celebrate]);

  if (!plan && extras.length === 0) {
    return (
      <Screen testID="screen-grocery">
        <TopBar />
        <Title>Grocery List</Title>
        <Empty
          art={<IngredientArt id="tomato" size={80} />}
          title="Your list appears here"
          body="Make a plan first. We turn every meal into one shopping list, sorted by aisle. You can also add items yourself."
          action={<PrimaryButton title="Make my plan" onPress={() => go({ name: 'planner' })} />}
        />
        <AddRow value={adding} onChange={setAdding} onAdd={() => void addItems(adding)} busy={addBusy} voice={voice} />
      </Screen>
    );
  }

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    const text = groceryShareText(sections, plan?.input.duration_days ?? 1, gramsWeight, rupees);
    try {
      if (Platform.OS === 'web') {
        const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
        if (nav.share) {
          await nav.share({ text });
        } else if (nav.clipboard?.writeText) {
          await nav.clipboard.writeText(text);
          notify('List copied. Paste it into WhatsApp or SMS', 'success');
        } else {
          notify('Sharing is not available in this browser', 'warning');
        }
      } else {
        await Share.share({ message: text });
      }
    } catch (e) {
      // Closing the share sheet is not an error worth a red message.
      if (!(e instanceof Error && /abort|cancel/i.test(e.message)))
        notify('Could not share the list. Try again.', 'error');
    } finally {
      setSharing(false);
    }
  };

  /** Straight into WhatsApp with the list typed out: the way lists get sent to family. */
  const whatsapp = () => {
    const text = groceryShareText(sections, plan?.input.duration_days ?? 1, gramsWeight, rupees);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    Linking.openURL(url).catch(() => notify('Could not open WhatsApp. Try Share list instead.', 'warning'));
  };

  const clearTicks = () => {
    setBought({});
    notify('All ticks cleared', 'info');
  };

  // The page in pieces: phones stack them with a Share footer; wide screens
  // put the receipt in the middle and the tools beside it.
  const segmentBlock = (
    <>
      <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel="Group the list">
        {(['aisle', 'shop'] as const).map((g) => (
          <Tap
            key={g}
            onPress={() => setGroupBy(g)}
            accessibilityRole="radio"
            accessibilityState={{ checked: groupBy === g, selected: groupBy === g }}
            style={[styles.segmentItem, groupBy === g && styles.segmentOn]}
            testID={`group-${g}`}
          >
            <Text style={[styles.segmentText, groupBy === g && styles.segmentTextOn]}>
              {g === 'aisle' ? 'By aisle' : 'By shop'}
            </Text>
          </Tap>
        ))}
      </View>
    </>
  );
  const progressBlock = (
    <>
      <View style={styles.progress}>
        <View style={styles.progressHead}>
          <Text style={styles.progressText} testID="basket-count">
            {boughtCount === 0
              ? `${items.length} items · tick them off as you shop`
              : `${boughtCount} of ${items.length} in the basket`}
          </Text>
          {boughtCount > 0 ? (
            <Pressable onPress={clearTicks} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear all ticks">
              <Text style={styles.clear}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
        <ProgressBar value={items.length ? (boughtCount / items.length) * 100 : 0} height={6} />
      </View>
    </>
  );
  const doneBlock = (
    <>
      {allDone ? (
        <View style={styles.done} testID="shopping-done">
          <MascotSays
            mood="grocery"
            text="Shopping done!"
            sub="Everything is in the basket. Your first meal is waiting."
            size={60}
            tone="teal"
            style={{ marginBottom: -space.md }}
          />
          <PrimaryButton title="Start cooking" onPress={() => tab('week')} compact />
        </View>
      ) : null}
    </>
  );
  const receiptBlock = (
    <>
      {/* The receipt */}
      <View style={styles.receiptWrap}>
        <ReceiptEdge />
        <View style={styles.receipt}>
          {sections.map((section, si) => {
            const shown = hideBought ? section.items.filter((i) => !bought[i.ingredient_id]) : section.items;
            if (shown.length === 0) return null;
            return (
              <View key={section.name} style={[styles.section, si > 0 && styles.sectionRule]}>
                <View style={styles.sectionArt}>
                  <IngredientArt id={SECTION_ART[section.name] ?? section.name} section={section.name} size={44} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionName}>{section.name}</Text>
                    <Text style={styles.sectionTotal}>{section.subtotal > 0 ? rupees(section.subtotal) : ''}</Text>
                  </View>
                  {shown.map((raw) => {
                    const item = raw as ListItem;
                    const done = !!bought[item.ingredient_id];
                    return (
                      <Pressable
                        key={item.ingredient_id}
                        onPress={() => toggleBought(item.ingredient_id)}
                        style={styles.itemRow}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: done }}
                        accessibilityLabel={`${item.name}${item.qty_to_buy_g > 0 ? `, ${gramsWeight(item.qty_to_buy_g)}` : ''}${item.unpriced ? '' : `, ${rupees(item.cost_inr)}`}${item.own_price ? ', at your price' : ''}`}
                        testID={`item-${item.ingredient_id}`}
                      >
                        <TickBox
                          checked={done}
                          onPress={() => toggleBought(item.ingredient_id)}
                          label={`Bought ${item.name}`}
                          size={18}
                        />
                        <Text style={[styles.itemName, done && styles.itemDone]} numberOfLines={1}>
                          {item.name}{' '}
                          {item.qty_to_buy_g > 0 ? (
                            <Text style={styles.itemQty}>— {gramsWeight(item.qty_to_buy_g)}</Text>
                          ) : null}
                        </Text>
                        {item.own_price ? (
                          <View style={styles.ownTag}>
                            <Text style={styles.ownTagText}>your price</Text>
                          </View>
                        ) : null}
                        <Text style={[styles.itemCost, done && styles.costDone]}>
                          {item.unpriced ? '' : rupees(item.cost_inr)}
                        </Text>
                        {item.extra ? (
                          <IconButton
                            onPress={() => removeExtras([item.name])}
                            label={`Remove ${item.name}`}
                            size={30}
                            testID={`remove-${item.ingredient_id}`}
                          >
                            <X size={14} color={colors.inkFaint} weight="bold" />
                          </IconButton>
                        ) : null}
                      </Pressable>
                    );
                  })}
                  {shown.some((i) => i.qty_from_pantry_g > 0) ? (
                    <Text style={styles.pantryNote}>Some of this is already in your pantry, so you buy less.</Text>
                  ) : null}
                </View>
              </View>
            );
          })}

          {hideBought && boughtCount === items.length ? (
            <Text style={styles.allHidden}>Everything is ticked off.</Text>
          ) : null}

          {/* Total */}
          <BrushLabel color={colors.amberSoft} variant={2} style={styles.totalBand}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>
                Total <Text style={styles.totalLabelSoft}>(estimated)</Text>
              </Text>
              <Text style={styles.totalValue} testID="grocery-total">
                {rupees(total)}
              </Text>
            </View>
            <Sparkle size={20} style={{ position: 'absolute', right: -4, top: -10 }} />
          </BrushLabel>
        </View>
      </View>
    </>
  );
  const staplesBlock = (
    <>
      {plan && plan.budget.leftover_staples_inr > 0 ? (
        <Text style={styles.staples}>
          {rupees(plan.budget.leftover_staples_inr)} of this shop stays in your cupboard as staples for next week.
        </Text>
      ) : null}
    </>
  );
  const addRowNode = (
    <AddRow value={adding} onChange={setAdding} onAdd={() => void addItems(adding)} busy={addBusy} voice={voice} />
  );
  const actions = (
    <View style={styles.footer}>
      <SecondaryButton
        title="Share list"
        onPress={() => void share()}
        loading={sharing}
        icon={<ShoppingCart size={19} color={colors.tealDark} weight="bold" />}
        style={{ flex: 1 }}
        testID="share-list"
      />
      <TextLink
        title={hideBought ? 'Show all' : 'Hide bought'}
        onPress={() => setHideBought((v) => !v)}
        disabled={boughtCount === 0 && !hideBought}
        icon={
          hideBought ? (
            <Eye size={18} color={colors.ink} weight="bold" />
          ) : (
            <EyeSlash size={18} color={colors.ink} weight="bold" />
          )
        }
        style={{ flex: 1 }}
      />
    </View>
  );

  return (
    <Screen
      testID="screen-grocery"
      wide
      decor={split ? undefined : <Sprig size={72} rotate="160deg" style={styles.sprig} />}
      footer={split ? undefined : actions}
    >
      <TopBar
        right={
          <View style={{ flexDirection: 'row', marginRight: -8 }}>
            <IconButton onPress={whatsapp} label="Send on WhatsApp" testID="whatsapp">
              <WhatsappLogo size={22} color={colors.tealDark} weight="bold" />
            </IconButton>
            <IconButton onPress={() => void share()} label="Share list">
              <Export size={22} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
        }
      />
      <Title
        sub={
          plan
            ? `Everything you need for this ${plan.input.duration_days === 7 ? "week's" : `${plan.input.duration_days}-day`} plan.`
            : 'Items you added yourself.'
        }
        style={split ? undefined : { paddingLeft: 28 }}
      >
        Grocery List
      </Title>

      {split ? (
        <Columns
          aside={
            <View style={styles.panel}>
              {addRowNode}
              {segmentBlock}
              {progressBlock}
              {doneBlock}
              <View style={styles.panelActions}>{actions}</View>
              {staplesBlock}
            </View>
          }
        >
          {receiptBlock}
        </Columns>
      ) : (
        <>
          {segmentBlock}
          {addRowNode}
          {progressBlock}
          {doneBlock}
          {receiptBlock}
          {staplesBlock}
        </>
      )}
    </Screen>
  );
}

/** "Add an item" — typed, or said out loud. */
function AddRow({
  value,
  onChange,
  onAdd,
  busy,
  voice,
}: {
  value: string;
  onChange: (t: string) => void;
  onAdd: () => void;
  busy: boolean;
  voice: { supported: boolean; listening: boolean; partial: string; start: () => void; stop: () => void };
}) {
  return (
    <View style={styles.addRow}>
      <TextInput
        value={voice.listening && voice.partial ? voice.partial : value}
        onChangeText={onChange}
        onSubmitEditing={onAdd}
        placeholder={voice.listening ? 'Listening… say what to add' : 'Add an item, e.g. 2 kg sugar'}
        placeholderTextColor={colors.inkFaint}
        accessibilityLabel="Add an item to the list"
        returnKeyType="done"
        editable={!busy}
        maxLength={300}
        style={styles.addInput}
        testID="grocery-add-input"
      />
      {voice.supported ? (
        <Tap
          onPress={voice.listening ? voice.stop : voice.start}
          accessibilityLabel={voice.listening ? 'Stop listening' : 'Add by voice'}
          scaleTo={0.85}
          style={[styles.addIcon, voice.listening && { backgroundColor: colors.redSoft }]}
          testID="grocery-add-mic"
        >
          <Microphone
            size={18}
            color={voice.listening ? colors.red : colors.ink}
            weight={voice.listening ? 'fill' : 'bold'}
          />
        </Tap>
      ) : null}
      <Tap
        onPress={onAdd}
        disabled={busy || !value.trim()}
        accessibilityLabel="Add to list"
        scaleTo={0.85}
        style={[styles.addBtn, (busy || !value.trim()) && { opacity: 0.4 }]}
        testID="grocery-add"
      >
        <Plus size={18} color={colors.white} weight="bold" />
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingLeft: space.lg,
    paddingRight: 5,
    minHeight: 48,
    marginBottom: space.md,
  },
  addInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.body,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 10,
    ...WEB_INPUT_RESET,
  },
  addIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sprig: { position: 'absolute', left: -14, top: 52, zIndex: 0 },
  progress: { marginBottom: space.md, gap: 6 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressText: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.tealDark },
  clear: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.inkSoft, textDecorationLine: 'underline' },

  receiptWrap: { ...shadow.soft },
  receipt: {
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    paddingBottom: space.lg,
    paddingTop: 2,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
  },

  section: { flexDirection: 'row', gap: space.sm, paddingVertical: space.md },
  sectionRule: { borderTopWidth: 1.4, borderStyle: 'dashed', borderTopColor: colors.line },
  sectionArt: { width: 46, alignItems: 'center', paddingTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
  sectionName: { fontFamily: font.displayBold, fontSize: 16.5, color: colors.ink },
  sectionTotal: { ...type.moneySm, fontSize: 17, color: colors.tealDark },

  itemRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 34 },
  itemName: { flex: 1, fontFamily: font.bodyMedium, fontSize: 14.5, color: colors.ink },
  itemQty: { fontFamily: font.body, color: colors.inkSoft },
  itemDone: { color: colors.inkFaint },
  itemCost: { ...type.moneySm, fontSize: 14 },
  ownTag: {
    backgroundColor: colors.tealMist,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginRight: 6,
  },
  ownTagText: { fontFamily: font.bodyBold, fontSize: 11, color: colors.tealDark },
  costDone: { textDecorationLine: 'line-through', color: colors.inkFaint },
  pantryNote: { ...type.caption, marginTop: 2 },
  allHidden: { ...type.small, textAlign: 'center', paddingVertical: space.lg },

  totalBand: { alignSelf: 'stretch', marginTop: space.sm, paddingVertical: 14, paddingHorizontal: 18 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontFamily: font.displayBold, fontSize: 18, color: colors.ink },
  totalLabelSoft: { fontFamily: font.body, fontSize: 15, color: colors.inkSoft },
  totalValue: { ...type.money, fontSize: 28 },

  staples: { ...type.small, marginTop: space.lg },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  panel: { backgroundColor: colors.paperWarm, borderRadius: radius.lg, padding: space.lg },
  panelActions: { marginTop: space.xs },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.paperDeep,
    borderRadius: radius.pill,
    padding: 3,
    marginBottom: space.md,
    alignSelf: 'flex-start',
  },
  segmentItem: { paddingHorizontal: space.lg, minHeight: 36, justifyContent: 'center', borderRadius: radius.pill },
  segmentOn: { backgroundColor: colors.white, ...shadow.soft },
  segmentText: { fontFamily: font.bodySemi, fontSize: 14, color: colors.inkSoft },
  segmentTextOn: { color: colors.ink, fontFamily: font.bodyBold },
  done: {
    backgroundColor: colors.tealMist,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
    marginBottom: space.md,
  },
});
