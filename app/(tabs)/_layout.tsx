import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type ThemeColors } from '@/lib/theme';

const TAB_META: Record<
  string,
  {
    label: string;
    activeIcon: keyof typeof Ionicons.glyphMap;
    inactiveIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: {
    label: 'Recipes',
    activeIcon: 'book',
    inactiveIcon: 'book-outline',
  },
  groups: {
    label: 'Groups',
    activeIcon: 'people',
    inactiveIcon: 'people-outline',
  },
  tags: {
    label: 'Categories',
    activeIcon: 'pricetags',
    inactiveIcon: 'pricetags-outline',
  },
  settings: {
    label: 'Settings',
    activeIcon: 'settings',
    inactiveIcon: 'settings-outline',
  },
};

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={({ state, emitter, navigateToTab, insets: tabInsets }) => (
        <View
          style={[
            styles.barWrap,
            { paddingBottom: Math.max(10, (tabInsets?.bottom ?? insets.bottom) + 4) },
          ]}
        >
          {state.routes.map((route, idx) => {
            const focused = state.index === idx;
            const meta = TAB_META[route.name] ?? {
              label: route.name,
              activeIcon: 'ellipse',
              inactiveIcon: 'ellipse-outline',
            };

            return (
              <Pressable
                key={route.key}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) {
                    navigateToTab(route.key);
                  }
                }}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={meta.label}
              >
                <View
                  style={[
                    styles.iconPill,
                    focused && styles.iconPillActive,
                  ]}
                >
                  <Ionicons
                    name={focused ? meta.activeIcon : meta.inactiveIcon}
                    size={21}
                    color={focused ? colors.onPrimarySoft : colors.textMuted}
                  />
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    focused && styles.tabLabelActive,
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Recipes' }} />
      <Tabs.Screen name="groups" options={{ title: 'Groups' }} />
      <Tabs.Screen name="tags" options={{ title: 'Categories' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    barWrap: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceLow,
      paddingTop: 10,
      paddingHorizontal: 8,
    },
    tabItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    iconPill: {
      width: 64,
      height: 32,
      borderRadius: 16,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconPillActive: {
      backgroundColor: colors.primarySoft,
    },
    tabLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    tabLabelActive: {
      fontWeight: '800',
      color: colors.text,
    },
  });
