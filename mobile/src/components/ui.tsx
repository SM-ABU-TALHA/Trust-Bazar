import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, spacing, text } from '@/lib/theme';

export function Screen(props: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  const { children, scroll = true, padded = true, edges = ['top', 'bottom'] } = props;
  const body = (
    <View style={[styles.body, padded && styles.bodyPadded]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

export function Heading(props: { children: ReactNode; subtitle?: string }) {
  return (
    <View style={styles.heading}>
      <Text style={text.h1}>{props.children}</Text>
      {props.subtitle ? <Text style={[text.caption, styles.subtitle]}>{props.subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle(props: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={text.h2}>{props.children}</Text>
      {props.action}
    </View>
  );
}

export function Card(props: { children: ReactNode; tone?: 'default' | 'muted' | 'danger' }) {
  const tone = props.tone ?? 'default';
  return (
    <View
      style={[
        styles.card,
        tone === 'muted' && styles.cardMuted,
        tone === 'danger' && styles.cardDanger,
      ]}
    >
      {props.children}
    </View>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const variant = props.variant ?? 'primary';
  const disabled = props.disabled || props.loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(props.loading) }}
      onPress={props.onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        props.small && styles.buttonSmall,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'danger' && styles.buttonDanger,
        (pressed || disabled) && styles.buttonPressed,
      ]}
    >
      {props.loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? '#fff' : colors.brand700} />
      ) : (
        <Text
          style={[
            styles.buttonLabel,
            (variant === 'primary' || variant === 'danger') && styles.buttonLabelLight,
            variant === 'ghost' && styles.buttonLabelGhost,
            props.small && styles.buttonLabelSmall,
          ]}
        >
          {props.label}
        </Text>
      )}
    </Pressable>
  );
}

export function TextField(
  props: TextInputProps & { label: string; error?: string | null },
) {
  const { label, error, style, ...rest } = props;
  return (
    <View style={styles.field}>
      <Text style={text.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.ink400}
        style={[styles.input, style]}
        {...rest}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Badge(props: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'brand' }) {
  const tone = props.tone ?? 'neutral';
  const palette = {
    neutral: { bg: colors.ink100, fg: colors.ink700 },
    success: { bg: colors.success50, fg: colors.success700 },
    warning: { bg: colors.accent50, fg: colors.accent700 },
    danger: { bg: colors.danger50, fg: colors.danger700 },
    brand: { bg: colors.brand100, fg: colors.brand700 },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeLabel, { color: palette.fg }]}>{props.label}</Text>
    </View>
  );
}

export function Notice(props: { children: ReactNode; tone?: 'info' | 'danger' | 'success' }) {
  const tone = props.tone ?? 'info';
  return (
    <View
      style={[
        styles.notice,
        tone === 'danger' && styles.noticeDanger,
        tone === 'success' && styles.noticeSuccess,
      ]}
    >
      <Text
        style={[
          styles.noticeText,
          tone === 'danger' && { color: colors.danger700 },
          tone === 'success' && { color: colors.success700 },
        ]}
      >
        {props.children}
      </Text>
    </View>
  );
}

export function EmptyState(props: { title: string; description?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{props.title}</Text>
      {props.description ? <Text style={[text.caption, styles.emptyText]}>{props.description}</Text> : null}
      {props.action ? <View style={styles.emptyAction}>{props.action}</View> : null}
    </View>
  );
}

export function Loading(props: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.brand600} />
      <Text style={text.caption}>{props.label ?? 'Loading…'}</Text>
    </View>
  );
}

export function KeyValue(props: { label: string; value: string }) {
  return (
    <View style={styles.keyValue}>
      <Text style={text.caption}>{props.label}</Text>
      <Text style={styles.keyValueText}>{props.value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ink50 },
  scroll: { paddingBottom: spacing.xxl },
  body: { flex: 1, gap: spacing.lg },
  bodyPadded: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  heading: { gap: spacing.xs },
  subtitle: { marginTop: 2 },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardMuted: { backgroundColor: colors.surfaceMuted },
  cardDanger: { backgroundColor: colors.danger50, borderColor: '#fecaca' },
  button: {
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: spacing.md },
  buttonPrimary: { backgroundColor: colors.brand600 },
  buttonSecondary: { backgroundColor: colors.brand50, borderWidth: 1, borderColor: colors.brand200 },
  buttonGhost: { backgroundColor: 'transparent' },
  buttonDanger: { backgroundColor: colors.danger600 },
  buttonPressed: { opacity: 0.7 },
  buttonLabel: { fontSize: 15, fontWeight: '600', color: colors.brand700 },
  buttonLabelLight: { color: '#fff' },
  buttonLabelGhost: { color: colors.ink600 },
  buttonLabelSmall: { fontSize: 13 },
  field: { gap: spacing.xs },
  input: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.ink900,
  },
  fieldError: { color: colors.danger600, fontSize: 12 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  badgeLabel: { fontSize: 11, fontWeight: '700' },
  notice: {
    backgroundColor: colors.brand50,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noticeDanger: { backgroundColor: colors.danger50 },
  noticeSuccess: { backgroundColor: colors.success50 },
  noticeText: { fontSize: 13, color: colors.ink700, lineHeight: 19 },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.ink800 },
  emptyText: { textAlign: 'center' },
  emptyAction: { marginTop: spacing.sm },
  loading: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  keyValue: { gap: 2, minWidth: 120 },
  keyValueText: { fontSize: 14, fontWeight: '600', color: colors.ink800 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
});
