const { parseRichContent, listUploads, RichContentError } = require("../../utils/rich-content");

const FILE = "program-3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const parse = (...content) => parseRichContent(JSON.stringify({ type: "doc", content })).content;
const paragraph = (...content) => ({ type: "paragraph", content });
const marked = (type, attrs) => paragraph({ type: "text", text: "Apply", marks: [{ type, ...(attrs && { attrs }) }] });

describe("rich content", () => {
  it("keeps spaces, colours, alignment and nested lists", () => {
    const content = [
      { type: "heading", attrs: { level: 2, textAlign: "center" }, content: [{ type: "text", text: "Your CV" }] },
      paragraph(
        { type: "text", text: "Send it " },
        {
          type: "text",
          text: "early",
          marks: [{ type: "bold" }, { type: "textStyle", attrs: { color: "#B42318", backgroundColor: "rgb(255, 240, 200)", fontSize: "1.25rem" } }],
        }
      ),
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph({ type: "text", text: "Passport" })] }] },
      { type: "callout", attrs: { tone: "warning" }, content: [paragraph({ type: "text", text: "Deadline" })] },
      { type: "attachment", attrs: { url: `/uploads/${FILE}.pdf`, name: "Checklist.pdf", size: 1200 } },
      { type: "image", attrs: { src: `/uploads/${FILE}.png`, alt: "Form", size: "medium", align: "center" } },
    ];
    expect(parse(...content)).toEqual(content);
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "/relative", "java\nscript:alert(1)", 5, null])(
    "removes the link %p but keeps its text",
    (href) => {
      expect(parse(marked("link", { href }))).toEqual([paragraph({ type: "text", text: "Apply" })]);
    }
  );

  it("keeps web, mail and phone links, without other attributes", () => {
    for (const href of ["https://www.daad.de/en/", "mailto:info@example.com", "tel:+21671000000"]) {
      const [block] = parse(marked("link", { href, onclick: "x", class: "y" }));
      expect(block.content[0].marks).toEqual([{ type: "link", attrs: { href } }]);
    }
  });

  it("removes styles that are not a plain colour or a readable size", () => {
    const [block] = parse(
      marked("textStyle", { color: "red;background:url(https://x)", backgroundColor: "var(--x)", fontSize: "900px" })
    );
    expect(block.content[0].marks).toEqual([{ type: "textStyle" }]);
  });

  it("only accepts files uploaded for this section, and https images", () => {
    const image = (src) => parse({ type: "image", attrs: { src } });
    expect(image("https://example.com/a.png")).toHaveLength(1);
    for (const src of ["http://example.com/a.png", "data:image/png;base64,AA", "/uploads/avatar-1.png", `/uploads/../${FILE}.png`]) {
      expect(image(src)).toEqual([]);
    }
    expect(parse({ type: "attachment", attrs: { url: "https://evil.example/x.pdf", name: "x" } })).toEqual([]);
  });

  it("refuses unknown blocks, broken JSON and documents that are too deep", () => {
    expect(() => parse({ type: "script" })).toThrow(RichContentError);
    expect(() => parse({ type: "constructor" })).toThrow(RichContentError);
    expect(() => parseRichContent("{")).toThrow(RichContentError);
    expect(() => parseRichContent("null")).toThrow(RichContentError);
    let deep = paragraph();
    for (let i = 0; i < 60; i += 1) deep = { type: "blockquote", content: [deep] };
    expect(() => parse(deep)).toThrow(RichContentError);
  });

  it("lists the uploads used, once each", () => {
    const doc = { type: "doc", content: [{ type: "image", attrs: { src: `/uploads/${FILE}.png` } }] };
    expect(listUploads(`/uploads/${FILE}.jpg`, doc, doc, null)).toEqual([`${FILE}.jpg`, `${FILE}.png`]);
  });
});
