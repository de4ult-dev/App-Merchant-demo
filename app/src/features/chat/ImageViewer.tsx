import { useEffect, useRef } from "react";
import { FlatList, Modal, Pressable, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";

import { radius } from "../../theme";
import { AuthImage } from "../../ui/AuthImage";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/** Swipeable gallery of the thread's photos with a position counter; tap to close. */
export function ImageViewer({
  urls, at, onChange, onClose,
}: {
  urls: string[];
  at: number | null;
  onChange: (index: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<string>>(null);
  const open = at !== null && urls.length > 0;

  useEffect(() => {
    if (!open) return;
    // Open on the tapped photo.
    const id = setTimeout(() => list.current?.scrollToIndex({ index: Math.min(at ?? 0, urls.length - 1), animated: false }), 0);
    return () => clearTimeout(id);
  }, [open, at, urls.length]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.94)" }}>
        <FlatList
          ref={list}
          data={urls}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(url, index) => `${index}-${url}`}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(event) => onChange(Math.round(event.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Pressable onPress={onClose} accessibilityLabel={t("common.close")} style={{ width, alignItems: "center", justifyContent: "center" }}>
              <AuthImage url={item} width={width} maxHeight={Math.round(height * 0.8)} radius={0} />
            </Pressable>
          )}
        />
        {urls.length > 1 ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 52, alignSelf: "center", paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Txt v="caption" color="ink" ltr>{Math.min((at ?? 0) + 1, urls.length)} / {urls.length}</Txt>
          </View>
        ) : null}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.close")} style={{ position: "absolute", top: 44, end: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
          <Icon name="x" size={20} color="ink" />
        </Pressable>
      </View>
    </Modal>
  );
}
