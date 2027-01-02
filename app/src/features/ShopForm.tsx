import { zodResolver } from "@hookform/resolvers/zod";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { ApiError } from "../api/client";
import { merchants, PickedImage } from "../api/endpoints";
import type { Merchant } from "../api/types";
import { GOVERNORATES } from "../lib/governorates";
import { useAuth } from "../state/auth";
import { useLang } from "../state/settings";
import { colors, radius, shadow } from "../theme";
import { Icon } from "../ui/Icon";
import { Button, TextField } from "../ui/kit";
import { v2 } from "../theme/v2";
import { useKeyboardLift } from "./chat/ui";
import { Line, useBottomSpace } from "../ui/layout";
import { Txt } from "../ui/Txt";

const schema = z.object({
  hasShop: z.boolean(),
  shopNameAr: z.string().trim().optional(),
  contactName: z.string().trim().min(2),
  governorate: z.string().min(1),
  area: z.string().trim().min(2),
  commercialRegistryNumber: z.string().trim().optional(),
  taxCardNumber: z.string().trim().optional(),
}).superRefine((v, ctx) => {
  if (v.hasShop && (v.shopNameAr ?? "").length < 2) ctx.addIssue({ code: "custom", path: ["shopNameAr"], message: "required" });
  if (v.hasShop && !(v.commercialRegistryNumber ?? "").length) ctx.addIssue({ code: "custom", path: ["commercialRegistryNumber"], message: "required" });
});
type Form = z.infer<typeof schema>;

/**
 * Screens 15 and 15b (and editing from 16): one form, two modes.
 * - With a shop: shop name, registry number and registry photo.
 * - Without a shop: the merchant's own name is what others see, verified with a national ID photo.
 *   (The backend shows the person's name when there is no shop name.)
 */
