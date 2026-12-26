import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Words outside a <Text> close a React Native app. This reads every screen with the TypeScript compiler and fails on a
// bare word, a string or a number placed straight inside a View, a Card or any other component that is not one of TEXT.
const TEXT = new Set(['Text', 'Animated.Text', 'H1', 'Title', 'H2', 'P', 'Note', 'Badge', 'Head', 'Check', 'Done', 'Sent']);
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function problems(files: string[], options: ts.CompilerOptions, only: (f: string) => boolean): string[] {
  const program = ts.createProgram(files, options); const types = program.getTypeChecker(); const out: string[] = [];
  // a value typed as "any node" (a component's own children) is checked where it is written, not where it is passed on
  const node = (t: ts.Type | undefined): boolean => Boolean(t?.isUnion() && t.types.some((x) => (x.flags & ts.TypeFlags.BigInt) !== 0));
  const words = (t: ts.Type): boolean => (node(t) ? false : t.isUnion() ? t.types.some(words) : (t.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike)) !== 0);
  for (const src of program.getSourceFiles()) {
    if (src.isDeclarationFile || !src.fileName.endsWith('.tsx') || !only(src.fileName)) continue;
    const say = (n: ts.Node, tag: string, why: string) => out.push(`${path.relative(app, src.fileName)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1} <${tag || 'fragment'}> ${why}`);
    // `inText`: the nearest element around this one draws text, so a fragment inside it may hold words
    const visit = (n: ts.Node, inText: boolean): void => {
      if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
        const tag = ts.isJsxElement(n) ? n.openingElement.tagName.getText() : ''; const ok = tag ? TEXT.has(tag) : inText;
        if (!ok) for (const c of n.children) {
          if (ts.isJsxText(c) && !c.containsOnlyTriviaWhiteSpaces) say(c, tag, `holds the words "${c.text.trim().slice(0, 40)}"`);
          else if (ts.isJsxExpression(c) && c.expression && words(types.getTypeAtLocation(c.expression))) say(c, tag, `holds ${c.expression.getText().slice(0, 60)}`);
        }
        ts.forEachChild(n, (c) => visit(c, ok)); return;
      }
      // words handed to a prop that takes a node (a card's `right`) land in a View as well
      if (ts.isJsxAttribute(n) && n.name.getText() !== 'key' && n.initializer && !(ts.isJsxExpression(n.initializer) && !n.initializer.expression)) {
        const v = ts.isJsxExpression(n.initializer) ? n.initializer.expression! : n.initializer as ts.Expression;
        if (node(types.getContextualType(v)) && words(types.getTypeAtLocation(v))) say(n, n.name.getText(), 'is a prop that holds words');
      }
      ts.forEachChild(n, (c) => visit(c, ts.isJsxAttribute(n) || ts.isFunctionLike(n) ? false : inText));
    };
    visit(src, false);
  }
  return out;
}

test('no words are drawn outside a Text', () => {
  const cfg = ts.getParsedCommandLineOfConfigFile(path.join(app, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!;
  assert.deepEqual(problems([path.join(app, 'App.tsx')], cfg.options, (f) => !f.includes('node_modules')), []);
});
test('the check sees a bare word, a string and a count', () => {
  const f = path.join(app, 'src/__bare.tsx'); const code = 'declare namespace JSX { interface IntrinsicElements { [k: string]: any } }\ndeclare const View: any, Text: any; declare const n: number, s: string;\nexport const a = <View>bare</View>, b = <View>{s}</View>, c = <View>{n}</View>, d = <View><Text>{s} ok</Text></View>;';
  const read = ts.sys.readFile, has = ts.sys.fileExists;
  ts.sys.readFile = (p, e) => (path.resolve(p) === f ? code : read(p, e)); ts.sys.fileExists = (p) => path.resolve(p) === f || has(p);
  try { assert.equal(problems([f], { jsx: ts.JsxEmit.Preserve, strict: true, noLib: true, types: [] }, () => true).length, 3); } finally { ts.sys.readFile = read; ts.sys.fileExists = has; }
});
