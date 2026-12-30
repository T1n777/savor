import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { M3SheetHandle } from '@/components/M3Primitives';
import {
  hexToHsl,
  hslToHex,
  isValidHexColor,
  normalizeHexColor,
} from '@/lib/colorUtils';
import {
  CATEGORY_EMOJI_SUGGESTIONS,
  TAG_COLOR_SWATCHES,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

const HUE_SEGMENTS = Array.from({ length: 36 }, (_, idx) => idx * 10);
const LIGHTNESS_SEGMENTS = Array.from({ length: 20 }, (_, idx) =>
  Math.round(24 + (idx / 19) * 44),
);

export interface CategoryEditorFormProps {
  initialName?: string;
  initialColor?: string;
  initialEmoji?: string | null;
  submitLabel?: string;
  onCancel: () => void;
  onSave: (data: {
    name: string;
    color: string;
    emoji: string | null;
  }) => Promise<void>;
}

export function CategoryEditorForm({
  initialName = '',
  initialColor = TAG_COLOR_SWATCHES[0],
  initialEmoji = null,
  submitLabel = 'Save Category',
  onCancel,
  onSave,
}: CategoryEditorFormProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const startColor = normalizeHexColor(initialColor, TAG_COLOR_SWATCHES[0]);
  const startHsl = hexToHsl(startColor);

  const [name, setName] = useState(initialName);
  const [emoji, setEmoji] = useState<string>(initialEmoji?.trim() ?? '');
  const [hue, setHue] = useState<number>(startHsl.h);
  const [saturation, setSaturation] = useState<number>(
    startHsl.s < 15 ? 72 : startHsl.s,
  );
  const [lightness, setLightness] = useState<number>(
    Math.max(24, Math.min(68, startHsl.l)),
  );
  const [hexInput, setHexInput] = useState<string>(startColor);
  const [hueWidth, setHueWidth] = useState(0);
  const [lightWidth, setLightWidth] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clean = normalizeHexColor(initialColor, TAG_COLOR_SWATCHES[0]);
    const hsl = hexToHsl(clean);
    setName(initialName);
    setEmoji(initialEmoji?.trim() ?? '');
    setHue(hsl.h);
    setSaturation(hsl.s < 15 ? 72 : hsl.s);
    setLightness(Math.max(24, Math.min(68, hsl.l)));
    setHexInput(clean);
    setError(null);
  }, [initialName, initialColor, initialEmoji]);

  const activeColor = useMemo(
    () =>
      isValidHexColor(hexInput)
        ? hexInput.trim().toUpperCase()
        : hslToHex(hue, saturation, lightness),
    [hexInput, hue, saturation, lightness],
  );

  function applyHsl(nextH: number, nextS: number, nextL: number) {
    const clampedH = Math.max(0, Math.min(359, Math.round(nextH)));
    const clampedS = Math.max(20, Math.min(95, Math.round(nextS)));
    const clampedL = Math.max(24, Math.min(68, Math.round(nextL)));
    setHue(clampedH);
    setSaturation(clampedS);
    setLightness(clampedL);
    setHexInput(hslToHex(clampedH, clampedS, clampedL));
  }

  function selectColorHex(hex: string) {
    const clean = normalizeHexColor(hex, activeColor);
    const hsl = hexToHsl(clean);
    setHue(hsl.h);
    setSaturation(hsl.s < 10 ? 20 : hsl.s);
    setLightness(Math.max(24, Math.min(68, hsl.l)));
    setHexInput(clean);
  }

  function handleHexTyping(raw: string) {
    const formatted = raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`;
    setHexInput(formatted);
    if (/^#[0-9A-F]{6}$/.test(formatted)) {
      const hsl = hexToHsl(formatted);
      setHue(hsl.h);
      setSaturation(hsl.s);
      setLightness(Math.max(20, Math.min(75, hsl.l)));
    }
  }

  function handleHueTouch(locationX: number) {
    if (hueWidth <= 0) return;
    const ratio = Math.max(0, Math.min(1, locationX / hueWidth));
    applyHsl(ratio * 359, Math.max(65, saturation), lightness);
  }

  function handleLightnessTouch(locationX: number) {
    if (lightWidth <= 0) return;
    const ratio = Math.max(0, Math.min(1, locationX / lightWidth));
    const nextL = 24 + ratio * 44;
    applyHsl(hue, Math.max(65, saturation), nextL);
  }

  async function handleSubmit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a category name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: trimmed,
        color: activeColor,
        emoji: emoji.trim() ? emoji.trim() : null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category.');
    } finally {
      setSaving(false);
    }
  }

  const hueRatio = hue / 359;
  const lightRatio = Math.max(0, Math.min(1, (lightness - 24) / 44));
  const cleanEmoji = emoji.trim();
  const previewLabel = [cleanEmoji, name.trim() || 'Category Name']
    .filter(Boolean)
    .join(' ');

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.formScroll}
    >
      {/* Live Preview */}
      <View style={styles.previewBox}>
        <View
          style={[
            styles.previewIconBox,
            {
              backgroundColor: withAlpha(activeColor, isDark ? '3D' : '24'),
            },
          ]}
        >
          {cleanEmoji ? (
            <Text style={styles.previewEmoji}>{cleanEmoji}</Text>
          ) : (
            <View style={[styles.previewDot, { backgroundColor: activeColor }]} />
          )}
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.previewHint}>LIVE PREVIEW</Text>
          <View
            style={[
              styles.previewPill,
              {
                backgroundColor: withAlpha(activeColor, isDark ? '3D' : '22'),
              },
            ]}
          >
            {!cleanEmoji ? (
              <View style={[styles.smallDot, { backgroundColor: activeColor }]} />
            ) : null}
            <Text style={styles.previewPillText}>{previewLabel}</Text>
          </View>
        </View>
      </View>

      {/* Category Name */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>CATEGORY NAME</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Breakfast, Kids, Festival"
          placeholderTextColor={colors.textMuted}
          value={name}
          onChangeText={setName}
        />
      </View>

      {/* Emoji Picker */}
      <View style={styles.fieldGroup}>
        <View style={styles.rowBetween}>
          <Text style={styles.fieldLabel}>EMOJI (OPTIONAL)</Text>
          {cleanEmoji ? (
            <Pressable onPress={() => setEmoji('')} hitSlop={8}>
              <Text style={styles.clearLink}>Remove emoji</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.emojiInputRow}>
          <TextInput
            style={styles.emojiInput}
            placeholder="🍛"
            placeholderTextColor={colors.textMuted}
            value={emoji}
            onChangeText={(txt) => setEmoji(txt.trim())}
            maxLength={8}
          />
          <Text style={styles.helperText}>
            Type any emoji from your keyboard or tap a quick suggestion:
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.emojiList}>
            {CATEGORY_EMOJI_SUGGESTIONS.map((em) => {
              const selected = cleanEmoji === em;
              return (
                <Pressable
                  key={em}
                  onPress={() => setEmoji(selected ? '' : em)}
                  style={[
                    styles.emojiChip,
                    selected && styles.emojiChipSelected,
                  ]}
                >
                  <Text style={styles.emojiChipText}>{em}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* Custom Color Picker */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>CUSTOM COLOR</Text>

        {/* Hue Spectrum Slider */}
        <Text style={styles.sliderCaption}>Hue (tap or drag across spectrum)</Text>
        <View
          style={styles.sliderTrack}
          onLayout={(e) => setHueWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => handleHueTouch(e.nativeEvent.locationX)}
          onResponderMove={(e) => handleHueTouch(e.nativeEvent.locationX)}
        >
          <View style={styles.segmentsRow} pointerEvents="none">
            {HUE_SEGMENTS.map((h) => (
              <View
                key={h}
                style={{
                  flex: 1,
                  backgroundColor: hslToHex(h, 78, 48),
                }}
              />
            ))}
          </View>
          {hueWidth > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.sliderThumb,
                {
                  left: Math.max(3, Math.min(hueWidth - 29, hueRatio * hueWidth - 13)),
                  backgroundColor: hslToHex(hue, 78, 48),
                },
              ]}
            />
          ) : null}
        </View>

        {/* Shade / Lightness Slider */}
        <Text style={styles.sliderCaption}>Shade (deep to bright)</Text>
        <View
          style={styles.sliderTrack}
          onLayout={(e) => setLightWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => handleLightnessTouch(e.nativeEvent.locationX)}
          onResponderMove={(e) => handleLightnessTouch(e.nativeEvent.locationX)}
        >
          <View style={styles.segmentsRow} pointerEvents="none">
            {LIGHTNESS_SEGMENTS.map((l) => (
              <View
                key={l}
                style={{
                  flex: 1,
                  backgroundColor: hslToHex(hue, Math.max(65, saturation), l),
                }}
              />
            ))}
          </View>
          {lightWidth > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.sliderThumb,
                {
                  left: Math.max(3, Math.min(lightWidth - 29, lightRatio * lightWidth - 13)),
                  backgroundColor: activeColor,
                },
              ]}
            />
          ) : null}
        </View>

        {/* Hex input + Presets */}
        <View style={styles.hexRow}>
          <View style={[styles.hexPreview, { backgroundColor: activeColor }]} />
          <TextInput
            style={styles.hexInput}
            value={hexInput}
            onChangeText={handleHexTyping}
            autoCapitalize="characters"
            maxLength={7}
            placeholder="#C85A32"
            placeholderTextColor={colors.textMuted}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.presetRow}>
              {TAG_COLOR_SWATCHES.map((hex) => {
                const selected = activeColor.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    onPress={() => selectColorHex(hex)}
                    style={[
                      styles.presetSwatch,
                      { backgroundColor: hex },
                      selected && styles.presetSwatchSelected,
                    ]}
                  />
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable style={styles.cancelBtn} onPress={onCancel}>
          <Text style={styles.cancelBtnText}>Cancel</Text>
        </Pressable>
        <Pressable
          style={[styles.saveBtn, saving && styles.disabled]}
          disabled={saving}
          onPress={() => void handleSubmit()}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving…' : submitLabel}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

interface CategoryEditorModalProps extends Omit<CategoryEditorFormProps, 'onCancel'> {
  visible: boolean;
  title: string;
  onClose: () => void;
}

export function CategoryEditorModal({
  visible,
  title,
  onClose,
  ...formProps
}: CategoryEditorModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <M3SheetHandle />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} style={styles.closeCircle} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <CategoryEditorForm {...formProps} onCancel={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 24,
      maxHeight: '91%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.text,
    },
    closeCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formScroll: {
      gap: 16,
      paddingBottom: 8,
    },
    previewBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 14,
      borderRadius: 22,
      backgroundColor: colors.surfaceLow,
    },
    previewIconBox: {
      width: 48,
      height: 48,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewEmoji: {
      fontSize: 23,
    },
    previewDot: {
      width: 18,
      height: 18,
      borderRadius: 9,
    },
    previewHint: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1,
      color: colors.textMuted,
    },
    previewPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      borderRadius: 999,
      paddingHorizontal: 13,
      paddingVertical: 6,
    },
    smallDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    previewPillText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    fieldGroup: {
      gap: 8,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    fieldLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      color: colors.textMuted,
    },
    clearLink: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    input: {
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 13,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.surfaceLow,
    },
    emojiInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    emojiInput: {
      width: 56,
      height: 50,
      borderRadius: 18,
      textAlign: 'center',
      fontSize: 22,
      color: colors.text,
      backgroundColor: colors.surfaceLow,
    },
    helperText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textMuted,
    },
    emojiList: {
      flexDirection: 'row',
      gap: 6,
      paddingVertical: 2,
    },
    emojiChip: {
      width: 44,
      height: 44,
      borderRadius: 16,
      backgroundColor: colors.surfaceLow,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emojiChipSelected: {
      backgroundColor: colors.primarySoft,
    },
    emojiChipText: {
      fontSize: 20,
    },
    sliderCaption: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    sliderTrack: {
      height: 34,
      borderRadius: 17,
      overflow: 'hidden',
      justifyContent: 'center',
      position: 'relative',
    },
    segmentsRow: {
      ...StyleSheet.absoluteFill,
      flexDirection: 'row',
    },
    sliderThumb: {
      position: 'absolute',
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      elevation: 3,
    },
    hexRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    hexPreview: {
      width: 38,
      height: 38,
      borderRadius: 14,
    },
    hexInput: {
      width: 100,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 13,
      fontWeight: '700',
      fontFamily: 'monospace',
      color: colors.text,
      backgroundColor: colors.surfaceLow,
    },
    presetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 2,
    },
    presetSwatch: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 2.5,
      borderColor: 'transparent',
    },
    presetSwatchSelected: {
      borderColor: colors.text,
    },
    error: {
      fontSize: 12,
      color: colors.danger,
      fontWeight: '600',
    },
    actions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
    cancelBtn: {
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textMuted,
    },
    saveBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
    disabled: {
      opacity: 0.6,
    },
  });
