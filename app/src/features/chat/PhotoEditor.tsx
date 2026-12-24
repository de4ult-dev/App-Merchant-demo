import * as ImageManipulator from "expo-image-manipulator";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Modal, PanResponder, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Image as SvgImage, Path } from "react-native-svg";
import { useTranslation } from "react-i18next";

import type { PickedImage } from "../../api/endpoints";
import { colors, radius, shadow } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/** Three pen colours that stay visible on a photo: white, red, yellow. */
const PEN = ["#FFFFFF", "#FF3B30", "#FFD60A"];
const MIN_CROP = 64;
/** The four corners of the crop frame, and where each sits as a fraction of it. */
const CORNERS = [["nw", 0, 0], ["ne", 1, 0], ["sw", 0, 1], ["se", 1, 1]] as const;
/** What is outside the crop frame while it is being placed. */
const DIM = "rgba(0,0,0,0.55)";
const HANDLE = 28;

type Rect = { x: number; y: number; w: number; h: number };
type Stroke = { d: string; colour: string };

/**
 * The step between picking a photo and sending it: crop it, and write on it with a pen.
 *
 * Nothing here is a filter or a sticker. The crop runs through expo-image-manipulator and gives a
 * new file; the pen draws over that file as paths, and the paths are baked into the pixels with the
 * svg's own toDataURL (native and web both implement it), so what is uploaded is one flat image.
 */
