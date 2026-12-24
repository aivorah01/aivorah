import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NotificationPrefs } from '../types';
import { saveUpdatePref } from '../services/settingsService';

const DEFAULTS: NotificationPrefs = {
  assignmentAlerts: true,
  teacherMessages: true,
  weeklyReport: true,
  progressNudges: true,
  challengeUpdates: true,
};

export function useNotificationPrefs(email: string | undefined) {
  const key = `notifPrefs_${email ?? 'guest'}`;
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULTS);
  const [error, setError] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(key).then((raw) => {
      if (!raw) return;
      try {
        setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
      } catch {}
    }).catch(() => {});
  }, [key]);

  // Resolves once the bell's key is written, so a poll after it sees the new value.
  const setPref = useCallback(async (field: keyof NotificationPrefs, value: boolean) => {
    setPrefs((prev) => ({ ...prev, [field]: value }));
    setError('');
    // The server makes these two, so it must know the choice.
    if (email && (field === 'weeklyReport' || field === 'progressNudges')) {
      try { await saveUpdatePref(email, field, value); } catch {
        setPrefs((prev) => ({ ...prev, [field]: !value }));
        setError('Could not save this. Please try again.');
        return;
      }
    }
    try {
      const raw = await AsyncStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : {};
      await AsyncStorage.setItem(key, JSON.stringify({ ...stored, [field]: value }));
    } catch {}
  }, [key, email]);

  return { prefs, setPref, error };
}