export function ShopForm({ existing, onDone }: { existing?: Merchant; onDone: () => void }) {
  const bottom = useBottomSpace(16);
  const lift = useKeyboardLift();
  const { t } = useTranslation();
  const lang = useLang();
  const [docImg, setDocImg] = useState<PickedImage | null>(null);
  const [logoImg, setLogoImg] = useState<PickedImage | null>(null);
  const [govOpen, setGovOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { control, handleSubmit, setValue, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      hasShop: existing ? existing.hasShop : true,
      shopNameAr: existing?.shopNameAr ?? "",
      contactName: existing?.contactName ?? "",
      governorate: existing?.governorate ?? "",
      area: existing?.area ?? "",
      commercialRegistryNumber: existing?.commercialRegistryNumber ?? "",
      taxCardNumber: existing?.taxCardNumber ?? "",
    },
  });
  const hasShop = useWatch({ control, name: "hasShop" });
  const governorate = useWatch({ control, name: "governorate" });
  const existingDoc = hasShop ? existing?.files.registryPhoto : existing?.files.nationalIdPhoto;

  async function pick(set: (i: PickedImage) => void, camera = false) {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8 };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    set({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", width: a.width, height: a.height });
  }

  const submit = handleSubmit(async (v) => {
    if (!docImg && !existingDoc) return setError(t("register.needPhoto"));
    setBusy(true);
    setError(null);
    const body = {
      contactName: v.contactName,
      shopNameAr: v.hasShop ? v.shopNameAr || null : null,
      commercialRegistryNumber: v.hasShop ? v.commercialRegistryNumber || null : null,
      taxCardNumber: v.hasShop ? null : v.taxCardNumber || null,
      governorate: v.governorate,
      area: v.area,
    };
    try {
      if (existing) await merchants.update(body);
      else {
        try {
          await merchants.apply(body);
        } catch (e) {
          // A previous attempt created the profile but an upload failed: update it instead.
          if (e instanceof ApiError && e.code === "MERCHANT_PROFILE_EXISTS") await merchants.update(body);
          else throw e;
        }
      }
      if (docImg) await merchants.upload(v.hasShop ? "registry-photo" : "national-id", docImg);
      if (logoImg && v.hasShop) await merchants.upload("logo", logoImg);
      await useAuth.getState().refreshMerchant();
      onDone();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 0 ? t("common.network") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  });

  const req = (k: keyof Form) => (errors[k] ? t("register.required") : undefined);

  return (
    <View style={{ flex: 1, paddingBottom: lift }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Txt v="title-lg">{hasShop ? t("register.title") : t("register.titleNoShop")}</Txt>
        <Txt v="body-sm" color="ink-muted" style={{ marginTop: -8 }}>{t("register.sub")}</Txt>

        {/*: the two ways in as two cards side by side, the chosen one outlined in green. */}
        <Line gap={10}>
          {([["shop", "store", t("register.hasShop")], ["noshop", "user", t("register.noShop")]] as const).map(([key, icon, label]) => {
            const on = (key === "shop") === hasShop;
            return (
              <Pressable key={key} onPress={() => setValue("hasShop", key === "shop")} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 76, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? v2.color.primary : v2.color.border, backgroundColor: on ? v2.color.primarySoft : v2.color.card, padding: 12, gap: 6, justifyContent: "center" }}>
                <Icon name={icon} size={20} tint={on ? v2.color.primary : v2.color.muted} />
                <Txt v="label" weight={on ? 600 : 500} style={{ color: on ? v2.color.primary : v2.color.ink }}>{label}</Txt>
              </Pressable>
            );
          })}
        </Line>

        {hasShop ? (
          <Controller control={control} name="shopNameAr" render={({ field }) => (
            <TextField label={t("register.shopName")} value={field.value} onChangeText={field.onChange} error={req("shopNameAr")} />
          )} />
        ) : null}
        <Controller control={control} name="contactName" render={({ field }) => (
          <TextField label={hasShop ? t("register.owner") : t("register.fullName")} value={field.value} onChangeText={field.onChange} error={req("contactName")} />
        )} />

        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt v="label">{t("register.governorate")}</Txt>
            <Pressable onPress={() => setGovOpen(true)} style={{ height: 48, borderRadius: radius.md, borderWidth: errors.governorate ? 2 : 1, borderColor: errors.governorate ? colors.danger : colors["border-strong"], paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface }}>
              <Txt v="body" color={governorate ? "ink" : "ink-subtle"}>{GOVERNORATES.find((g) => g.ar === governorate)?.[lang] ?? "—"}</Txt>
              <Icon name="chevron-down" size={18} color="ink-muted" />
            </Pressable>
          </View>
          <View style={{ flex: 1 }}>
            <Controller control={control} name="area" render={({ field }) => (
              <TextField label={t("register.area")} value={field.value} onChangeText={field.onChange} error={req("area")} />
            )} />
          </View>
        </View>

        {hasShop ? (
          <Controller control={control} name="commercialRegistryNumber" render={({ field }) => (
            <TextField label={t("register.registryNo")} value={field.value} onChangeText={field.onChange} keyboardType="number-pad" ltr error={req("commercialRegistryNumber")} />
          )} />
        ) : null}

        <Upload
          label={hasShop ? t("register.registryPhoto") : t("register.idPhoto")}
          picked={docImg}
          already={!!existingDoc}
          onPick={(cam) => pick(setDocImg, cam)}
        />

        {hasShop ? (
          <Upload label={t("register.logo")} hint={t("common.optional")} picked={logoImg} already={!!existing?.files.logo} onPick={(cam) => pick(setLogoImg, cam)} />
        ) : (
          <Controller control={control} name="taxCardNumber" render={({ field }) => (
            <TextField label={t("register.taxNo")} hint={t("common.optional")} value={field.value} onChangeText={field.onChange} keyboardType="number-pad" ltr />
          )} />
        )}

        <View style={{ flexDirection: "row", gap: 6, backgroundColor: colors["surface-page"], borderRadius: radius.md, padding: 12 }}>
          <Icon name="lock" size={16} color="ink-muted" />
          <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{hasShop ? t("register.note") : t("register.noteNoShop")}</Txt>
        </View>
        {error ? <Txt v="body-sm" color="danger">{error}</Txt> : null}
      </ScrollView>

      <View style={{ backgroundColor: colors.surface, padding: 16, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: colors.border, ...shadow.sheet }}>
        <Button label={t("register.send")} onPress={submit} loading={busy} full />
      </View>

      <Modal visible={govOpen} transparent animationType="slide" onRequestClose={() => setGovOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setGovOpen(false)} />
        <View style={{ maxHeight: "60%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingTop: 8, paddingBottom: bottom, direction: lang === "ar" ? "rtl" : "ltr" }}>
          <ScrollView>
            {GOVERNORATES.map((g) => (
              <Pressable key={g.ar} onPress={() => { setValue("governorate", g.ar, { shouldValidate: true }); setGovOpen(false); }} style={{ paddingHorizontal: 20, height: 48, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Txt v="body" weight={governorate === g.ar ? 600 : 400} color={governorate === g.ar ? "primary" : "ink"}>{g[lang]}</Txt>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function Upload({ label, hint, picked, already, onPick }: { label: string; hint?: string; picked: PickedImage | null; already: boolean; onPick: (camera: boolean) => void }) {
  const { t } = useTranslation();
  const done = picked || already;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt v="label">{label}</Txt>
        {hint ? <Txt v="caption" color="ink-muted">{hint}</Txt> : null}
      </View>
      {done ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors["border-strong"] }}>
          <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: colors["surface-sunken"], alignItems: "center", justifyContent: "center" }}>
            <Icon name="file" color="ink-muted" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="label" weight={600} ltr numberOfLines={1}>{picked?.name ?? "✓"}</Txt>
            <Txt v="caption" color="success">{t("register.uploaded")}</Txt>
          </View>
          <Pressable onPress={() => onPick(false)}><Txt v="label" weight={600} color="primary">{t("register.change")}</Txt></Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <UploadBox icon="image" label={t("register.pick")} onPress={() => onPick(false)} />
          <UploadBox icon="camera" label={t("register.camera")} onPress={() => onPick(true)} />
        </View>
      )}
    </View>
  );
}

function UploadBox({ icon, label, onPress }: { icon: "image" | "camera"; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, height: 56, borderRadius: radius.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors["border-strong"], flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Icon name={icon} size={18} color="primary" />
      <Txt v="label" weight={600} color="primary">{label}</Txt>
    </Pressable>
  );
}
