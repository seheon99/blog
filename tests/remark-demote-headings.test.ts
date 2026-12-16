import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

import remarkDemoteHeadings from "../src/lib/remark-demote-headings";

async function renderFlag(md: string) {
  const file = await unified()
    .use(remarkParse)
    .use(() => (_tree, f) => {
      f.data.astro = { frontmatter: {} };
    })
    .use(remarkDemoteHeadings)
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(md);
  return (file.data as any).astro.frontmatter.headingsDemoted;
}

async function render(md: string) {
  const file = await unified()
    .use(remarkParse)
    .use(remarkDemoteHeadings)
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(md);
  return String(file);
}

describe("remark-demote-headings", () => {
  it("shifts every heading down one level when the body has an h1", async () => {
    const html = await render("# A\n\n## B");
    expect(html).toContain("<h2>A</h2>");
    expect(html).toContain("<h3>B</h3>");
    expect(html).not.toContain("<h1>");
  });

  it("leaves headings alone when the body has no h1", async () => {
    const html = await render("## B\n\n### C");
    expect(html).toContain("<h2>B</h2>");
    expect(html).toContain("<h3>C</h3>");
  });

  it("caps the shifted level at h6", async () => {
    const html = await render("# A\n\n###### F");
    expect(html).toContain("<h6>F</h6>");
  });

  it("flags demotion in frontmatter only when it demotes", async () => {
    expect(await renderFlag("# A\n\n## B")).toBe(true);
    expect(await renderFlag("## B")).toBeUndefined();
  });
});
