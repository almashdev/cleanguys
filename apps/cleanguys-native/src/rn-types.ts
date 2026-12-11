// React Native 0.88 types a ref by the instance a component hands out, not by the component itself.
import type { ComponentRef } from 'react';
import type { ScrollView, TextInput, View } from 'react-native';

export type ViewRef = ComponentRef<typeof View>;
export type ScrollRef = ComponentRef<typeof ScrollView>;
export type InputRef = ComponentRef<typeof TextInput>;
