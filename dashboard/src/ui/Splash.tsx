import { Spin } from "antd";

export function Splash() {
  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center" }}>
      <Spin size="large" />
    </div>
  );
}
