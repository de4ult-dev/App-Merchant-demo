import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { back, replace } from "../../lib/nav";
import { useEffect, useRef, useState, type ElementRef } from "react";
import { Keyboard, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "../../api/client";
import { market, phoneModels, prices } from "../../api/endpoints";
import type { Condition, PhoneModel, PostType } from "../../api/types";
import { colourName } from "../../lib/colours";
import { money } from "../../lib/format";
import { useLang } from "../../state/settings";

import { fontFamily } from "../../theme/type";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { TextField } from "../../ui/kit";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";

/** New post sheet over the room. With ?edit=<id> it edits one of my posts. */
export default function NewPost() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // The keyboard, in JS: this build has no resize of its own, so the sheet lifts by the height the
  // keyboard reports. When the native resize does arrive, the window is already shorter and the
  // lift shrinks to nothing, so the two never add up.
  const { height: winH } = useWindowDimensions();
  const [kb, setKb] = useState(0);
  const tallest = useRef(winH);
  if (winH > tallest.current) tallest.current = winH;
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (ev) => setKb(ev.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const shrunk = Math.max(0, tallest.current - winH);
  const lift = kb > 0 ? Math.max(0, kb - shrunk) : 0;
  const cap = kb > 0 ? Math.max(240, winH - lift - insets.top - 8) : Math.round(winH * 0.92);
  // The scroll body brings the focused field into view.
  const body = useRef<ElementRef<typeof ScrollView>>(null);
  const yOf = useRef<Record<string, number>>({});
  const reveal = (key: string) => {
    const y = yOf.current[key];
    if (y === undefined) return;
    setTimeout(() => body.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), 320);
  };
  const lang = useLang();
  const rtl = lang === "ar";
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ type?: PostType; edit?: string; q?: string }>();
  const editing = useQuery({ queryKey: ["market", "post", params.edit], queryFn: () => market.get(params.edit!), enabled: !!params.edit });
  const e = editing.data?.post;

  const [type, setType] = useState<PostType>(params.type === "wanted" ? "wanted" : "sale");
  const [search, setSearch] = useState(params.q ?? "");
  const [picking, setPicking] = useState(!!params.q);
  const field = useRef<ElementRef<typeof TextInput>>(null);
  const [model, setModel] = useState<PhoneModel | null>(null);
  const [storage, setStorage] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [condition, setCondition] = useState<Condition>("new");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  // A posted offer is posted once. The sheet stays mounted until the screen behind it draws, so
  // the button is held shut from the moment the request succeeds, not only while it is in flight.
  const [posted, setPosted] = useState(false);
  const [seeded, setSeeded] = useState(false);

  if (e && !seeded) {
    setSeeded(true);
    setType(e.type);
    setStorage(e.storage);
    setColour(e.colour);
    setCondition(e.condition ?? "new");
    setQty(e.quantity);
    setPrice(e.price ? money(e.price) : "");
    setNotes(e.notes ?? "");
  }

  const results = useQuery({
    queryKey: ["phone-models", "search", search],
    queryFn: () => phoneModels.all(search.trim() || undefined),
    enabled: picking,
    // The last list stays while the next one loads, so it does not blink on every letter.
    placeholderData: keepPreviousData,
  });
  const found = results.data ?? [];
  const named = e ? `${e.brand} ${e.model}` : model ? `${model.brand} ${model.model}` : "";
  const stopPicking = () => { setPicking(false); field.current?.blur(); };
  const pick = (m: PhoneModel) => {
    setModel(m);
    setColour(m.colours[0] ?? null);
    setStorage(null);
    stopPicking();
  };
  const today = useQuery({ queryKey: ["prices", "model", model?.id], queryFn: () => prices.forModel(model!.id), enabled: !!model });
  const todayPrice = (e ? e.todayPrice : today.data?.lowestSellingPrice) ?? null;

  const save = useMutation({
    mutationFn: async () => {
      // Left empty, the price is to be agreed.
      const p = Number(price.replace(/[^\d]/g, "")) || null;
      if (e) {
        return market.update(e.id, { price: p, quantity: qty, condition, colour: colour ?? undefined, notes: notes || undefined });
      }
      return market.create({
        type, phoneModelId: model!.id, brand: model!.brand, model: model!.model,
        storage: storage ?? undefined, colour: colour ?? undefined, condition, quantity: qty, price: p, notes: notes || undefined,
      });
    },
    onSuccess: () => {
      setPosted(true);
      qc.invalidateQueries({ queryKey: ["market"] });
      // Leave on a screen that shows the offer: back to whatever the sheet was opened over (the
      // room, the market, my offers), and to my offers when it was opened straight from a link.
      if (router.canGoBack()) back(); else replace("/my-offers");
    },
    onError: (err) => setError(err instanceof ApiError && err.status === 0 ? t("common.network") : (err as Error).message),
  });

  const valid = !!(e || model);
  const storages = model ? model.specs.storageOptionsGb.map((s) => (model.specs.ramGb ? `${model.specs.ramGb}/${s}` : `${s}GB`)) : [];

  const label = (s: string) => <Txt v="label" weight={600} style={{ color: v2.color.muted, fontSize: 13 }}>{s}</Txt>;

  const chip = (key: string, text: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{
        height: 40, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center",
        backgroundColor: on ? v2.color.primary : v2.color.card,
        borderWidth: on ? 0 : 1.5, borderColor: on ? v2.color.primary : v2.color.border,
      }}
    >
      <Txt v="label" weight={on ? 700 : 500} style={{ color: on ? v2.color.card : v2.color.ink, fontSize: 14 }}>{text}</Txt>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", paddingBottom: lift, backgroundColor: "rgba(0,0,0,0.62)" }}>
      <Pressable onPress={back} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 120 }} accessibilityLabel={t("common.cancel")} />
      <View style={{ backgroundColor: v2.color.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: cap, overflow: "hidden" }}>
        {/* The head keeps its own surface: the body scrolls under it and nothing shows through. */}
        <View style={{ backgroundColor: v2.color.card, zIndex: 1, paddingBottom: 6 }}>
        <View style={{ alignItems: "center", paddingTop: 8 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: v2.color.border }} />
        </View>

        {/* the close at the far end, the title at the reading edge */}
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 12 }}>
          {(rtl
            ? [
                <Pressable key="x" onPress={back} accessibilityRole="button" accessibilityLabel={t("common.close")} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: v2.color.sunken }}>
                  <Icon name="x" size={18} tint={v2.color.ink} />
                </Pressable>,
                <View key="s" style={{ flex: 1 }} />,
                <Txt key="title" v="title" weight={700} style={{ color: v2.color.ink, fontSize: 19 }}>{e ? t("newPost.titleEdit") : t("newPost.sheetTitle")}</Txt>,
              ]
            : [
                <Txt key="title" v="title" weight={700} style={{ color: v2.color.ink, fontSize: 19 }}>{e ? t("newPost.titleEdit") : t("newPost.sheetTitle")}</Txt>,
                <View key="s" style={{ flex: 1 }} />,
                <Pressable key="x" onPress={back} accessibilityRole="button" accessibilityLabel={t("common.close")} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: v2.color.sunken }}>
                  <Icon name="x" size={18} tint={v2.color.ink} />
                </Pressable>,
              ])}
        </View>
        </View>

          <ScrollView ref={body} style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            {/* بيع / شرا: the two halves of one control, the active one raised */}
            {!e ? (
              <View style={{ direction: "ltr", flexDirection: "row", backgroundColor: v2.color.sunken, borderRadius: 14, padding: 4 }}>
                {(rtl
                  ? ([["wanted", t("newPost.buy")], ["sale", t("newPost.sell")]] as [PostType, string][])
                  : ([["sale", t("newPost.sell")], ["wanted", t("newPost.buy")]] as [PostType, string][])
                ).map(([v, text]) => {
                  const on = type === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => setType(v)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={{ flex: 1, height: 44, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: on ? v2.color.card : "transparent" }}
                    >
                      <Txt v="label" weight={on ? 700 : 500} style={{ color: on ? v2.color.ink : v2.color.muted, fontSize: 15 }}>{text}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* الموديل: a field with today's price under it */}
            <View style={{ gap: 6 }} onLayout={(ev) => { yOf.current.model = ev.nativeEvent.layout.y; }}>
              {label(t("newPost.model"))}
              {/* One field: it shows the phone, and becomes the search while he picks. */}
              <Line gap={10} style={{ height: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: picking || named ? v2.color.primary : v2.color.border, backgroundColor: v2.color.card }}>
                <Icon name={picking ? "search" : "mobile"} size={18} tint={v2.color.muted} />
                <TextInput
                  ref={field}
                  value={picking ? search : named}
                  onChangeText={setSearch}
                  editable={!e}
                  onFocus={() => { if (!picking) { setSearch(""); setPicking(true); } reveal("model"); }}
                  placeholder={t(picking ? "search.ph" : "newPost.pickPhone")}
                  placeholderTextColor={v2.color.subtle}
                  accessibilityLabel={t("newPost.model")}
                  autoCorrect={false}
                  keyboardAppearance="dark"
                  style={[
                    { flex: 1, minWidth: 0, height: 48, paddingVertical: 0, fontFamily: fontFamily[picking ? 400 : 700], fontSize: 16, color: v2.color.ink, textAlign: rtl ? "right" : "left" },
                    Platform.OS === "web" && ({ outlineStyle: "none" } as object),
                  ]}
                />
                {e ? null : (
                  <Pressable onPress={() => (picking ? stopPicking() : field.current?.focus())} hitSlop={12} accessibilityRole="button" accessibilityLabel={t(picking ? "common.close" : "newPost.pickPhone")}>
                    <Icon name={picking ? "x" : "chevron-down"} size={18} tint={v2.color.muted} />
                  </Pressable>
                )}
              </Line>
              {picking ? (
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 264, borderRadius: 14, backgroundColor: v2.color.sunken }}>
                  {found.map((m, i) => (
                    <Pressable key={m.id} onPress={() => pick(m)} accessibilityRole="button">
                      <Line gap={10} style={{ paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: v2.color.border }}>
                        <View style={{ flex: 1, alignItems: "flex-start" }}>
                          <Txt v="body" ltr style={{ color: v2.color.ink }}>{`${m.brand} ${m.model}`}</Txt>
                          {m.specs.storageOptionsGb.length ? (
                            <Txt v="caption" ltr style={{ color: v2.color.muted }}>{m.specs.storageOptionsGb.map((g) => `${g}GB`).join(" / ")}</Txt>
                          ) : null}
                        </View>
                        {model?.id === m.id ? <Icon name="check" size={18} tint={v2.color.primary} /> : null}
                      </Line>
                    </Pressable>
                  ))}
                  {found.length ? null : (
                    <Txt v="body-sm" align="center" style={{ color: v2.color.muted, padding: 16 }}>
                      {results.isPending ? "…" : t(results.isError ? "common.network" : "search.none")}
                    </Txt>
                  )}
                </ScrollView>
              ) : null}
            </View>

            {model?.colours.length ? (
              <View style={{ gap: 8 }}>
                {label(t("newPost.colour"))}
                <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: rtl ? "flex-end" : "flex-start" }}>
                  {(rtl ? [...model.colours].reverse() : model.colours).map((c) => chip(c, colourName(c, lang), colour === c, () => setColour(c)))}
                </View>
              </View>
            ) : null}

            {storages.length && !e ? (
              <View style={{ gap: 8 }}>
                {label(t("newPost.storage"))}
                <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: rtl ? "flex-end" : "flex-start" }}>
                  {(rtl ? [...storages].reverse() : storages).map((s) => chip(s, s, storage === s, () => setStorage(s)))}
                </View>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              {label(t("newPost.condition"))}
              <View style={{ direction: "ltr", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: rtl ? "flex-end" : "flex-start" }}>
                {(rtl
                  ? ([["new", t("condition.new")], ["used", t("condition.used")]] as [Condition, string][])
                  : ([["used", t("condition.used")], ["new", t("condition.new")]] as [Condition, string][])
                ).map(([c, text]) => chip(c, text, condition === c, () => setCondition(c)))}
              </View>
            </View>

            {/* Quantity stepper and unit price on one row */}
            <View style={{ direction: "ltr", flexDirection: "row", alignItems: "flex-end", gap: 12 }} onLayout={(ev) => { yOf.current.price = ev.nativeEvent.layout.y; }}>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ alignItems: rtl ? "flex-end" : "flex-start" }}>{label(t("newPost.quantity"))}</View>
                <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: v2.color.border, backgroundColor: v2.color.card, paddingHorizontal: 4 }}>
                  <Pressable onPress={() => setQty((n) => Math.min(999, n + 1))} accessibilityLabel="+" style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                    <Icon name="plus" size={20} tint={v2.color.ink} />
                  </Pressable>
                  <Txt v="label" weight={700} ltr align="center" style={{ flex: 1, color: v2.color.ink, fontSize: 16 }}>{String(qty)}</Txt>
                  <Pressable onPress={() => setQty((n) => Math.max(1, n - 1))} accessibilityLabel="-" style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                    <Icon name="minus" size={20} tint={v2.color.ink} />
                  </Pressable>
                </View>
              </View>
              <View style={{ flex: 1.2, gap: 6 }}>
                <View style={{ alignItems: rtl ? "flex-end" : "flex-start" }}>{label(type === "sale" ? t("newPost.price") : t("newPost.priceWanted"))}</View>
                <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 6, height: 52, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1.5, borderColor: v2.color.accent, backgroundColor: v2.color.card }}>
                  <Txt v="caption" weight={700} style={{ color: v2.color.ink, fontSize: 13 }}>{t("common.currency")}</Txt>
                  <TextInput
                    value={price}
                    onChangeText={(v) => {
                      // Shown with separators (18,200); only digits are stored.
                      const digits = v.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
                      setPrice(digits ? money(Number(digits)) : "");
                    }}
                    onFocus={() => { setPicking(false); reveal("price"); }}
                    keyboardType="number-pad"
                    placeholder={t("common.optional")}
                    placeholderTextColor={v2.color.subtle}
                    style={[{ flex: 1, height: 48, paddingHorizontal: 2, fontFamily: fontFamily[700], fontSize: 18, color: v2.color.ink, textAlign: "left", writingDirection: "ltr" }, Platform.OS === "web" && ({ outlineStyle: "none" } as object)]}
                  />
                </View>
              </View>
            </View>

            <Txt v="caption" style={{ color: v2.color.muted, fontSize: 12.5, marginTop: -6, textAlign: rtl ? "right" : "left" }}>
              {[t("newPost.priceHint"), todayPrice !== null ? t("newPost.todayHint", { p: money(todayPrice) }) : null].filter(Boolean).join(" · ")}
            </Txt>

            <View onLayout={(ev) => { yOf.current.notes = ev.nativeEvent.layout.y; }}>
              <TextField label={t("newPost.notes")} hint={t("common.optional")} value={notes} onChangeText={setNotes} placeholder={t("newPost.notesPh")} onFocus={() => { setPicking(false); reveal("notes"); }} />
            </View>
            {error ? <Txt v="body-sm" style={{ color: v2.color.danger }}>{error}</Txt> : null}
          </ScrollView>

          <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: v2.color.border, backgroundColor: v2.color.card }}>
            <Pressable
              onPress={() => { setTouched(true); if (valid && !posted) save.mutate(); }}
              disabled={save.isPending || posted}
              accessibilityRole="button"
              accessibilityLabel={e ? t("newPost.save") : t("newPost.publishToday")}
              style={{ direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, borderRadius: 14, backgroundColor: v2.color.accent, opacity: save.isPending || posted ? 0.6 : 1 }}
            >
              <Icon name="plus" size={20} tint={v2.color.onAccent} />
              <Txt v="label" weight={700} style={{ color: v2.color.onAccent, fontSize: 16 }}>
                {e ? t("newPost.save") : t("newPost.publishToday")}
              </Txt>
            </Pressable>
            {touched && !valid ? <Txt v="caption" style={{ color: v2.color.danger, marginTop: 6, textAlign: "center" }}>{t("newPost.required")}</Txt> : null}
          </View>
      </View>
    </View>
  );
}
