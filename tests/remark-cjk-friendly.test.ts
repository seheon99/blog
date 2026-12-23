import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

async function render(md: string) {
  const file = await unified()
    .use(remarkParse)
    .use(remarkCjkFriendly)
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(md);
  return String(file);
}

describe("remark-cjk-friendly", () => {
  it("renders bold followed directly by a Korean particle", async () => {
    const html = await render(
      "**메인 서버(Wazuh server)**와 **대시보드(Wazuh dashboard)**가",
    );
    expect(html.match(/<strong>/g)).toHaveLength(2);
    expect(html).not.toContain("**");
  });
});
