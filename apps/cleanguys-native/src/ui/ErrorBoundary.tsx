import { Component, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';

function Broken({ again }: { again: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: space.xl, gap: space.m, backgroundColor: c.bg }}>
      <Text accessibilityRole="header" style={{ fontSize: type.h2, fontWeight: '700', color: c.text }}>This screen stopped</Text>
      <Text style={{ fontSize: type.body, lineHeight: 22, color: c.text2 }}>Nothing you saved is lost. Open it again, or go back and carry on.</Text>
      <Button title="Open it again" onPress={again} />
    </View>
  );
}

/** Keeps a script error inside the screen it happened on: the rest of the app stays open. A release build would close otherwise. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <Broken again={() => this.setState({ broken: false })} /> : this.props.children; }
}
