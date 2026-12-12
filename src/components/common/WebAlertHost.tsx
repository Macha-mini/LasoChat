import React, { useEffect, useState } from 'react';
import {
  Alert,
  type AlertButton,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface AlertRequest {
  id: number;
  title?: string;
  message?: string;
  buttons: AlertButton[];
}

type Listener = (req: AlertRequest | null) => void;

const queue: AlertRequest[] = [];
let currentRequest: AlertRequest | null = null;
let nextId = 1;
const listeners = new Set<Listener>();
let polyfillInstalled = false;

function notify() {
  for (const l of listeners) {
    l(currentRequest);
  }
}

function enqueueAlert(
  title?: string,
  message?: string,
  buttons?: AlertButton[]
) {
  const resolvedButtons: AlertButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  const req: AlertRequest = {
    id: nextId++,
    title: title || undefined,
    message: message || undefined,
    buttons: resolvedButtons,
  };
  if (!currentRequest) {
    currentRequest = req;
    notify();
  } else {
    queue.push(req);
  }
}

function dismissCurrent() {
  currentRequest = queue.shift() ?? null;
  notify();
}

export function installWebAlertPolyfill() {
  if (Platform.OS !== 'web' || polyfillInstalled) return;
  polyfillInstalled = true;

  Alert.alert = (
    title: string,
    message?: string,
    buttons?: AlertButton[]
  ) => {
    enqueueAlert(title, message, buttons);
  };
}

export function WebAlertHost() {
  const { palette } = useAppTheme();
  const [req, setReq] = useState<AlertRequest | null>(currentRequest);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    installWebAlertPolyfill();
    listeners.add(setReq);
    return () => {
      listeners.delete(setReq);
    };
  }, []);

  if (Platform.OS !== 'web' || !req) return null;

  const isActionList = req.buttons.length > 2;
  const cancelBtn = req.buttons.find((b) => b.style === 'cancel');

  const handlePressButton = (btn: AlertButton) => {
    dismissCurrent();
    btn.onPress?.();
  };

  const handleBackdrop = () => {
    if (cancelBtn) {
      handlePressButton(cancelBtn);
    } else if (req.buttons.length === 1) {
      handlePressButton(req.buttons[0]);
    } else {
      dismissCurrent();
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={handleBackdrop}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.45)' }]}
        onPress={handleBackdrop}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: palette.surface,
              borderColor: palette.separator,
            },
          ]}
          onPress={(e) => e.stopPropagation()}>
          {(req.title || req.message) && (
            <View style={styles.header}>
              {Boolean(req.title) && (
                <Text style={[styles.title, { color: palette.textPrimary }]}>
                  {req.title}
                </Text>
              )}
              {Boolean(req.message) && (
                <Text style={[styles.message, { color: palette.textSecondary }]}>
                  {req.message}
                </Text>
              )}
            </View>
          )}

          {isActionList ? (
            <ScrollView style={styles.actionScroll}>
              {req.buttons.map((btn, idx) => {
                const isDestructive = btn.style === 'destructive';
                const isCancel = btn.style === 'cancel';
                return (
                  <Pressable
                    key={`${req.id}-${idx}`}
                    onPress={() => handlePressButton(btn)}
                    style={({ pressed }) => [
                      styles.actionRow,
                      {
                        borderTopColor: palette.separator,
                        backgroundColor: pressed
                          ? palette.surfaceSecondary
                          : 'transparent',
                      },
                    ]}>
                    <Text
                      style={[
                        styles.actionText,
                        {
                          color: isDestructive
                            ? palette.danger
                            : isCancel
                              ? palette.textSecondary
                              : palette.textPrimary,
                          fontWeight: isCancel ? '600' : '500',
                        },
                      ]}>
                      {btn.text || 'OK'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View
              style={[
                styles.buttonRow,
                { borderTopColor: palette.separator },
              ]}>
              {req.buttons.map((btn, idx) => {
                const isDestructive = btn.style === 'destructive';
                const isCancel = btn.style === 'cancel';
                return (
                  <Pressable
                    key={`${req.id}-${idx}`}
                    onPress={() => handlePressButton(btn)}
                    style={({ pressed }) => [
                      styles.buttonCell,
                      idx > 0 && {
                        borderLeftWidth: StyleSheet.hairlineWidth,
                        borderLeftColor: palette.separator,
                      },
                      {
                        backgroundColor: pressed
                          ? palette.surfaceSecondary
                          : 'transparent',
                      },
                    ]}>
                    <Text
                      style={[
                        styles.buttonText,
                        {
                          color: isDestructive
                            ? palette.danger
                            : isCancel
                              ? palette.textSecondary
                              : palette.accent,
                          fontWeight: isCancel ? '500' : '700',
                        },
                      ]}>
                      {btn.text || 'OK'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  actionScroll: {
    maxHeight: 360,
  },
  actionRow: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  actionText: {
    fontSize: 15.5,
  },
  buttonRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  buttonCell: {
    flex: 1,
    paddingVertical: 13,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15.5,
  },
});
