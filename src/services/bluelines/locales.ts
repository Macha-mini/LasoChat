import type { MessageKey } from '@bluelines-stream/sdk-locales';
import jaMessages from '@bluelines-stream/sdk-locales/locales/ja.json';
import IntlMessageFormatDefault, { IntlMessageFormat } from 'intl-messageformat';

const messages = jaMessages as Record<string, string>;

export function getBluelinesLabel(
  key: MessageKey | string,
  values?: Record<string, string | number>
): string {
  const template = messages[key];
  if (!template) return String(key);

  if (!values) return template;

  try {
    const Formatter = IntlMessageFormat ?? IntlMessageFormatDefault;
    const formatter = new Formatter(template, 'ja');
    const formatted = formatter.format(values);
    return typeof formatted === 'string' ? formatted : String(formatted);
  } catch {
    return template;
  }
}

export function getBluelinesErrorText(
  code: string | undefined,
  values?: Record<string, string | number>
): string {
  if (!code) return getBluelinesLabel('error.request_failed');
  const key = `error.${code}`;
  if (messages[key]) {
    // Customize browser-centric message for mobile context if needed
    if (code === 'mic_denied') {
      return 'マイクが許可されていません。端末の設定からマイクのアクセスを許可してください。';
    }
    if (code === 'device_unknown') {
      return 'この端末の登録が確認できませんでした。再接続をお試しください。';
    }
    return getBluelinesLabel(key, values);
  }
  return getBluelinesLabel('error.request_failed');
}

export function getHangupReasonText(reason: string | undefined): string {
  if (!reason) return getBluelinesLabel('hangup.ended');
  const key = `hangup.${reason}`;
  return messages[key] ? getBluelinesLabel(key) : getBluelinesLabel('hangup.ended');
}

export function getRouteText(route: string | undefined): string {
  if (!route) return '';
  const key = `route.${route}`;
  return messages[key] ? getBluelinesLabel(key) : route;
}
