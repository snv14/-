import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { DueReminder } from './dueReminders';

const CHANNEL_ID = 'mizaniyati-alerts';
const ASKED_KEY = 'mizaniyati-notifications-asked';
const isNative = () => Capacitor.isNativePlatform();

let channelReady: Promise<void> | null = null;
function ensureChannel(): Promise<void> {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'تنبيهات السقف ومواعيد السداد',
    importance: 4,
    visibility: 0, // keep amounts off the lock screen
  });
  return channelReady;
}

export function systemNotificationsSupported(): boolean {
  return isNative() || (typeof window !== 'undefined' && 'Notification' in window);
}

export async function requestSystemNotifications(): Promise<boolean> {
  if (isNative()) return (await LocalNotifications.requestPermissions()).display === 'granted';
  return (await Notification.requestPermission()) === 'granted';
}

/** Android app only: true when the very first request was accepted. */
export async function requestNotificationsOnce(): Promise<boolean> {
  if (!isNative() || window.localStorage.getItem(ASKED_KEY)) return false;
  window.localStorage.setItem(ASKED_KEY, '1');
  return requestSystemNotifications();
}

/** Show a notification now. Never throws: alerts are also kept inside the app. */
export function showSystemNotification(title: string, body: string): void {
  if (isNative()) {
    void ensureChannel()
      .then(() =>
        LocalNotifications.schedule({
          notifications: [
            { id: Math.floor(Math.random() * 0x7fffffff) + 1, title, body, channelId: CHANNEL_ID },
          ],
        })
      )
      .catch((err) => console.error('Notification failed:', err));
    return;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/pwa-192x192.png', dir: 'rtl', lang: 'ar' });
  } catch {
    // Some browsers only allow notifications from a service worker
  }
}

let syncQueue: Promise<void> = Promise.resolve();

/** Replace every reminder pending on the phone. They fire even when the app is closed. */
export function syncScheduledReminders(reminders: DueReminder[]): Promise<void> {
  if (!isNative()) return Promise.resolve();
  syncQueue = syncQueue
    .then(async () => {
      const { notifications: pending } = await LocalNotifications.getPending();
      if (pending.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });
      }
      if (reminders.length === 0) return;
      await ensureChannel();
      await LocalNotifications.schedule({
        notifications: reminders.map(({ id, title, body, at }) => ({
          id,
          title,
          body,
          channelId: CHANNEL_ID,
          schedule: { at, allowWhileIdle: true },
        })),
      });
    })
    .catch((err) => console.error('Reminder sync failed:', err));
  return syncQueue;
}
