import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MascotArt, type Mood } from '../../components';
import { colors, font, space } from '../../theme';

const MOODS: Mood[] = ['happy', 'wave', 'think', 'cheer', 'oops', 'sleepy', 'planning', 'cooking', 'saving', 'eating', 'grocery', 'healthy'];

/** Dev-only sheet of every Tiffin Buddy pose. Open the web build at /#mascots. */
export function MascotGallery() {
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      {MOODS.map((m) => (
        <View key={m} style={styles.cell}>
          <MascotArt mood={m} size={110} />
          <Text style={styles.label}>{m}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', padding: space.md, gap: space.md, backgroundColor: colors.paper },
  cell: { alignItems: 'center', width: 112 },
  label: { fontFamily: font.bodySemi, fontSize: 13, color: colors.ink },
});
