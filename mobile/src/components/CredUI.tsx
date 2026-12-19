import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useApp } from '@/context/AppContext';
import { formatPaise } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';

/** CRED Uppercase Tracked Micro-Kicker */
export function Kicker({
  children,
  style,
  color,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  color?: string;
}) {
  const { colors } = useApp();
  return (
    <Text
      style={[
        {
          fontFamily: FONTS.monoBold,
          fontSize: 10,
          letterSpacing: 1.8,
          textTransform: 'uppercase',
          color: color ?? colors.inkMuted,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Editorial Serif Heading (Playfair Display) */
export function EditorialHeading({
  children,
  size = 26,
  style,
}: {
  children: React.ReactNode;
  size?: number;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useApp();
  return (
    <Text
      style={[
        {
          fontFamily: FONTS.serifBold,
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          letterSpacing: -0.5,
          color: colors.ink,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Tabular Monospace INR Money Display */
export function MoneyText({
  paise,
  showSign = false,
  tone = 'default',
  size = 15,
  serif = false,
  style,
}: {
  paise: number;
  showSign?: boolean;
  tone?: 'default' | 'income' | 'expense' | 'warning' | 'muted' | 'auto';
  size?: number;
  serif?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { colors, showPaise } = useApp();
  const resolvedTone =
    tone === 'auto' ? (paise > 0 ? 'income' : paise < 0 ? 'expense' : 'default') : tone;

  const colorMap = {
    default: colors.ink,
    income: colors.income,
    expense: colors.expense,
    warning: colors.warning,
    muted: colors.inkSecondary,
  };

  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[
        {
          fontFamily: serif ? FONTS.serifBold : FONTS.monoBold,
          fontSize: size,
          color: colorMap[resolvedTone],
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {formatPaise(paise, { showDecimals: showPaise, showSign })}
    </Text>
  );
}

/** CRED NeoPOP 3D-Plinth Button with Tactile Depression + Haptics */
export function NeoPopButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useApp();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'secondary'
        ? colors.surface
        : variant === 'danger'
          ? 'rgba(232,110,120,0.12)'
          : 'transparent';

  const fg =
    variant === 'primary'
      ? colors.primaryInk
      : variant === 'danger'
        ? colors.danger
        : colors.ink;

  const border =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : colors.borderStrong;

  const plinthColor =
    variant === 'primary'
      ? colors.plinth
      : variant === 'secondary'
        ? colors.plinthSubtle
        : null;

  const height = size === 'sm' ? 38 : 48;

  return (
    <View style={[plinthColor ? { paddingRight: 3, paddingBottom: 3 } : null, style]}>
      {plinthColor && !isDisabled && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              top: 3,
              left: 3,
              backgroundColor: plinthColor,
            },
          ]}
        />
      )}
      <Pressable
        disabled={isDisabled}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onPress();
        }}
        style={({ pressed }) => [
          {
            height,
            paddingHorizontal: size === 'sm' ? 14 : 20,
            backgroundColor: bg,
            borderWidth: 1,
            borderColor: border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: isDisabled ? 0.45 : 1,
            transform:
              pressed && plinthColor && !isDisabled
                ? [{ translateX: 2 }, { translateY: 2 }]
                : [{ translateX: 0 }, { translateY: 0 }],
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          <>
            {icon}
            <Text
              style={{
                fontFamily: FONTS.sansBold,
                fontSize: size === 'sm' ? 11 : 12,
                letterSpacing: 1.5,
                textTransform: 'uppercase',
                color: fg,
              }}
            >
              {title}
            </Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

/** Sharp CRED 0px Card Container */
export function CredCard({
  children,
  accentCorners = false,
  style,
}: {
  children: React.ReactNode;
  accentCorners?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useApp();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: accentCorners ? colors.borderStrong : colors.border,
          position: 'relative',
        },
        style,
      ]}
    >
      {accentCorners && (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -1,
              left: -1,
              width: 12,
              height: 12,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderColor: colors.ink,
              zIndex: 5,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: -1,
              right: -1,
              width: 12,
              height: 12,
              borderBottomWidth: 2,
              borderRightWidth: 2,
              borderColor: colors.ink,
              zIndex: 5,
            }}
          />
        </>
      )}
      {children}
    </View>
  );
}

/** Sharp CRED Badge */
export function CredBadge({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: 'default' | 'muted' | 'success' | 'warning' | 'danger';
}) {
  const { colors } = useApp();
  const map = {
    default: { bg: colors.ink, fg: colors.bg, border: colors.ink },
    muted: { bg: colors.bg, fg: colors.inkSecondary, border: colors.border },
    success: { bg: 'rgba(102,191,148,0.12)', fg: colors.income, border: colors.income },
    warning: { bg: 'rgba(227,175,84,0.12)', fg: colors.warning, border: colors.warning },
    danger: { bg: 'rgba(232,110,120,0.12)', fg: colors.danger, border: colors.danger },
  }[tone];

  return (
    <View
      style={{
        backgroundColor: map.bg,
        borderWidth: 1,
        borderColor: map.border,
        paddingHorizontal: 7,
        paddingVertical: 3,
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{
          fontFamily: FONTS.monoBold,
          fontSize: 9.5,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          color: map.fg,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Sharp CRED Text Input */
export function CredInput({
  label,
  monoTag,
  requiredMark,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  monoTag?: string;
  requiredMark?: boolean;
}) {
  const { colors } = useApp();
  const [focused, setFocused] = React.useState(false);

  return (
    <View style={{ gap: 6 }}>
      {label && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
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
            {requiredMark ? ' *' : ''}
          </Text>
          {monoTag && <Kicker>{monoTag}</Kicker>}
        </View>
      )}
      <TextInput
        placeholderTextColor={colors.inkMuted}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            minHeight: 46,
            paddingHorizontal: 14,
            paddingVertical: 11,
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: focused ? colors.ink : colors.borderStrong,
            color: colors.ink,
            fontFamily: FONTS.sansRegular,
            fontSize: 15,
          },
          style,
        ]}
        {...props}
      />
    </View>
  );
}

/** Native Toast Banner */
export function ToastOverlay() {
  const { toast, colors } = useApp();
  if (!toast) return null;

  const borderColor =
    toast.tone === 'danger'
      ? colors.danger
      : toast.tone === 'success'
        ? colors.income
        : colors.borderStrong;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 58,
        left: 16,
        right: 16,
        zIndex: 999,
      }}
    >
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor,
          paddingHorizontal: 16,
          paddingVertical: 13,
          shadowColor: '#000',
          shadowOffset: { width: 4, height: 4 },
          shadowOpacity: 0.45,
          shadowRadius: 0,
        }}
      >
        <Text
          style={{
            fontFamily: FONTS.sansBold,
            fontSize: 12,
            letterSpacing: 0.8,
            textTransform: 'uppercase',
            color: colors.ink,
          }}
        >
          {toast.text}
        </Text>
      </View>
    </View>
  );
}

/** Sharp Empty State */
export function EmptyBox({
  title,
  description,
  actionTitle,
  onAction,
}: {
  title: string;
  description: string;
  actionTitle?: string;
  onAction?: () => void;
}) {
  const { colors } = useApp();
  return (
    <CredCard style={{ padding: 28, alignItems: 'center', gap: 10 }}>
      <EditorialHeading size={19} style={{ textAlign: 'center' }}>
        {title}
      </EditorialHeading>
      <Text
        style={{
          fontFamily: FONTS.sansRegular,
          fontSize: 13,
          lineHeight: 19,
          color: colors.inkSecondary,
          textAlign: 'center',
        }}
      >
        {description}
      </Text>
      {actionTitle && onAction && (
        <View style={{ marginTop: 8 }}>
          <NeoPopButton title={actionTitle} onPress={onAction} size="sm" />
        </View>
      )}
    </CredCard>
  );
}
