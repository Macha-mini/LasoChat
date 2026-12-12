import React, { forwardRef, useCallback, useEffect, useRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

/**
 * Uncontrolled-backed TextInput that syncs external `value` changes via
 * `setNativeProps` so React re-renders never overwrite active iOS/Android
 * Japanese IME `markedText` composition.
 */
export const ImeSafeTextInput = forwardRef<
  React.ComponentRef<typeof TextInput>,
  TextInputProps
>(function ImeSafeTextInput({ value, onChangeText, defaultValue, ...rest }, ref) {
  const innerRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const initialValue = value ?? defaultValue ?? '';
  const lastEmittedRef = useRef<string>(initialValue);

  const setMergedRef = useCallback(
    (node: React.ComponentRef<typeof TextInput> | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        (ref as React.MutableRefObject<React.ComponentRef<typeof TextInput> | null>).current =
          node;
      }
    },
    [ref]
  );

  useEffect(() => {
    if (value === undefined) return;
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      innerRef.current?.setNativeProps?.({ text: value });
    }
  }, [value]);

  const handleChangeText = useCallback(
    (text: string) => {
      lastEmittedRef.current = text;
      onChangeText?.(text);
    },
    [onChangeText]
  );

  return (
    <TextInput
      {...rest}
      ref={setMergedRef}
      defaultValue={initialValue}
      onChangeText={handleChangeText}
    />
  );
});
