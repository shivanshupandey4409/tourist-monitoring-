// components/ui.js - small building blocks so every screen looks and behaves the same
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;

export const TONES = {
  neutral: { background: "#F2F4F7", foreground: colors.textSecondary },
  primary: { background: colors.primarySoft, foreground: colors.primaryDark },
  success: { background: colors.successSoft, foreground: colors.success },
  warning: { background: colors.warningSoft, foreground: colors.warning },
  danger: { background: colors.dangerSoft, foreground: colors.dangerDark },
};

/** Page container. `insetTop` adds the status-bar inset (off for screens with a navigation header). */
export function Screen({ children, scroll = true, insetTop = true, refreshControl, contentStyle }) {
  const insets = useSafeAreaInsets();
  const padding = { paddingTop: (insetTop ? insets.top : 0) + spacing.lg, paddingHorizontal: spacing.lg };
  if (!scroll) return <View style={[styles.screen, padding, contentStyle]}>{children}</View>;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[padding, styles.scrollBottom, contentStyle]}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function ScreenHeader({ title, subtitle, right }) {
  return (
    <View style={styles.header}>
      <View style={styles.flex}>
        <Text style={styles.headerTitle} accessibilityRole="header">{title}</Text>
        {!!subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const BUTTON_VARIANTS = {
  primary: { background: colors.primary, foreground: colors.white, border: colors.primary },
  danger: { background: colors.danger, foreground: colors.white, border: colors.danger },
  secondary: { background: colors.surface, foreground: colors.text, border: colors.borderStrong },
  ghost: { background: "transparent", foreground: colors.primary, border: "transparent" },
  // white button on a red card
  inverse: { background: colors.white, foreground: colors.dangerDark, border: colors.white },
  dangerOutline: { background: colors.surface, foreground: colors.danger, border: colors.borderStrong },
};

/**
 * @param {{ title: string, onPress?: () => void, variant?: "primary"|"danger"|"secondary"|"ghost"|"inverse"|"dangerOutline",
 *   icon?: any, loading?: boolean, disabled?: boolean, size?: "md"|"sm", style?: any, accessibilityLabel?: string }} props
 */
export function Button({ title, onPress, variant = "primary", icon, loading = false, disabled = false, size = "md", style, accessibilityLabel }) {
  const v = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const isDisabled = disabled || loading;
  const small = size === "sm";
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.background, borderColor: v.border },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.foreground} />
      ) : (
        <>
          {!!icon && <Ionicons name={icon} size={small ? 16 : 18} color={v.foreground} />}
          <Text style={[styles.buttonText, small && styles.buttonTextSmall, { color: v.foreground }]} numberOfLines={1}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** @param {{ name: any, color?: string, background?: string, size?: number }} props */
export function IconBadge({ name, color = colors.primary, background = colors.primarySoft, size = 40 }) {
  return (
    <View style={[styles.iconBadge, { width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: background }]}>
      <Ionicons name={name} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

export function ListItem({
  icon,
  iconColor,
  iconBackground,
  title,
  subtitle,
  value,
  right,
  onPress,
  showChevron,
  destructive = false,
  isLast = false,
  accessibilityLabel,
}) {
  const chevron = showChevron ?? Boolean(onPress);
  const body = (
    <>
      {!!icon && <IconBadge name={icon} color={iconColor} background={iconBackground} size={36} />}
      <View style={styles.listText}>
        <Text style={[styles.listTitle, destructive && styles.destructive]} numberOfLines={2}>{title}</Text>
        {!!subtitle && <Text style={styles.listSubtitle}>{subtitle}</Text>}
      </View>
      {!!value && <Text style={styles.listValue} numberOfLines={1}>{value}</Text>}
      {right}
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.placeholder} />}
    </>
  );
  const rowStyle = [styles.listItem, !isLast && styles.listDivider];
  if (!onPress) return <View style={rowStyle}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      style={({ pressed }) => [rowStyle, pressed && styles.listPressed]}
    >
      {body}
    </Pressable>
  );
}

/** A titled white group of rows (ListItems get dividers automatically). */
export function Section({ title, footer, children, style }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.section, style]}>
      {!!title && <Text style={styles.sectionTitle}>{title}</Text>}
      <View style={styles.sectionCard}>
        {items.map((child, index) =>
          React.isValidElement(child) && child.type === ListItem ? React.cloneElement(child, { isLast: index === items.length - 1 }) : child
        )}
      </View>
      {!!footer && <Text style={styles.sectionFooter}>{footer}</Text>}
    </View>
  );
}

