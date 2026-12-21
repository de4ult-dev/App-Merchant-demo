import { FileImageOutlined } from "@ant-design/icons";
import { Flex, Image, Skeleton, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { fetchFile } from "../api/client";
import { colors } from "../theme";

/**
 * Registry and ID photos are protected files: the browser can't add the token to an <img>,
 * so the bytes are fetched with it and shown from a blob URL. Click opens the full-size preview.
 */
export function ProtectedImage({ url, height = 220, alt }: { url: string | null; height?: number; alt: string }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    let objectUrl: string | null = null;
    fetchFile(url).then(
      (blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setSrc(objectUrl);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  const box = { height, borderRadius: 10, background: colors.sunken, border: `1px dashed ${colors.border}` };
  if (!url || failed) {
    return (
      <Flex vertical align="center" justify="center" gap={8} style={box}>
        <FileImageOutlined style={{ fontSize: 28, color: colors.inkSubtle }} />
        <Typography.Text type="secondary">{url ? t("merchant.photoFailed") : t("merchant.noPhoto")}</Typography.Text>
      </Flex>
    );
  }
  if (!src) return <Skeleton.Image active style={{ width: "100%", height }} />;
  return (
    <Image
      src={src}
      alt={alt}
      height={height}
      width="100%"
      style={{ objectFit: "contain", background: colors.sunken, borderRadius: 10 }}
    />
  );
}
