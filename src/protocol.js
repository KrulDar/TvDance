import { validPose } from "./pose.js";
export const VERSION = 1;
export function sessionId() {
  const url = new URL(location.href);
  let session = url.searchParams.get("session");
  if (!session || !/^[a-zA-Z0-9-]{8,80}$/.test(session)) {
    session = crypto.randomUUID();
    url.searchParams.set("session", session);
    history.replaceState(null, "", url);
  }
  return session;
}
export function validMessage(m) {
  if (!m || m.v !== VERSION || typeof m.type !== "string") return false;
  if (m.type === "hello" || m.type === "ping" || m.type === "bye") return true;
  if (m.type === "state")
    return (
      ["off", "loading", "ready", "live", "lost", "demo", "error"].includes(
        m.mode,
      ) &&
      typeof m.message === "string" &&
      m.message.length < 500
    );
  if (m.type === "pose")
    return (
      validPose(m.pose) &&
      ["live", "demo"].includes(m.mode) &&
      Number.isFinite(m.sentAt)
    );
  if (m.type === "settings") return typeof m.companions === "boolean";
  if (m.type === "asset")
    return (
      ["elsa", "anna", "olaf", "background"].includes(m.slot) &&
      m.buffer instanceof ArrayBuffer &&
      m.buffer.byteLength > 0 &&
      m.buffer.byteLength <=
        (m.slot === "background" ? 15 : 60) * 1024 * 1024 &&
      typeof m.mime === "string" &&
      ["model/gltf-binary", "image/jpeg", "image/png", "image/webp"].includes(
        m.mime,
      )
    );
  if (m.type === "asset-result")
    return (
      typeof m.ok === "boolean" &&
      typeof m.message === "string" &&
      m.message.length < 500
    );
  return false;
}
export function connect(session, onMessage) {
  const channel = new BroadcastChannel("winter-dance-" + session);
  channel.onmessage = (e) => {
    if (validMessage(e.data)) onMessage(e.data);
  };
  return {
    send: (m) => channel.postMessage({ ...m, v: VERSION }),
    close: () => channel.close(),
  };
}
