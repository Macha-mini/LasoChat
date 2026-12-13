import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { CalendarPickerModal } from '@/src/components/chat/CalendarPickerModal';
import { Avatar } from '@/src/components/common/Avatar';
import { searchActors } from '@/src/services/atproto/profile';
import { useAppTheme } from '@/src/theme/ThemeContext';

export type SearchMediaFilter = 'all' | 'images' | 'video' | 'none';
export type SearchPostTypeFilter = 'all' | 'no_replies' | 'only_replies' | 'only_quotes';
export type SearchAuthorMode = 'all' | 'following' | 'custom';
export type SearchAuthorAction = 'include' | 'exclude';
export type SearchAuthorDirection = 'from' | 'to' | 'mentions';

export interface SearchAuthorRule {
  id: string;
  action: SearchAuthorAction;
  direction: SearchAuthorDirection;
  handles: string[];
}

export interface SearchFilterState {
  allWords: string;
  excludedWords: string;
  exactPhrase: string;
  since: string;
  until: string;
  lang: string;
  media: SearchMediaFilter;
  postType: SearchPostTypeFilter;
  authorMode: SearchAuthorMode;
  authorRules: SearchAuthorRule[];
}

export const DEFAULT_SEARCH_FILTERS: SearchFilterState = {
  allWords: '',
  excludedWords: '',
  exactPhrase: '',
  since: '',
  until: '',
  lang: 'all',
  media: 'all',
  postType: 'all',
  authorMode: 'all',
  authorRules: [
    {
      id: 'rule-1',
      action: 'include',
      direction: 'from',
      handles: [],
    },
  ],
};

const LANG_OPTIONS = [
  { value: 'all', label: '言語フィルターなし' },
  { value: 'ja', label: '日本語 (ja)' },
  { value: 'en', label: '英語 (en)' },
  { value: 'ko', label: '韓国語 (ko)' },
  { value: 'zh', label: '中国語 (zh)' },
  { value: 'es', label: 'スペイン語 (es)' },
  { value: 'fr', label: 'フランス語 (fr)' },
  { value: 'de', label: 'ドイツ語 (de)' },
];

const MEDIA_OPTIONS: { value: SearchMediaFilter; label: string }[] = [
  { value: 'all', label: 'メディアフィルターなし' },
  { value: 'images', label: '画像あり' },
  { value: 'video', label: '動画あり' },
  { value: 'none', label: 'メディアなし' },
];

const POST_TYPE_OPTIONS: { value: SearchPostTypeFilter; label: string }[] = [
  { value: 'all', label: '投稿フィルターなし' },
  { value: 'no_replies', label: '返信を除く' },
  { value: 'only_replies', label: '返信のみ' },
  { value: 'only_quotes', label: '引用のみ' },
];

const AUTHOR_MODE_OPTIONS: { value: SearchAuthorMode; label: string }[] = [
  { value: 'all', label: '投稿者フィルターなし' },
  { value: 'following', label: 'フォロー中のユーザー' },
  { value: 'custom', label: '特定のユーザー' },
];

export function hasActiveSearchFilters(f: SearchFilterState): boolean {
  const hasRuleHandles = f.authorRules.some((r) => r.handles.length > 0);
  return Boolean(
    f.allWords.trim() ||
      f.excludedWords.trim() ||
      f.exactPhrase.trim() ||
      f.since.trim() ||
      f.until.trim() ||
      f.lang !== 'all' ||
      f.media !== 'all' ||
      f.postType !== 'all' ||
      f.authorMode !== 'all' ||
      hasRuleHandles
  );
}

