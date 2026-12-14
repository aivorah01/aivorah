import React from 'react';
import { Linking, Text, type StyleProp, type TextStyle } from 'react-native';

export default function PortfolioCaption({ caption, style }: { caption: string; style?: StyleProp<TextStyle> }) {
  const tokens = caption.split(/(\*\*[^*\n]+\*\*|_[^_\n]+_|\+\+[^+\n]+\+\+|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g);
  return (
    <Text style={style}>
      {tokens.map((part, index) => {
        if (index % 2 === 0) return part;
        const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
        if (link) return <Text key={index} accessibilityRole="link" style={{ textDecorationLine: 'underline' }}
          onPress={() => { void Linking.openURL(link[2]).catch(() => {}); }}>{link[1]}</Text>;
        if (part.startsWith('**')) return <Text key={index} style={{ fontWeight: 'bold' }}>{part.slice(2, -2)}</Text>;
        if (part.startsWith('++')) return <Text key={index} style={{ textDecorationLine: 'underline' }}>{part.slice(2, -2)}</Text>;
        return <Text key={index} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text>;
      })}
    </Text>
  );
}
