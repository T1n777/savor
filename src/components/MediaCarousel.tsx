import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import type { RecipeMedia, SignedMediaUrl } from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface MediaCarouselProps {
  media: RecipeMedia[];
  signedUrls: Record<string, SignedMediaUrl>;
  height?: number;
  inset?: number;
}

function VideoSlide({
  uri,
  width,
  height,
}: {
  uri: string;
  width: number;
  height: number;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={{ width, height, backgroundColor: '#000000' }}
      nativeControls
      contentFit="contain"
    />
  );
}

export function MediaCarousel({
  media,
  signedUrls,
  height = 240,
  inset = 18,
}: MediaCarouselProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const slideWidth = SCREEN_WIDTH - inset * 2;

  if (media.length === 0) {
    return (
      <View style={[styles.empty, { height: 140, marginHorizontal: inset }]}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name="restaurant-outline" size={26} color={colors.textMuted} />
        </View>
        <Text style={styles.emptyText}>No photos or videos added</Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, { marginHorizontal: inset }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / slideWidth);
          setActiveIndex(idx);
          setPlayingId(null);
        }}
      >
        {media.map((item) => {
          const signed = signedUrls[item.id];
          if (item.status === 'uploading') {
            return (
              <View key={item.id} style={[styles.placeholder, { width: slideWidth, height }]}>
                <ActivityIndicator color={colors.primary} size="large" />
                <Text style={styles.placeholderText}>Uploading {item.type}…</Text>
              </View>
            );
          }

          if (item.status === 'failed') {
            return (
              <View key={item.id} style={[styles.placeholder, { width: slideWidth, height }]}>
                <Ionicons name="alert-circle-outline" size={34} color={colors.danger} />
                <Text style={styles.placeholderText}>Upload failed</Text>
              </View>
            );
          }

          if (!signed) {
            return (
              <View key={item.id} style={[styles.placeholder, { width: slideWidth, height }]}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.placeholderText}>Loading {item.type}…</Text>
              </View>
            );
          }

          if (item.type === 'video') {
            if (playingId === item.id) {
              return (
                <VideoSlide
                  key={item.id}
                  uri={signed.url}
                  width={slideWidth}
                  height={height}
                />
              );
            }
            return (
              <Pressable
                key={item.id}
                onPress={() => setPlayingId(item.id)}
                style={{ width: slideWidth, height, backgroundColor: '#121215' }}
              >
                {signed.thumbUrl ? (
                  <Image
                    source={{ uri: signed.thumbUrl }}
                    style={{ width: slideWidth, height }}
                    contentFit="cover"
                  />
                ) : null}
                <View style={styles.playOverlay}>
                  <View style={styles.playSquircle}>
                    <Ionicons name="play" size={26} color={colors.onPrimary} />
                  </View>
                  <Text style={styles.playLabel}>Tap to stream video</Text>
                </View>
              </Pressable>
            );
          }

          return (
            <Image
              key={item.id}
              source={{ uri: signed.url }}
              style={{ width: slideWidth, height, backgroundColor: colors.surface }}
              contentFit="cover"
              cachePolicy="disk"
            />
          );
        })}
      </ScrollView>

      {media.length > 1 ? (
        <View style={styles.dots}>
          {media.map((m, idx) => (
            <View
              key={m.id}
              style={[styles.dot, idx === activeIndex && styles.dotActive]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      position: 'relative',
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    empty: {
      backgroundColor: colors.surface,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    emptyIconCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: '600',
    },
    placeholder: {
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    placeholderText: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: '600',
    },
    playOverlay: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.34)',
      gap: 10,
    },
    playSquircle: {
      width: 62,
      height: 62,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingLeft: 3,
    },
    playLabel: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    dots: {
      position: 'absolute',
      bottom: 12,
      alignSelf: 'center',
      flexDirection: 'row',
      gap: 6,
      backgroundColor: 'rgba(0,0,0,0.45)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    dotActive: {
      backgroundColor: '#FFFFFF',
      width: 16,
    },
  });
