import { Share } from 'react-native';

/** Native: open the share sheet with the backup JSON (save to Files, send to yourself, etc.). */
export async function saveBackup(json: string): Promise<void> {
  await Share.share({ message: json, title: 'Gym Tracker backup' });
}

/** Native file picking isn't wired up; the UI falls back to pasting the backup text. */
export const canPickBackupFile = false;

export async function pickBackupFile(): Promise<string | null> {
  return null;
}