export function buildSearchQueryParams(
  baseQuery: string,
  filters: SearchFilterState
): {
  q: string;
  since?: string;
  until?: string;
  lang?: string;
  author?: string;
  mentions?: string;
} {
  const parts: string[] = [];
  const mainWords = filters.allWords.trim() || baseQuery.trim();
  if (mainWords) {
    parts.push(mainWords);
  }

  if (filters.exactPhrase.trim()) {
    const cleaned = filters.exactPhrase.trim().replace(/^"+|"+$/g, '');
    if (cleaned) parts.push(`"${cleaned}"`);
  }

  if (filters.excludedWords.trim()) {
    for (const w of filters.excludedWords.trim().split(/\s+/)) {
      const clean = w.replace(/^-+/, '');
      if (clean) parts.push(`-${clean}`);
    }
  }

  let singleAuthor: string | undefined;
  let singleMentions: string | undefined;

  for (const rule of filters.authorRules) {
    const cleanHandles = rule.handles
      .map((h) => h.trim().replace(/^@/, ''))
      .filter(Boolean);
    if (cleanHandles.length === 0) continue;

    if (
      rule.action === 'include' &&
      rule.direction === 'from' &&
      cleanHandles.length === 1 &&
      filters.authorRules.length === 1
    ) {
      singleAuthor = cleanHandles[0];
    } else if (
      rule.action === 'include' &&
      rule.direction === 'mentions' &&
      cleanHandles.length === 1 &&
      filters.authorRules.length === 1
    ) {
      singleMentions = cleanHandles[0];
    } else {
      const prefix = rule.action === 'exclude' ? '-' : '';
      for (const h of cleanHandles) {
        parts.push(`${prefix}${rule.direction}:${h}`);
      }
    }
  }

  const sinceTrimmed = filters.since.trim();
  const untilTrimmed = filters.until.trim();

  return {
    q: parts.join(' ').trim() || baseQuery.trim(),
    since: /^\d{4}-\d{2}-\d{2}$/.test(sinceTrimmed)
      ? `${sinceTrimmed}T00:00:00.000Z`
      : undefined,
    until: /^\d{4}-\d{2}-\d{2}$/.test(untilTrimmed)
      ? `${untilTrimmed}T23:59:59.999Z`
      : undefined,
    lang: filters.lang !== 'all' ? filters.lang : undefined,
    author: singleAuthor,
    mentions: singleMentions,
  };
}

interface SearchFilterModalProps {
  visible: boolean;
  initialQuery: string;
  filters: SearchFilterState;
  onClose: () => void;
  onApply: (next: SearchFilterState) => void;
}

type OpenDropdownKey = 'lang' | 'media' | 'postType' | 'authorMode' | null;

export function SearchFilterModal({
  visible,
  initialQuery,
  filters,
  onClose,
  onApply,
}: SearchFilterModalProps) {
  const { palette } = useAppTheme();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'overFullScreen'}
      transparent={Platform.OS !== 'ios'}
      onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          Platform.OS === 'ios'
            ? styles.backdropIos
            : { backgroundColor: palette.dimOverlay },
        ]}>
        {visible && (
          <SearchFilterModalBody
            initialQuery={initialQuery}
            filters={filters}
            onClose={onClose}
            onApply={onApply}
          />
        )}
      </View>
    </Modal>
  );
}

