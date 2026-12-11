import {
  browserAppEvents,
  browserKeys,
  type ClientOptions,
} from '@bluelines-stream/sdk';

export function buildPlatformClientOptions(): Pick<
  ClientOptions,
  'keys' | 'appEvents' | 'deviceName'
> {
  return {
    keys: browserKeys(),
    appEvents: browserAppEvents,
  };
}