export function PhotoEditor({ photo, onCancel, onDone }: { photo: PickedImage | null; onCancel: () => void; onDone: (photo: PickedImage) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const [working, setWorking] = useState<PickedImage | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [live, setLive] = useState("");
  const [colour, setColour] = useState(PEN[0]);
  const [mode, setMode] = useState<"pen" | "crop">("pen");
  const [crop, setCrop] = useState<Rect | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const svgRef = useRef<any>(null);

  // The photo the editor opened with is the working copy until a crop replaces it.
  const source = working ?? photo;
  // A fresh photo opens a fresh edit.
  useEffect(() => {
    setWorking(null);
    setStrokes([]);
    setLive("");
    setCrop(null);
    setMode("pen");
    setError(null);
  }, [photo?.uri]);

  const { displayW, displayH } = useMemo(() => {
    const w = source?.width || 1;
    const h = source?.height || 1;
    const maxW = winW - 24;
    const maxH = Math.round(winH * 0.58);
    const scale = Math.min(maxW / w, maxH / h, 1);
    return { displayW: Math.round(w * scale), displayH: Math.round(h * scale) };
  }, [source?.width, source?.height, winW, winH]);

  // ---- the pen ----
  const path = useRef("");
  const area = useRef<any>(null);
  // A finger's position inside the picture. The phone reports it directly; the browser does not
  // always, so the picture's own corner is measured and the page position is measured against it.
  const origin = useRef({ x: 0, y: 0 });
  const measure = () => area.current?.measureInWindow((x: number, y: number) => { origin.current = { x, y }; });
  const point = (e: { nativeEvent: { locationX?: number; locationY?: number; pageX?: number; pageY?: number } }) => {
    const ne = e.nativeEvent;
    // The page position is the one both platforms report; the picture's corner is measured once.
    if (typeof ne.pageX === "number" && Number.isFinite(ne.pageX) && typeof ne.pageY === "number" && Number.isFinite(ne.pageY)) {
      return { x: ne.pageX - origin.current.x, y: ne.pageY - origin.current.y };
    }
    return { x: ne.locationX ?? 0, y: ne.locationY ?? 0 };
  };
  const pen = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => mode === "pen" && !busy,
        onMoveShouldSetPanResponder: () => mode === "pen" && !busy,
        onPanResponderGrant: () => {
          // Measure now, draw from the first move: the picture's corner has to be known before the
          // first point can be placed, and the first point of a press is always on the edge anyway.
          measure();
          path.current = "";
          setLive("");
        },
        onPanResponderMove: (e) => {
          const p = point(e);
          // A finger that wandered off the picture still draws along its edge, never outside it.
          const x = Math.max(0, Math.min(displayW, Math.round(p.x)));
          const y = Math.max(0, Math.min(displayH, Math.round(p.y)));
          path.current = path.current ? `${path.current} L ${x} ${y}` : `M ${x} ${y}`;
          setLive(path.current);
        },
        onPanResponderRelease: () => {
          // Read the path before clearing it: the state updater runs after this line.
          const d = path.current;
          if (d) setStrokes((s) => [...s, { d, colour }]);
          path.current = "";
          setLive("");
        },
        onPanResponderTerminate: () => {
          path.current = "";
          setLive("");
        },
      }),
    [mode, colour, busy, displayW, displayH],
  );

  // ---- the crop frame: drag the inside to move it, a corner to resize ----
  const start = useRef<Rect | null>(null);
  const cropRef = useRef<Rect | null>(null);
  cropRef.current = crop;
  const startPoint = useRef({ x: 0, y: 0 });
  // A drag that began on a corner belongs to that corner: the frame underneath would otherwise
  // take the gesture over on the first move and move the whole box instead of resizing it.
  const inHandle = useRef(false);
  const frame = (kind: "move" | "nw" | "ne" | "sw" | "se") =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => mode === "crop",
      onMoveShouldSetPanResponder: () => mode === "crop" && !inHandle.current,
      onPanResponderGrant: (e) => {
        if (kind !== "move") inHandle.current = true;
        start.current = cropRef.current;
        startPoint.current = { x: e.nativeEvent.pageX ?? 0, y: e.nativeEvent.pageY ?? 0 };
      },
      onPanResponderMove: (e, g) => {
        const s = start.current;
        if (!s) return;
        // Movement taken from the pointer's own position, which is measured the same way on both
        // platforms and is not affected by the app being laid out right to left. `dx` is the
        // fallback for a platform that does not report a page position.
        const dx = typeof e.nativeEvent.pageX === "number" ? e.nativeEvent.pageX - startPoint.current.x : g.dx;
        const dy = typeof e.nativeEvent.pageY === "number" ? e.nativeEvent.pageY - startPoint.current.y : g.dy;
        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
        let next = { ...s };
        if (kind === "move") {
          next.x = clamp(s.x + dx, 0, displayW - s.w);
          next.y = clamp(s.y + dy, 0, displayH - s.h);
        } else {
          if (kind === "nw" || kind === "sw") {
            const x = clamp(s.x + dx, 0, s.x + s.w - MIN_CROP);
            next.w = s.w + (s.x - x);
            next.x = x;
          } else {
            next.w = clamp(s.w + dx, MIN_CROP, displayW - s.x);
          }
          if (kind === "nw" || kind === "ne") {
            const y = clamp(s.y + dy, 0, s.y + s.h - MIN_CROP);
            next.h = s.h + (s.y - y);
            next.y = y;
          } else {
            next.h = clamp(s.h + dy, MIN_CROP, displayH - s.y);
          }
        }
        setCrop(next);
      },
      onPanResponderRelease: () => {
        start.current = null;
        inHandle.current = false;
      },
      onPanResponderTerminate: () => {
        start.current = null;
        inHandle.current = false;
      },
    });
  const moveFrame = useMemo(() => frame("move"), [mode, displayW, displayH]);
  const nw = useMemo(() => frame("nw"), [mode, displayW, displayH]);
  const ne = useMemo(() => frame("ne"), [mode, displayW, displayH]);
  const sw = useMemo(() => frame("sw"), [mode, displayW, displayH]);
  const se = useMemo(() => frame("se"), [mode, displayW, displayH]);

  function startCrop() {
    setMode("crop");
    setCrop({ x: Math.round(displayW * 0.1), y: Math.round(displayH * 0.1), w: Math.round(displayW * 0.8), h: Math.round(displayH * 0.8) });
  }

  /** Crop for real: the frame in screen pixels becomes a rectangle in the photo's own pixels. */
  async function applyCrop() {
    if (!crop || !source) return;
    setBusy(true);
    setError(null);
    try {
      const sx = (source.width || displayW) / displayW;
      const sy = (source.height || displayH) / displayH;
      const originX = Math.max(0, Math.round(crop.x * sx));
      const originY = Math.max(0, Math.round(crop.y * sy));
      const w = Math.max(16, Math.min(Math.round(crop.w * sx), (source.width || displayW) - originX));
      const h = Math.max(16, Math.min(Math.round(crop.h * sy), (source.height || displayH) - originY));
      const out = await ImageManipulator.manipulateAsync(source.uri, [{ crop: { originX, originY, width: w, height: h } }], {
        compress: 0.9,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      setWorking({ uri: out.uri, name: source.name, type: "image/jpeg", base64: out.base64 ?? null, width: out.width, height: out.height });
      setStrokes([]);
      setCrop(null);
      setMode("pen");
    } catch {
      setError(t("editor.failed"));
    } finally {
      setBusy(false);
    }
  }

  /** Bake the pen strokes into the pixels and hand the screen one flat image. */
  function finish() {
    if (source && !strokes.length) {
      onDone(source);
      return;
    }
    if (!source || !svgRef.current?.toDataURL) {
      if (source) onDone(source);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      svgRef.current.toDataURL(
        (base64: string) => {
          setBusy(false);
          const w = source.width || displayW;
          const h = source.height || displayH;
          onDone({ uri: `data:image/png;base64,${base64}`, name: `${(source.name || "photo").replace(/\.[^.]+$/, "")}.png`, type: "image/png", base64, width: w, height: h });
        },
        { width: source.width || displayW, height: source.height || displayH },
      );
    } catch {
      setBusy(false);
      setError(t("editor.failed"));
    }
  }

  const canUndo = mode === "crop" ? true : strokes.length > 0;

  return (
    <Modal visible={!!photo} animationType="slide" onRequestClose={onCancel} transparent={false}>
      <View style={{ flex: 1, backgroundColor: "#0B1220", paddingTop: insets.top }}>
        <View style={{ flexDirection: "row", alignItems: "center", height: 56, paddingHorizontal: 8 }}>
          <Pressable onPress={onCancel} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }} accessibilityLabel={t("editor.cancel")}>
            <Icon name="x" size={22} color="on-primary" />
          </Pressable>
          <Txt v="label" weight={600} color="on-primary" style={{ flex: 1 }} align="center">{t("editor.title")}</Txt>
          <Pressable onPress={finish} disabled={busy} style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }} accessibilityLabel={t("editor.done")}>
            {busy ? <ActivityIndicator size="small" color={colors["on-accent"]} /> : <Txt v="label" weight={700} color="on-accent">{t("editor.done")}</Txt>}
          </Pressable>
        </View>

        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          {source ? (
            <View ref={area} onLayout={measure} style={{ width: displayW, height: displayH }} {...pen.panHandlers}>
              {/* The picture itself takes no touches: the view around it is the drawing surface, and
                  the crop handles sit above both. */}
              <Svg ref={svgRef} width={displayW} height={displayH} pointerEvents="none">
                <SvgImage href={{ uri: source.uri }} width={displayW} height={displayH} preserveAspectRatio="xMidYMid slice" />
                {strokes.map((s, i) => (
                  <Path key={i} d={s.d} stroke={s.colour} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                ))}
                {live ? <Path d={live} stroke={colour} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
              </Svg>
              {mode === "crop" && crop ? (
                // Everything here is placed from the picture's top-left corner and moved with a
                // translate, never with right or bottom: a mirrored layout cannot turn a rightward
                // drag into a leftward move, and what the frame shows is what the crop keeps.
                <View pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0, width: displayW, height: displayH, direction: "ltr" }}>
                  <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: displayW, height: crop.y, backgroundColor: DIM }} />
                  <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: displayW, height: Math.max(0, displayH - crop.y - crop.h), transform: [{ translateY: crop.y + crop.h }], backgroundColor: DIM }} />
                  <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: crop.x, height: crop.h, transform: [{ translateY: crop.y }], backgroundColor: DIM }} />
                  <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: Math.max(0, displayW - crop.x - crop.w), height: crop.h, transform: [{ translateX: crop.x + crop.w }, { translateY: crop.y }], backgroundColor: DIM }} />
                  <View
                    {...moveFrame.panHandlers}
                    style={{ position: "absolute", left: 0, top: 0, width: crop.w, height: crop.h, transform: [{ translateX: crop.x }, { translateY: crop.y }], borderWidth: 2, borderColor: colors.accent }}
                  >
                    {CORNERS.map(([k, fx, fy]) => {
                      const handler = k === "nw" ? nw : k === "ne" ? ne : k === "sw" ? sw : se;
                      return (
                        <View key={k} {...handler.panHandlers} style={{ position: "absolute", left: fx * crop.w - HANDLE / 2, top: fy * crop.h - HANDLE / 2, width: HANDLE, height: HANDLE }}>
                          <View style={{ position: "absolute", left: HANDLE / 2 - 8, top: HANDLE / 2 - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent, borderWidth: 2, borderColor: "#FFFFFF" }} />
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
          {error ? <Txt v="caption" color="danger" style={{ marginTop: 10 }}>{error}</Txt> : null}
        </View>

        <View style={{ paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 12), paddingTop: 10, gap: 10, backgroundColor: "#0B1220" }}>
          {mode === "crop" ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable onPress={() => { setMode("pen"); setCrop(null); }} style={{ flex: 1, height: 44, borderRadius: radius.md, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }} accessibilityLabel={t("editor.cancelCrop")}>
                <Txt v="label" weight={600} color="on-primary">{t("editor.cancelCrop")}</Txt>
              </Pressable>
              <Pressable onPress={applyCrop} disabled={busy} style={{ flex: 1, height: 44, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }} accessibilityLabel={t("editor.applyCrop")}>
                <Txt v="label" weight={700} color="on-accent">{t("editor.applyCrop")}</Txt>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              {/* Filled, bordered and taller than the chips beside it: this is the one control
                  that changes what the photo will be, so it has to look pressable. */}
              <Pressable
                onPress={startCrop}
                style={{ height: 48, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors["on-accent"], flexDirection: "row", alignItems: "center", gap: 8, ...shadow.pop }}
                accessibilityRole="button"
                accessibilityLabel={t("editor.crop")}
              >
                <Icon name="image" size={20} color="on-accent" />
                <Txt v="label" weight={700} color="on-accent">{t("editor.crop")}</Txt>
              </Pressable>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                {PEN.map((c) => (
                  <Pressable key={c} onPress={() => setColour(c)} style={{ width: 32, height: 32, borderRadius: 16, borderWidth: colour === c ? 3 : 1, borderColor: colour === c ? colors.accent : "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" }} accessibilityLabel={`pen ${c}`}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c }} />
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={() => setStrokes((s) => s.slice(0, -1))} disabled={!canUndo} style={{ height: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.12)", flexDirection: "row", alignItems: "center", gap: 6, opacity: canUndo ? 1 : 0.4 }} accessibilityLabel={t("editor.undo")}>
                <Icon name="back" size={18} color="on-primary" />
                <Txt v="label" weight={600} color="on-primary">{t("editor.undo")}</Txt>
              </Pressable>
            </View>
          )}
          <Txt v="caption" color="on-primary-muted" align="center">{mode === "crop" ? t("editor.cropHint") : t("editor.penHint")}</Txt>
        </View>
      </View>
    </Modal>
  );
}
