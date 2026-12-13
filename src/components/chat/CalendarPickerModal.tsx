import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/src/theme/ThemeContext';

interface CalendarPickerModalProps {
  visible: boolean;
  title: string;
  value: string;
  onSelect: (dateStr: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function parseInitialMonth(value: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    if (!Number.isNaN(y) && m >= 0 && m <= 11) {
      return { year: y, month: m };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function formatYmd(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function CalendarPickerModal({
  visible,
  title,
  value,
  onSelect,
  onClose,
}: CalendarPickerModalProps) {
  const { palette } = useAppTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.overlay, { backgroundColor: palette.dimOverlay }]}
        onPress={onClose}>
        {visible && (
          <CalendarPickerBody
            title={title}
            value={value}
            onSelect={onSelect}
            onClose={onClose}
          />
        )}
      </Pressable>
    </Modal>
  );
}

function CalendarPickerBody({
  title,
  value,
  onSelect,
  onClose,
}: Omit<CalendarPickerModalProps, 'visible'>) {
  const { palette } = useAppTheme();
  const initial = parseInitialMonth(value);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  const todayStr = useMemo(() => {
    const now = new Date();
    return formatYmd(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const cells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <Pressable
      onPress={(e) => e.stopPropagation()}
      style={[styles.card, { backgroundColor: palette.surface }]}>
      <View style={styles.topHeader}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Ionicons name="close" size={20} color={palette.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.monthBar}>
        <Pressable
          onPress={goPrevMonth}
          hitSlop={10}
          style={[styles.navBtn, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="chevron-back" size={18} color={palette.textPrimary} />
        </Pressable>
        <Text style={[styles.monthLabel, { color: palette.textPrimary }]}>
          {viewYear}年 {viewMonth + 1}月
        </Text>
        <Pressable
          onPress={goNextMonth}
          hitSlop={10}
          style={[styles.navBtn, { backgroundColor: palette.surfaceSecondary }]}>
          <Ionicons name="chevron-forward" size={18} color={palette.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS.map((w, idx) => (
          <View key={w} style={styles.weekCell}>
            <Text
              style={[
                styles.weekText,
                {
                  color:
                    idx === 0
                      ? '#EF4444'
                      : idx === 6
                        ? '#3B82F6'
                        : palette.textMuted,
                },
              ]}>
              {w}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, idx) => {
          if (day === null) {
            return <View key={`empty-${idx}`} style={styles.dayCell} />;
          }
          const ymd = formatYmd(viewYear, viewMonth, day);
          const isSelected = value === ymd;
          const isToday = todayStr === ymd;

          return (
            <View key={ymd} style={styles.dayCell}>
              <Pressable
                onPress={() => {
                  onSelect(ymd);
                  onClose();
                }}
                style={[
                  styles.dayBtn,
                  isToday &&
                    !isSelected && {
                      borderWidth: 1,
                      borderColor: '#006AFF',
                    },
                  isSelected && { backgroundColor: '#006AFF' },
                ]}>
                <Text
                  style={[
                    styles.dayText,
                    {
                      color: isSelected ? '#FFFFFF' : palette.textPrimary,
                      fontWeight: isSelected || isToday ? '700' : '500',
                    },
                  ]}>
                  {day}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={[styles.footer, { borderTopColor: palette.separator }]}>
        <Pressable
          onPress={() => {
            onSelect('');
            onClose();
          }}
          style={styles.footerBtn}>
          <Text style={[styles.footerBtnText, { color: palette.textSecondary }]}>
            クリア
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onSelect(todayStr);
            onClose();
          }}
          style={styles.footerBtn}>
          <Text style={[styles.footerBtnText, { color: '#006AFF' }]}>
            今日を選択
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    width: '14.285%',
    alignItems: 'center',
  },
  weekText: {
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayBtn: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 13.5,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  footerBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
