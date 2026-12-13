import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  FlatList,
  type FlatListProps,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
} from 'react-native';

export interface ChatFlatListRef {
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  scrollToLatest: (animated?: boolean) => void;
}

export interface ChatFlatListProps<T>
  extends Omit<FlatListProps<T>, 'inverted' | 'data'> {
  data: readonly T[];
  onDistanceFromLatestChange?: (distance: number) => void;
  topInset?: number;
}

function ChatFlatListInner<T>(
  {
    data,
    renderItem,
    onScroll,
    onEndReached,
    onContentSizeChange,
    onDistanceFromLatestChange,
    contentContainerStyle,
    style,
    topInset = 0,
    ...rest
  }: ChatFlatListProps<T>,
  ref: React.ForwardedRef<ChatFlatListRef>
) {
  const innerRef = useRef<FlatList<T>>(null);
  const isWeb = Platform.OS === 'web';
  const isNearBottomRef = useRef(true);
  const initialScrolledRef = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      scrollToOffset: ({ offset, animated = true }) => {
        if (isWeb) {
          if (offset === 0) {
            innerRef.current?.scrollToEnd({ animated });
          } else {
            innerRef.current?.scrollToOffset({ offset, animated });
          }
        } else {
          innerRef.current?.scrollToOffset({ offset, animated });
        }
      },
      scrollToLatest: (animated = true) => {
        if (isWeb) {
          innerRef.current?.scrollToEnd({ animated });
        } else {
          innerRef.current?.scrollToOffset({ offset: 0, animated });
        }
      },
    }),
    [isWeb]
  );

  const webData = useMemo(() => {
    if (!isWeb) return data;
    return [...data].reverse();
  }, [data, isWeb]);

  const wrappedRenderItem = useMemo(() => {
    if (!isWeb || !renderItem) return renderItem;
    const total = data.length;
    return (info: Parameters<NonNullable<FlatListProps<T>['renderItem']>>[0]) => {
      const originalIndex = total - 1 - info.index;
      return renderItem({
        ...info,
        index: originalIndex,
      });
    };
  }, [data.length, isWeb, renderItem]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScroll?.(e);
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;

    if (!isWeb) {
      const dist = Math.abs(contentOffset.y);
      onDistanceFromLatestChange?.(dist);
      return;
    }

    const distanceFromBottom = Math.max(
      0,
      contentSize.height - layoutMeasurement.height - contentOffset.y
    );
    isNearBottomRef.current = distanceFromBottom < 80;
    onDistanceFromLatestChange?.(distanceFromBottom);

    // On non-inverted Web list, scrolling to the top loads older messages
    if (contentOffset.y < 120 && onEndReached) {
      onEndReached({ distanceFromEnd: contentOffset.y });
    }
  };

  const handleContentSizeChange = (w: number, h: number) => {
    onContentSizeChange?.(w, h);
    if (isWeb && data.length > 0 && (!initialScrolledRef.current || isNearBottomRef.current)) {
      initialScrolledRef.current = true;
      requestAnimationFrame(() => {
        innerRef.current?.scrollToEnd({ animated: false });
      });
    }
  };

  if (!isWeb) {
    return (
      <FlatList
        ref={innerRef}
        data={data}
        inverted
        renderItem={renderItem}
        onScroll={handleScroll}
        onEndReached={onEndReached}
        onContentSizeChange={onContentSizeChange}
        contentContainerStyle={[
          contentContainerStyle,
          topInset > 0 ? { paddingBottom: topInset } : null,
        ]}
        style={style}
        {...rest}
      />
    );
  }

  return (
    <FlatList
      ref={innerRef}
      data={webData}
      renderItem={wrappedRenderItem}
      onScroll={handleScroll}
      onContentSizeChange={handleContentSizeChange}
      style={[{ flex: 1, minHeight: 0 }, style]}
      contentContainerStyle={[
        contentContainerStyle,
        topInset > 0 ? { paddingTop: topInset } : null,
      ]}
      {...rest}
      maintainVisibleContentPosition={undefined}
    />
  );
}

export const ChatFlatList = forwardRef(ChatFlatListInner) as <T>(
  props: ChatFlatListProps<T> & { ref?: React.Ref<ChatFlatListRef> }
) => React.ReactElement;