export function SectionTitle({ children, style }) {
  return <Text style={[styles.sectionTitle, style]}>{children}</Text>;
}

export function Badge({ label, tone = "neutral", icon }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <View style={[styles.badge, { backgroundColor: t.background }]}>
      {!!icon && <Ionicons name={icon} size={12} color={t.foreground} />}
      <Text style={[styles.badgeText, { color: t.foreground }]}>{label}</Text>
    </View>
  );
}

export function Field({ label, error, hint, right, style, multiline = false, onFocus, onBlur, editable = true, ...inputProps }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, style]}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <View
        style={[
          styles.inputWrap,
          multiline && styles.inputWrapMultiline,
          focused && styles.inputFocused,
          !!error && styles.inputError,
          !editable && styles.inputReadonly,
        ]}
      >
        <TextInput
          style={[styles.input, multiline && styles.inputMultiline]}
          placeholderTextColor={colors.placeholder}
          multiline={multiline}
          editable={editable}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...inputProps}
        />
        {right}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function SegmentedControl({ options, value, onChange }) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** @param {{ icon?: any, title?: string, text?: string, action?: any }} props */
export function EmptyState({ icon, title, text, action }) {
  return (
    <View style={styles.empty}>
      {!!icon && <IconBadge name={icon} size={52} />}
      {!!title && <Text style={styles.emptyTitle}>{title}</Text>}
      {!!text && <Text style={styles.emptyText}>{text}</Text>}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  scrollBottom: { paddingBottom: spacing.xxxl },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.xl },
  headerTitle: { fontSize: font.xxl, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  headerSubtitle: { marginTop: 2, fontSize: font.md, color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.sm },
  buttonText: { fontSize: font.md, fontWeight: "600" },
  buttonTextSmall: { fontSize: font.sm },
  iconBadge: { alignItems: "center", justifyContent: "center" },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
  },
  listDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  listPressed: { backgroundColor: "#F9FAFB" },
  listText: { flex: 1 },
  listTitle: { fontSize: font.md, fontWeight: "500", color: colors.text },
  listSubtitle: { marginTop: 2, fontSize: font.sm, color: colors.textSecondary, lineHeight: 18 },
  listValue: { maxWidth: "45%", fontSize: font.sm, color: colors.textSecondary },
  destructive: { color: colors.danger },
  section: { marginBottom: spacing.xl },
  sectionTitle: {
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
    fontSize: font.xs,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  sectionCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  sectionFooter: { marginTop: spacing.sm, marginHorizontal: spacing.xs, fontSize: font.sm, color: colors.textMuted, lineHeight: 18 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
  },
  badgeText: { fontSize: font.xs, fontWeight: "600" },
  field: { marginBottom: spacing.lg },
  fieldLabel: { marginBottom: 6, fontSize: font.sm, fontWeight: "500", color: colors.text },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  inputWrapMultiline: { alignItems: "flex-start", paddingVertical: spacing.sm },
  inputFocused: { borderColor: colors.primary },
  inputError: { borderColor: colors.danger },
  inputReadonly: { backgroundColor: "#F9FAFB" },
  input: { flex: 1, fontSize: font.md, color: colors.text, paddingVertical: spacing.sm },
  inputMultiline: { minHeight: 80, textAlignVertical: "top" },
  fieldError: { marginTop: 6, fontSize: font.sm, color: colors.danger },
  fieldHint: { marginTop: 6, fontSize: font.sm, color: colors.textMuted },
  segmented: { flexDirection: "row", padding: 3, borderRadius: radius.md, backgroundColor: "#EEF0F3" },
  segment: { flex: 1, alignItems: "center", paddingVertical: spacing.sm, borderRadius: radius.sm },
  segmentActive: { backgroundColor: colors.surface, ...theme.shadow.card },
  segmentText: { fontSize: font.sm, fontWeight: "500", color: colors.textSecondary },
  segmentTextActive: { color: colors.text, fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl, gap: spacing.sm },
  emptyTitle: { marginTop: spacing.sm, fontSize: font.lg, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyText: { fontSize: font.md, color: colors.textSecondary, textAlign: "center", lineHeight: 21 },
});
