import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Radius, usePalette } from '@/constants/palette';

export function MarkdownView({
  content,
}: {
  content: string;
}): React.ReactElement {
  const palette = usePalette();
  const blocks = content.replace(/\r\n/g, '\n').split(/\n{2,}/);

  return (
    <View style={styles.container}>
      {blocks.map((raw, index) => {
        const text = raw.trim();
        if (!text) return null;

        const heading = /^(#{1,3})\s+(.*)$/.exec(text);
        if (heading) {
          const level = (heading[1] ?? '#').length;
          return (
            <Text
              key={index}
              style={[
                level === 1
                  ? styles.h1
                  : level === 2
                    ? styles.h2
                    : styles.h3,
                { color: palette.foreground },
              ]}
            >
              {heading[2] ?? ''}
            </Text>
          );
        }

        const lines = text.split('\n');
        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
          return (
            <View key={index} style={styles.list}>
              {lines.map((line, i) => (
                <View key={i} style={styles.listItem}>
                  <Text
                    style={[styles.bullet, { color: palette.primary }]}
                  >
                    •
                  </Text>
                  <Text
                    style={[styles.paragraph, styles.listText, { color: palette.foreground }]}
                  >
                    {renderInline(
                      line.replace(/^\s*[-*]\s+/, ''),
                      palette.primary,
                      palette.muted,
                    )}
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        return (
          <Text
            key={index}
            style={[styles.paragraph, { color: palette.foreground }]}
          >
            {renderInline(lines.join(' '), palette.primary, palette.muted)}
          </Text>
        );
      })}
    </View>
  );
}

function renderInline(
  text: string,
  linkColor: string,
  codeBg: string,
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;
  const pattern =
    /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)|(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))/;

  while (remaining.length > 0) {
    const match = pattern.exec(remaining);
    if (!match) {
      nodes.push(remaining);
      break;
    }
    if (match.index > 0) {
      nodes.push(remaining.slice(0, match.index));
    }
    if (match[1]) {
      nodes.push(
        <Text key={key++} style={styles.bold}>
          {match[2]}
        </Text>,
      );
    } else if (match[3]) {
      nodes.push(
        <Text key={key++} style={styles.italic}>
          {match[4]}
        </Text>,
      );
    } else if (match[5]) {
      nodes.push(
        <Text
          key={key++}
          style={[styles.code, { backgroundColor: codeBg }]}
        >
          {` ${match[6]} `}
        </Text>,
      );
    } else if (match[7]) {
      const url = match[9] ?? '';
      nodes.push(
        <Text
          key={key++}
          style={{ color: linkColor, textDecorationLine: 'underline' }}
          onPress={() => {
            if (url) void Linking.openURL(url);
          }}
        >
          {match[8]}
        </Text>,
      );
    }
    remaining = remaining.slice(match.index + match[0].length);
  }
  return nodes;
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  h1: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  h2: {
    fontSize: 19,
    fontWeight: '700',
    marginTop: 4,
  },
  h3: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 24,
  },
  list: {
    gap: 6,
    paddingLeft: 4,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
  },
  listText: {
    flex: 1,
  },
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  code: {
    fontFamily: 'monospace',
    fontSize: 13,
    borderRadius: Radius.sm,
  },
});
