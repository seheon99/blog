import type { Heading, Root } from "mdast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

// The post title already renders as the page's <h1>. Obsidian notes often
// start sections with `# Heading`, which would produce a second <h1> and
// drop out of the TOC (it lists h2-h3). When the body contains an h1, shift
// every heading down one level so the hierarchy is preserved.

const MAX_DEPTH = 6;

const remarkDemoteHeadings: Plugin<[], Root> = () => {
  return (tree) => {
    const headings: Heading[] = [];
    visit(tree, "heading", (node: Heading) => {
      headings.push(node);
    });
    if (!headings.some((h) => h.depth === 1)) return;

    for (const h of headings) {
      h.depth = Math.min(h.depth + 1, MAX_DEPTH) as Heading["depth"];
    }
  };
};

export default remarkDemoteHeadings;
