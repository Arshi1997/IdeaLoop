import { getSessionActor } from "./idealoopApi";

const READ_EVENT = "idealoop-notifications-read";

function storageKey() {
  const { actor, email } = getSessionActor();
  return `idealoop-read-notifications:${(email || actor).trim().toLowerCase()}`;
}

function readNotificationKeys() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey()) || "[]");
    return new Set(Array.isArray(stored) ? stored : []);
  } catch (error) {
    console.error("Could not read notification status from local storage.", error);
    return new Set();
  }
}

export function getNotificationKey(notification) {
  return [
    notification.id || "",
    notification.channel || "",
    notification.idea_id || "",
    notification.collab_id || "",
    notification.at || "",
    notification.message || "",
  ].join("|");
}

export function getUnreadNotificationCount(notifications) {
  const readKeys = readNotificationKeys();
  return notifications.filter((item) => !readKeys.has(getNotificationKey(item))).length;
}

export function markNotificationsRead(notifications) {
  if (!notifications.length) return;

  const readKeys = readNotificationKeys();
  let changed = false;
  notifications.forEach((item) => {
    const key = getNotificationKey(item);
    if (!readKeys.has(key)) {
      readKeys.add(key);
      changed = true;
    }
  });

  if (!changed) return;

  try {
    localStorage.setItem(storageKey(), JSON.stringify([...readKeys].slice(-1000)));
    window.dispatchEvent(new Event(READ_EVENT));
  } catch (error) {
    console.error("Could not save notification read status.", error);
  }
}

export { READ_EVENT };
