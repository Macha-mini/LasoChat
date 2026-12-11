import NetInfo from '@react-native-community/netinfo';
import {
  type ClientOptions,
  reactNativeAppEvents,
  storedKeys,
} from '@bluelines-stream/sdk';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

export function buildPlatformClientOptions(): Pick<
  ClientOptions,
  'keys' | 'appEvents' | 'deviceName'
> {
  const osLabel = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;

  return {
    keys: storedKeys({
      getItem: SecureStore.getItemAsync,
      setItem: SecureStore.setItemAsync,
      removeItem: SecureStore.deleteItemAsync,
    }),
    appEvents: reactNativeAppEvents(AppState, NetInfo),
    deviceName: `LasoChat / ${osLabel}`,
  };
}