function SearchFilterModalBody({
  initialQuery,
  filters,
  onClose,
  onApply,
}: Omit<SearchFilterModalProps, 'visible'>) {
  const { palette, isDark } = useAppTheme();
  const [draft, setDraft] = useState<SearchFilterState>(() => ({
    ...filters,
    allWords: filters.allWords || initialQuery,
    authorRules:
      filters.authorRules.length > 0
        ? filters.authorRules.map((r) => ({ ...r, handles: [...r.handles] }))
        : DEFAULT_SEARCH_FILTERS.authorRules.map((r) => ({
            ...r,
            handles: [...r.handles],
          })),
  }));
  const [openDropdown, setOpenDropdown] = useState<OpenDropdownKey>(null);
  const [calendarTarget, setCalendarTarget] = useState<'since' | 'until' | null>(null);
  const [handleInputs, setHandleInputs] = useState<Record<string, string>>({});
  const [activeSuggestRuleId, setActiveSuggestRuleId] = useState<string | null>(null);
  const [debouncedHandle, setDebouncedHandle] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const activeInput = activeSuggestRuleId ? (handleInputs[activeSuggestRuleId] ?? '').trim() : '';

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedHandle(activeInput.length >= 1 ? activeInput.replace(/^@/, '') : '');
    }, 180);
    return () => clearTimeout(id);
  }, [activeInput]);

  const actorSuggestQuery = useQuery({
    queryKey: ['search-filter-actors', debouncedHandle],
    queryFn: () => searchActors(debouncedHandle),
    enabled: debouncedHandle.length >= 1,
    staleTime: 60_000,
  });

  const pillBg = isDark ? palette.inputBg : '#EFF3F8';
  const inputBg = isDark ? palette.inputBg : '#EFF3F8';

  const updateRule = (ruleId: string, updater: (r: SearchAuthorRule) => SearchAuthorRule) => {
    setDraft((prev) => ({
      ...prev,
      authorRules: prev.authorRules.map((r) => (r.id === ruleId ? updater(r) : r)),
    }));
  };

  const addHandleToRule = (ruleId: string, rawHandle: string) => {
    const clean = rawHandle.trim().replace(/^@/, '');
    if (!clean) return;
    updateRule(ruleId, (r) =>
      r.handles.includes(clean) ? r : { ...r, handles: [...r.handles, clean] }
    );
    setHandleInputs((prev) => ({ ...prev, [ruleId]: '' }));
    setActiveSuggestRuleId(null);
  };

  const renderDropdown = <T extends string>(
    key: OpenDropdownKey,
    label: string,
    currentValue: T,
    options: { value: T; label: string }[],
    onSelect: (v: T) => void
  ) => {
    const selectedLabel =
      options.find((o) => o.value === currentValue)?.label ?? options[0].label;
    const isOpen = openDropdown === key;
    return (
      <View style={styles.fieldGroup}>
        <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
          {label}
        </Text>
        <Pressable
          onPress={() => setOpenDropdown(isOpen ? null : key)}
          style={[styles.selectPill, { backgroundColor: pillBg }]}>
          <Text style={[styles.selectPillText, { color: palette.textPrimary }]}>
            {selectedLabel}
          </Text>
          <Ionicons
            name="chevron-expand-outline"
            size={15}
            color={palette.textSecondary}
          />
        </Pressable>
        {isOpen && (
          <View
            style={[
              styles.dropdownMenu,
              {
                backgroundColor: palette.surface,
                borderColor: palette.separator,
              },
            ]}>
            {options.map((opt) => {
              const active = opt.value === currentValue;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onSelect(opt.value);
                    setOpenDropdown(null);
                  }}
                  style={[
                    styles.dropdownItem,
                    active && { backgroundColor: pillBg },
                  ]}>
                  <Text
                    style={[
                      styles.dropdownItemText,
                      {
                        color: active ? '#006AFF' : palette.textPrimary,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}>
                    {opt.label}
                  </Text>
                  {active && <Ionicons name="checkmark" size={16} color="#006AFF" />}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View
      style={[
        styles.sheet,
        Platform.OS === 'ios' && styles.sheetIos,
        { backgroundColor: palette.surface },
      ]}>
      {Platform.OS !== 'ios' && (
        <View style={styles.grabberRow}>
          <View style={[styles.grabber, { backgroundColor: palette.separator }]} />
        </View>
      )}

      <View style={[styles.header, { borderBottomColor: palette.separator }]}>
        <Pressable onPress={onClose} hitSlop={10}>
          <Text style={[styles.cancelText, { color: palette.textSecondary }]}>
            キャンセル
          </Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          フィルター
        </Text>
        <Pressable
          onPress={() => {
            onApply(draft);
            onClose();
          }}
          style={[styles.applyBtn, { backgroundColor: '#006AFF' }]}>
          <Text style={styles.applyBtnText}>検索</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 56 : 0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled">
            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                これらの単語すべて
              </Text>
              <TextInput
                value={draft.allWords}
                onChangeText={(v) => setDraft((p) => ({ ...p, allWords: v }))}
                placeholder="cats dogs"
                placeholderTextColor={palette.textMuted}
                style={[styles.textInput, { backgroundColor: inputBg, color: palette.textPrimary }]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                これらの単語をすべて含まない
              </Text>
              <TextInput
                value={draft.excludedWords}
                onChangeText={(v) => setDraft((p) => ({ ...p, excludedWords: v }))}
                placeholder="cows pigs"
                placeholderTextColor={palette.textMuted}
                style={[styles.textInput, { backgroundColor: inputBg, color: palette.textPrimary }]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                正確なフレーズ
              </Text>
              <TextInput
                value={draft.exactPhrase}
                onChangeText={(v) => setDraft((p) => ({ ...p, exactPhrase: v }))}
                placeholder="what's up"
                placeholderTextColor={palette.textMuted}
                style={[styles.textInput, { backgroundColor: inputBg, color: palette.textPrimary }]}
              />
            </View>

            <View style={styles.dateRow}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  次の日付以降
                </Text>
                <Pressable
                  onPress={() => setCalendarTarget('since')}
                  style={[styles.dateInputBox, { backgroundColor: inputBg }]}>
                  <Ionicons name="calendar-outline" size={16} color={palette.textSecondary} />
                  <Text
                    style={[
                      styles.dateInputText,
                      { color: draft.since ? palette.textPrimary : palette.textMuted },
                    ]}>
                    {draft.since || '日付を選択'}
                  </Text>
                  {Boolean(draft.since) && (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        setDraft((p) => ({ ...p, since: '' }));
                      }}
                      hitSlop={6}>
                      <Ionicons name="close-circle" size={15} color={palette.textMuted} />
                    </Pressable>
                  )}
                </Pressable>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  次の日付以前
                </Text>
                <Pressable
                  onPress={() => setCalendarTarget('until')}
                  style={[styles.dateInputBox, { backgroundColor: inputBg }]}>
                  <Ionicons name="calendar-outline" size={16} color={palette.textSecondary} />
                  <Text
                    style={[
                      styles.dateInputText,
                      { color: draft.until ? palette.textPrimary : palette.textMuted },
                    ]}>
                    {draft.until || '日付を選択'}
                  </Text>
                  {Boolean(draft.until) && (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        setDraft((p) => ({ ...p, until: '' }));
                      }}
                      hitSlop={6}>
                      <Ionicons name="close-circle" size={15} color={palette.textMuted} />
                    </Pressable>
                  )}
                </Pressable>
              </View>
            </View>

            {renderDropdown('lang', '言語', draft.lang, LANG_OPTIONS, (lang) =>
              setDraft((p) => ({ ...p, lang }))
            )}

            {renderDropdown('media', 'メディア', draft.media, MEDIA_OPTIONS, (media) =>
              setDraft((p) => ({ ...p, media }))
            )}

            {renderDropdown(
              'postType',
              '投稿タイプ',
              draft.postType,
              POST_TYPE_OPTIONS,
              (postType) => setDraft((p) => ({ ...p, postType }))
            )}

            {renderDropdown(
              'authorMode',
              '投稿者',
              draft.authorMode,
              AUTHOR_MODE_OPTIONS,
              (authorMode) => setDraft((p) => ({ ...p, authorMode }))
            )}

            <View style={styles.customRulesWrap}>
              {draft.authorRules.map((rule) => (
                  <View
                    key={rule.id}
                    style={[
                      styles.authorRuleCard,
                      {
                        borderColor: palette.separator,
                        backgroundColor: palette.surface,
                      },
                    ]}>
                    <View style={styles.ruleControlsRow}>
                      <Pressable
                        onPress={() =>
                          updateRule(rule.id, (r) => ({
                            ...r,
                            action: r.action === 'include' ? 'exclude' : 'include',
                          }))
                        }
                        style={[styles.smallPill, { backgroundColor: pillBg }]}>
                        <Text style={[styles.smallPillText, { color: palette.textPrimary }]}>
                          {rule.action === 'include' ? '含める' : '除外する'}
                        </Text>
                        <Ionicons
                          name="chevron-expand-outline"
                          size={13}
                          color={palette.textSecondary}
                        />
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          updateRule(rule.id, (r) => ({
                            ...r,
                            direction:
                              r.direction === 'from'
                                ? 'to'
                                : r.direction === 'to'
                                  ? 'mentions'
                                  : 'from',
                          }))
                        }
                        style={[styles.smallPill, { backgroundColor: pillBg }]}>
                        <Text style={[styles.smallPillText, { color: palette.textPrimary }]}>
                          {rule.direction === 'from'
                            ? 'これらの人から'
                            : rule.direction === 'to'
                              ? 'これらの人へ'
                              : 'メンション'}
                        </Text>
                        <Ionicons
                          name="chevron-expand-outline"
                          size={13}
                          color={palette.textSecondary}
                        />
                      </Pressable>

                      <View style={{ flex: 1 }} />

                      {draft.authorRules.length > 1 && (
                        <Pressable
                          onPress={() =>
                            setDraft((p) => ({
                              ...p,
                              authorRules: p.authorRules.filter((r) => r.id !== rule.id),
                            }))
                          }
                          style={[styles.removeRuleBtn, { backgroundColor: pillBg }]}>
                          <Ionicons name="close" size={16} color={palette.textSecondary} />
                        </Pressable>
                      )}
                    </View>

                    {rule.handles.map((h) => (
                      <View
                        key={h}
                        style={[styles.handleChipRow, { backgroundColor: inputBg }]}>
                        <Text style={[styles.handleChipText, { color: palette.textPrimary }]}>
                          {h}
                        </Text>
                        <Pressable
                          onPress={() =>
                            updateRule(rule.id, (r) => ({
                              ...r,
                              handles: r.handles.filter((item) => item !== h),
                            }))
                          }
                          hitSlop={6}>
                          <Ionicons name="close" size={16} color={palette.textSecondary} />
                        </Pressable>
                      </View>
                    ))}

                    <View style={[styles.handleInputRow, { backgroundColor: inputBg }]}>
                      <TextInput
                        value={handleInputs[rule.id] ?? ''}
                        onFocus={() => {
                          setActiveSuggestRuleId(rule.id);
                          setTimeout(() => {
                            scrollRef.current?.scrollToEnd({ animated: true });
                          }, 120);
                        }}
                        onChangeText={(text) => {
                          setHandleInputs((prev) => ({ ...prev, [rule.id]: text }));
                          setActiveSuggestRuleId(rule.id);
                        }}
                        onSubmitEditing={() =>
                          addHandleToRule(rule.id, handleInputs[rule.id] ?? '')
                        }
                        placeholder="アカウント名やハンドルを追加 (例: user.bsky.social)"
                        placeholderTextColor={palette.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={[styles.handleInput, { color: palette.textPrimary }]}
                      />
                      {Boolean((handleInputs[rule.id] ?? '').trim()) && (
                        <Pressable
                          onPress={() =>
                            addHandleToRule(rule.id, handleInputs[rule.id] ?? '')
                          }
                          hitSlop={6}>
                          <Ionicons name="add-circle" size={20} color="#006AFF" />
                        </Pressable>
                      )}
                    </View>

                    {activeSuggestRuleId === rule.id &&
                      debouncedHandle.length >= 1 &&
                      (actorSuggestQuery.data?.length ?? 0) > 0 && (
                        <View
                          style={[
                            styles.suggestList,
                            { borderColor: palette.separator, backgroundColor: palette.surface },
                          ]}>
                          {actorSuggestQuery.data!.slice(0, 6).map((acc) => (
                            <Pressable
                              key={acc.did}
                              onPress={() => addHandleToRule(rule.id, acc.handle)}
                              style={[
                                styles.suggestRow,
                                { borderBottomColor: palette.separator },
                              ]}>
                              <Avatar uri={acc.avatar} size={36} />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <View style={styles.suggestNameRow}>
                                  <Text
                                    numberOfLines={1}
                                    style={{
                                      fontSize: 13.5,
                                      fontWeight: '700',
                                      color: palette.textPrimary,
                                    }}>
                                    {acc.displayName || acc.handle}
                                  </Text>
                                  {acc.verification?.verifiedStatus === 'valid' && (
                                    <Ionicons
                                      name="checkmark-circle"
                                      size={14}
                                      color="#006AFF"
                                    />
                                  )}
                                </View>
                                <Text
                                  numberOfLines={1}
                                  style={{ fontSize: 12, color: palette.textSecondary }}>
                                  @{acc.handle}
                                </Text>
                              </View>
                            </Pressable>
                          ))}
                        </View>
                      )}
                  </View>
                ))}

                <Pressable
                  onPress={() =>
                    setDraft((p) => ({
                      ...p,
                      authorRules: [
                        ...p.authorRules,
                        {
                          id: `rule-${Date.now()}`,
                          action: 'include',
                          direction: 'from',
                          handles: [],
                        },
                      ],
                    }))
                  }
                  style={styles.addRuleBtn}>
                  <Ionicons name="add" size={17} color={palette.textPrimary} />
                  <Text style={{ fontSize: 13.5, color: palette.textPrimary, fontWeight: '600' }}>
                    フィルターを追加
                  </Text>
                </Pressable>
              </View>

            <Pressable
              onPress={() =>
                setDraft({
                  ...DEFAULT_SEARCH_FILTERS,
                  allWords: initialQuery,
                  authorRules: DEFAULT_SEARCH_FILTERS.authorRules.map((r) => ({
                    ...r,
                    handles: [...r.handles],
                  })),
                })
              }
              style={styles.resetBtn}>
              <Text style={[styles.resetText, { color: palette.textSecondary }]}>
                フィルターをリセット
              </Text>
            </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <CalendarPickerModal
        visible={calendarTarget !== null}
        title={calendarTarget === 'since' ? '次の日付以降' : '次の日付以前'}
        value={calendarTarget === 'since' ? draft.since : draft.until}
        onSelect={(dateStr) => {
          if (calendarTarget === 'since') {
            setDraft((p) => ({ ...p, since: dateStr }));
          } else if (calendarTarget === 'until') {
            setDraft((p) => ({ ...p, until: dateStr }));
          }
        }}
        onClose={() => setCalendarTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  backdropIos: {
    justifyContent: 'flex-start',
    alignItems: 'stretch',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '92%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  sheetIos: {
    flex: 1,
    maxWidth: '100%',
    maxHeight: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '500',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  applyBtn: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 18,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 36,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  textInput: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  dateInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  dateInputText: {
    flex: 1,
    fontSize: 14,
  },
  selectPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  selectPillText: {
    fontSize: 14,
    fontWeight: '500',
  },
  dropdownMenu: {
    marginTop: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dropdownItemText: {
    fontSize: 14,
  },
  customRulesWrap: {
    gap: 10,
  },
  authorRuleCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  ruleControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  smallPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  removeRuleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  handleChipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  handleInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  handleInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  suggestList: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    overflow: 'hidden',
  },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  suggestNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addRuleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(120,130,150,0.12)',
  },
  resetBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
    marginTop: 4,
  },
  resetText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
});
