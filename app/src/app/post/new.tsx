import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { back } from "../../lib/nav";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { market, phoneModels, prices } from "../../api/endpoints";
import type { Condition, PhoneModel, PostType } from "../../api/types";
import { colourHex, colourName } from "../../lib/colours";
import { ltr, money } from "../../lib/format";
import { useLang } from "../../state/settings";
import { colors, radius, shadow } from "../../theme";
import { Icon } from "../../ui/Icon";
import { AppBar, Button, Chip, Screen, Segmented, TextField } from "../../ui/kit";
import { Stepper } from "../../ui/Stepper";
import { Txt } from "../../ui/Txt";

/**
 * Screen 05 · New post (sell offer or request). Opened from the attach sheet (21), "Post" on 20,
 * and "Ask in the market" on search (17). With ?edit=<id> it edits one of my posts (price, quantity…).
 */
export default function NewPost() {
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ type?: PostType; edit?: string; q?: string }>();
  const editing = useQuery({ queryKey: ["market", "post", params.edit], queryFn: () => market.get(params.edit!), enabled: !!params.edit });
  const e = editing.data?.post;

  const [type, setType] = useState<PostType>(params.type === "wanted" ? "wanted" : "sale");
  const [search, setSearch] = useState(params.q ?? "");
  const [model, setModel] = useState<PhoneModel | null>(null);
  const [storage, setStorage] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [condition, setCondition] = useState<Condition>("new");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [seeded, setSeeded] = useState(false);

  // Editing: fill the form once the post arrives.
  if (e && !seeded) {
    setSeeded(true);
    setType(e.type);
    setStorage(e.storage);
    setColour(e.colour);
    setCondition(e.condition ?? "new");
    setQty(e.quantity);
    setPrice(String(e.price));
    setNotes(e.notes ?? "");
  }

  const results = useQuery({
    queryKey: ["phone-models", "search", search],
    queryFn: () => phoneModels.search({ q: search, limit: 8 }),
    enabled: !model && !e && search.trim().length > 0,
  });
  const today = useQuery({ queryKey: ["prices", "model", model?.id], queryFn: () => prices.forModel(model!.id), enabled: !!model });

  const save = useMutation({
    mutationFn: async () => {
      const p = Number(price.replace(/[^\d]/g, ""));
      if (e) {
        return market.update(e.id, { price: p, quantity: qty, condition, colour: colour ?? undefined, notes: notes || undefined });
      }
      return market.create({
        type, phoneModelId: model!.id, brand: model!.brand, model: model!.model,
        storage: storage ?? undefined, colour: colour ?? undefined, condition, quantity: qty, price: p, notes: notes || undefined,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["market"] });
      back();
    },
    onError: (err) => setError(err instanceof ApiError && err.status === 0 ? t("common.network") : (err as Error).message),
  });

  const priceOk = Number(price.replace(/[^\d]/g, "")) > 0;
  const valid = (e || model) && priceOk;
  const storages = model ? model.specs.storageOptionsGb.map((s) => (model.specs.ramGb ? `${model.specs.ramGb}/${s}` : `${s}GB`)) : [];

  return (
    <Screen bg="surface">
      <AppBar title={e ? t("newPost.titleEdit") : type === "sale" ? t("newPost.titleSale") : t("newPost.titleWanted")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          {!e ? (
            <Segmented<PostType> value={type} onChange={setType} options={[{ value: "sale", label: t("postType.sale") }, { value: "wanted", label: t("postType.wanted") }]} />
          ) : null}

          {/* Phone */}
          <View style={{ gap: 6 }}>
            <Txt v="label">{t("newPost.phone")}</Txt>
            {e || model ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors["border-strong"] }}>
                <Txt v="label" weight={600} ltr style={{ flex: 1 }}>{e ? `${e.brand} ${e.model}` : `${model!.brand} ${model!.model}`}</Txt>
                {!e ? <Pressable onPress={() => { setModel(null); setStorage(null); setColour(null); }}><Txt v="label" weight={600} color="primary">{t("register.change")}</Txt></Pressable> : null}
              </View>
            ) : (
              <>
                <TextField label="" value={search} onChangeText={setSearch} placeholder={t("search.ph")} autoFocus error={touched && !model ? t("newPost.required") : undefined} />
                {(results.data?.phoneModels ?? []).map((m) => (
                  <Pressable key={m.id} onPress={() => { setModel(m); setColour(m.colours[0] ?? null); }} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                    <Icon name="mobile" size={18} color="ink-muted" />
                    <View style={{ flex: 1 }}>
                      <Txt v="body" ltr>{`${m.brand} ${m.model}`}</Txt>
                      {/* The storages are what tells two rows apart when the name is the same. */}
                      {m.specs.storageOptionsGb.length ? (
                        <Txt v="caption" color="ink-muted" ltr>{m.specs.storageOptionsGb.map((g) => `${g}GB`).join(" / ")}</Txt>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </>
            )}
            {today.data?.lowestSellingPrice ? <Txt v="caption" color="ink-muted">{t("newPost.fromPrices", { p: money(today.data.lowestSellingPrice) })}</Txt> : null}
          </View>

          {storages.length && !e ? (
            <View style={{ gap: 6 }}>
              <Txt v="label">{t("newPost.storage")}</Txt>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {storages.map((s) => <Chip key={s} label={ltr(s)} on={storage === s} onPress={() => setStorage(s)} />)}
              </View>
            </View>
          ) : null}

          {model?.colours.length ? (
            <View style={{ gap: 6 }}>
              <Txt v="label">{t("newPost.colour")}: <Txt v="label" color="ink-muted">{colourName(colour, lang)}</Txt></Txt>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {model.colours.map((c) => (
                  <Pressable key={c} onPress={() => setColour(c)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: colour === c ? colors.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colourHex(c), borderWidth: 1, borderColor: colors.border }} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ gap: 6 }}>
            <Txt v="label">{t("newPost.condition")}</Txt>
            <Segmented<Condition> value={condition} onChange={setCondition} options={[{ value: "new", label: t("condition.new") }, { value: "used", label: t("condition.used") }]} />
          </View>

          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-end" }}>
            <View style={{ gap: 6 }}>
              <Txt v="label">{t("newPost.quantity")}</Txt>
              <Stepper value={qty} onChange={setQty} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label={type === "sale" ? t("newPost.price") : t("newPost.priceWanted")}
                value={price}
                onChangeText={(v) => setPrice(v.replace(/[^\d]/g, ""))}
                keyboardType="number-pad"
                ltr
                placeholder={t("common.currency")}
                error={touched && !priceOk ? t("newPost.required") : undefined}
              />
            </View>
          </View>

          <TextField label={t("newPost.notes")} hint={t("common.optional")} value={notes} onChangeText={setNotes} placeholder={t("newPost.notesPh")} />
          {error ? <Txt v="body-sm" color="danger">{error}</Txt> : null}
        </ScrollView>
        <View style={{ padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.sheet }}>
          <Button
            kind={type === "sale" && !e ? "accent" : "primary"}
            label={e ? t("newPost.save") : t("newPost.publish")}
            loading={save.isPending}
            onPress={() => { setTouched(true); if (valid) save.mutate(); }}
            full
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
