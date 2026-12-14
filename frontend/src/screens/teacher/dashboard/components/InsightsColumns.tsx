import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { InsightTile } from '../types';

export default function InsightsColumns({
  gold, learningPathTiles, assignmentTiles, challengeTiles, onTilePress, styles,
}: {
  gold: string;
  learningPathTiles: InsightTile[];
  assignmentTiles: InsightTile[];
  challengeTiles: InsightTile[];
  onTilePress: (tileIndex: number) => void;
  styles: any;
}) {
  const sections = [
    { title: 'Learning Path', icon: 'book-open', tiles: learningPathTiles, offset: 0 },
    { title: 'Assignments', icon: 'file-text', tiles: assignmentTiles, offset: learningPathTiles.length },
    { title: 'Challenges', icon: 'target', tiles: challengeTiles, offset: learningPathTiles.length + assignmentTiles.length },
  ] as const;

  return (
    <View testID="insight-columns" style={styles.insightCols}>
      {sections.map(({ title, icon, tiles, offset }) => (
        <View key={title} style={[styles.card, styles.insightCol]}>
          <View style={styles.colHeader}>
            <Feather name={icon} size={18} color={gold} />
            <Text style={styles.colHeaderText}>{title}</Text>
          </View>
          {tiles.map((tile, index) => (
            <TouchableOpacity key={offset + index} activeOpacity={0.7}
              style={[styles.colRow, index < tiles.length - 1 && styles.colRowBorder]}
              accessibilityRole="button" onPress={() => onTilePress(offset + index)}>
              <View style={[styles.colRowIcon, { backgroundColor: tile.color + '15' }]}>
                <Feather name={tile.icon} size={13} color={tile.color} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.colRowTitle}>{tile.title}</Text>
                <Text style={styles.colRowSub}>{tile.body}</Text>
              </View>
              <Text style={[styles.colRowStat, { color: tile.color }]}>{tile.stat}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </View>
  );
}
