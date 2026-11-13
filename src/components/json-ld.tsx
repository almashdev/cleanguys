import { graph, jsonLdScript, type Node } from '@almash/kit/seo';

/** One structured-data block for the page. The kit escapes it for a script tag. */
export function JsonLd({ nodes }: { nodes: ReadonlyArray<Node | null | undefined> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph(nodes)) }} />;
}
