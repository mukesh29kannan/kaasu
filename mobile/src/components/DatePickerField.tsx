import * as React from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { FONTS } from '@/theme/tokens';
import { toISODateIST } from '@/lib/paise';
import {
  MONTHS,
  EARLIEST_DATE,
  LATEST_DATE,
  calendarDate,
  calendarWeeks,
  clampDate,
  dateAllowed,
  formatCalendarDate,
  monthAllowed,
  parseCalendarDate,
  shiftCalendarMonth,
  type CalendarMonth,
} from '@/lib/calendar-date';

type DatePickerProps = {
  label: string;
  value: string;
  onChange: (date: string) => void;
  requiredMark?: boolean;
  monoTag?: string;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
};

/** Inline calendar instead of a nested native Modal, so it also works inside iOS sheets. */
export function DatePickerField({
  label,
  value,
  onChange,
  requiredMark,
  monoTag,
  disabled,
  minDate = EARLIEST_DATE,
  maxDate = LATEST_DATE,
}: DatePickerProps) {
  const { colors } = useApp();
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<'days' | 'months' | 'years'>('days');
  const today = toISODateIST();
  const [month, setMonth] = React.useState<CalendarMonth>(
    () => parseCalendarDate(value) ?? parseCalendarDate(today)!,
  );
  const [yearPage, setYearPage] = React.useState(() => Math.floor((month.year - 1) / 12) * 12 + 1);
  const min = parseCalendarDate(minDate) ? minDate : EARLIEST_DATE;
  const max = parseCalendarDate(maxDate) ? maxDate : LATEST_DATE;
  const minimum = parseCalendarDate(min)!;
  const maximum = parseCalendarDate(max)!;
  const unavailable = disabled || min > max;
  const display = formatCalendarDate(value);

  function openCalendar() {
    if (open) {
      setOpen(false);
      return;
    }
    Keyboard.dismiss();
    const initial = parseCalendarDate(
      clampDate(parseCalendarDate(value) ? value : today, min, max),
    )!;
    setMonth(initial);
    setYearPage(Math.floor((initial.year - 1) / 12) * 12 + 1);
    setMode('days');
    setOpen(true);
  }

  function chooseDate(date: string) {
    if (unavailable || !dateAllowed(date, min, max)) return;
    onChange(date);
    setOpen(false);
  }

  function chooseYear(year: number) {
    const next = parseCalendarDate(clampDate(calendarDate(year, month.month, 1), min, max))!;
    setMonth(next);
    setMode('months');
  }

  const previous = shiftCalendarMonth(month, -1);
  const next = shiftCalendarMonth(month, 1);
  const previousAllowed = previous.year !== month.year || previous.month !== month.month;
  const nextAllowed = next.year !== month.year || next.month !== month.month;
  const captionStyle = {
    fontFamily: FONTS.sansBold,
    fontSize: 10.5,
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
    color: colors.inkSecondary,
  };
  const textStyle = { color: colors.ink, fontFamily: FONTS.sansSemiBold, fontSize: 14 };

  function cell(
    text: string,
    accessibleLabel: string,
    onPress: () => void,
    active: boolean,
    blocked: boolean,
    isToday = false,
  ) {
    return (
      <Pressable
        key={accessibleLabel}
        accessibilityRole="button"
        accessibilityLabel={accessibleLabel}
        accessibilityState={{ selected: active, disabled: blocked }}
        disabled={blocked}
        onPress={onPress}
        style={{
          flex: 1,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
          margin: 1,
          borderWidth: 1,
          borderColor: isToday || active ? colors.ink : 'transparent',
          backgroundColor: active ? colors.ink : 'transparent',
          opacity: blocked ? 0.35 : 1,
        }}
      >
        <Text style={{ ...textStyle, color: active ? colors.bg : colors.ink }}>{text}</Text>
      </Pressable>
    );
  }

  function arrow(direction: 'left' | 'right', onPress: () => void, blocked: boolean, name: string) {
    const Icon = direction === 'left' ? ChevronLeft : ChevronRight;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ disabled: blocked }}
        onPress={onPress}
        disabled={blocked}
        style={{
          width: 44,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: blocked ? 0.3 : 1,
        }}
      >
        <Icon size={20} color={colors.ink} />
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Text style={[captionStyle, { flex: 1 }]}>
          {label}
          {requiredMark ? ' *' : ''}
        </Text>
        {monoTag ? (
          <Text style={{ color: colors.inkMuted, fontFamily: FONTS.monoMedium, fontSize: 10 }}>
            {monoTag}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens calendar to select a date"
        accessibilityValue={{ text: display || 'No date selected' }}
        accessibilityState={{ expanded: open && !unavailable, disabled: unavailable }}
        onPress={openCalendar}
        disabled={unavailable}
        style={{
          minHeight: 46,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 10,
          gap: 8,
          backgroundColor: colors.bg,
          borderWidth: 1,
          borderColor: open ? colors.ink : colors.borderStrong,
          opacity: unavailable ? 0.5 : 1,
        }}
      >
        <Text
          style={{
            color: display ? colors.ink : colors.inkMuted,
            fontFamily: FONTS.sansRegular,
            fontSize: 15,
            flex: 1,
          }}
        >
          {display || 'Select date'}
        </Text>
        <CalendarDays size={19} color={colors.inkSecondary} />
      </Pressable>
      {open && !unavailable && (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.borderStrong,
            backgroundColor: colors.surface,
            padding: 8,
            gap: 6,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            {mode === 'years'
              ? arrow(
                  'left',
                  () => setYearPage((y) => Math.max(1, y - 12)),
                  yearPage <= minimum.year - ((minimum.year - 1) % 12),
                  'Previous 12 years',
                )
              : arrow(
                  'left',
                  () => setMonth(previous),
                  mode === 'months' || !previousAllowed || !monthAllowed(previous, min, max),
                  'Previous month',
                )}
            {mode === 'years' ? (
              <Text accessibilityRole="header" style={textStyle}>
                {yearPage} – {Math.min(yearPage + 11, 9999)}
              </Text>
            ) : (
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Choose month, ${MONTHS[month.month - 1]}`}
                  onPress={() => setMode(mode === 'months' ? 'days' : 'months')}
                  style={{ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' }}
                >
                  <Text style={textStyle}>{MONTHS[month.month - 1]}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Choose year, ${month.year}`}
                  onPress={() => {
                    setYearPage(Math.floor((month.year - 1) / 12) * 12 + 1);
                    setMode('years');
                  }}
                  style={{ minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' }}
                >
                  <Text style={textStyle}>{month.year}</Text>
                </Pressable>
              </View>
            )}
            {mode === 'years'
              ? arrow(
                  'right',
                  () => setYearPage((y) => y + 12),
                  yearPage + 12 > maximum.year,
                  'Next 12 years',
                )
              : arrow(
                  'right',
                  () => setMonth(next),
                  mode === 'months' || !nextAllowed || !monthAllowed(next, min, max),
                  'Next month',
                )}
          </View>
          {mode === 'days' ? (
            <>
              <View style={{ flexDirection: 'row' }}>
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
                  <Text
                    key={day}
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      color: colors.inkSecondary,
                      fontFamily: FONTS.sansMedium,
                      fontSize: 11,
                      paddingVertical: 4,
                    }}
                  >
                    {day}
                  </Text>
                ))}
              </View>
              {calendarWeeks(month.year, month.month).map((week, i) => (
                <View key={i} style={{ flexDirection: 'row' }}>
                  {week.map((day, j) =>
                    day ? (
                      cell(
                        String(Number(day.slice(8))),
                        formatCalendarDate(day),
                        () => chooseDate(day),
                        day === value,
                        !dateAllowed(day, min, max),
                        day === today,
                      )
                    ) : (
                      <View key={`empty-${j}`} style={{ flex: 1, margin: 1 }} />
                    ),
                  )}
                </View>
              ))}
            </>
          ) : (
            Array.from({ length: 4 }, (_, row) => (
              <View key={row} style={{ flexDirection: 'row' }}>
                {[0, 1, 2].map((col) => {
                  const index = row * 3 + col;
                  if (mode === 'months') {
                    const candidate = { year: month.year, month: index + 1 };
                    return cell(
                      MONTHS[index]!.slice(0, 3),
                      MONTHS[index]!,
                      () => {
                        setMonth(candidate);
                        setMode('days');
                      },
                      candidate.month === month.month,
                      !monthAllowed(candidate, min, max),
                    );
                  }
                  const year = yearPage + index;
                  return cell(
                    String(year),
                    `Year ${year}`,
                    () => chooseYear(year),
                    year === month.year,
                    year < minimum.year || year > maximum.year,
                  );
                })}
              </View>
            ))
          )}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              borderTopWidth: 1,
              borderTopColor: colors.divider,
              paddingTop: 3,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select today"
              disabled={!dateAllowed(today, min, max)}
              accessibilityState={{ disabled: !dateAllowed(today, min, max) }}
              onPress={() => chooseDate(today)}
              style={{
                padding: 10,
                minHeight: 44,
                justifyContent: 'center',
                opacity: dateAllowed(today, min, max) ? 1 : 0.35,
              }}
            >
              <Text style={textStyle}>Today</Text>
            </Pressable>
            {!requiredMark && value ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Clear ${label}`}
                onPress={() => {
                  onChange('');
                  setOpen(false);
                }}
                style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}
              >
                <Text style={textStyle}>Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close calendar without changing date"
              onPress={() => setOpen(false)}
              style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={textStyle}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/** Recurring monthly card days must stay numeric, not acquire an arbitrary month or year. */
export function DayOfMonthPickerField({
  label,
  value,
  onChange,
  disabled,
}: Pick<DatePickerProps, 'label' | 'value' | 'onChange' | 'disabled'>) {
  const { colors } = useApp();
  const [open, setOpen] = React.useState(false);
  const select = (day: string) => {
    onChange(day);
    setOpen(false);
  };
  return (
    <View style={{ gap: 6 }}>
      <Text
        style={{
          fontFamily: FONTS.sansBold,
          fontSize: 10.5,
          letterSpacing: 1.4,
          textTransform: 'uppercase',
          color: colors.inkSecondary,
        }}
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value ? `Day ${value} of each month` : 'No day selected' }}
        accessibilityState={{ disabled, expanded: open && !disabled }}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setOpen((v) => !v);
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 46,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: open ? colors.ink : colors.borderStrong,
          backgroundColor: colors.bg,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text
          style={{
            color: value ? colors.ink : colors.inkMuted,
            fontFamily: FONTS.sansRegular,
            fontSize: 15,
          }}
        >
          {value ? `Day ${value}` : 'Select day'}
        </Text>
        <CalendarDays size={19} color={colors.inkSecondary} />
      </Pressable>
      {open && !disabled && (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.borderStrong,
            padding: 8,
            gap: 3,
            backgroundColor: colors.surface,
          }}
        >
          {Array.from({ length: 5 }, (_, row) => (
            <View key={row} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 7 }, (_, col) => {
                const day = String(row * 7 + col + 1);
                if (Number(day) > 31) return <View key={day} style={{ flex: 1, margin: 1 }} />;
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="button"
                    accessibilityLabel={`Day ${day} of each month`}
                    accessibilityState={{ selected: value === day }}
                    onPress={() => select(day)}
                    style={{
                      flex: 1,
                      margin: 1,
                      minHeight: 44,
                      justifyContent: 'center',
                      alignItems: 'center',
                      backgroundColor: value === day ? colors.ink : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: FONTS.sansSemiBold,
                        fontSize: 14,
                        color: value === day ? colors.bg : colors.ink,
                      }}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              borderTopWidth: 1,
              borderTopColor: colors.divider,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label}`}
              onPress={() => select('')}
              style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: colors.ink, fontFamily: FONTS.sansSemiBold }}>Clear</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close day picker"
              onPress={() => setOpen(false)}
              style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: colors.ink, fontFamily: FONTS.sansSemiBold }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}
