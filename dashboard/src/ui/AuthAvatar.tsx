import { UserOutlined } from "@ant-design/icons";
import { Avatar } from "antd";

import { useProtectedFile } from "../lib/useProtectedFile";
import { colors } from "../theme";

/**
 * A profile picture, which is a protected file: the browser can't put the admin token on an
 * <img>, so the bytes are fetched with it and shown from a blob URL. An account with no picture
 * keeps the person icon rather than a placeholder pretending to be one.
 */
export function AuthAvatar({ url, size = 40 }: { url: string | null; size?: number }) {
  const { src } = useProtectedFile(url);
  return (
    <Avatar
      size={size}
      src={src ?? undefined}
      icon={<UserOutlined />}
      style={{ background: colors.primarySoft, color: colors.primary, flexShrink: 0 }}
    />
  );
}
