import { Alert, Platform } from 'react-native';

/** Simple message box that works on native and web (RN-web's Alert is a no-op). */
export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

/** Yes/no confirmation that works on native and web. */
export function confirmAction(
  title: string,
  message: string,
  confirmText: string,
  onConfirm: () => void | Promise<void>,
  cancelText = 'Cancel'
): void {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) void onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    { text: confirmText, style: 'destructive', onPress: () => void onConfirm() },
  ]);
}
