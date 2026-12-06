import { describe, expect, test } from "bun:test"
import type { tl } from "@mtcute/core"
import { cell, link, plain, richOfBlocks, row, table } from "./from-mtcute-rich.testing"
import { richContentOf } from "./from-mtcute-rich"

describe("richContentOf tables", () => {
  test("a title comes before the rows", () => {
    const rich = richOfBlocks(table([row(cell("a"), cell("b"))], "Sizes"))
    expect(richContentOf(rich).body).toBe("Sizes\n| a | b |\n| --- | --- |")
  })

  test("a cell with a colspan is followed by empty cells and short rows are padded", () => {
    const rich = richOfBlocks(
      table([row(cell("wide", 2), cell("x")), row(cell("a")), row(cell("p"), cell("q"), cell("r"))]),
    )
    expect(richContentOf(rich).body).toBe(
      ["| wide |  | x |", "| --- | --- | --- |", "| a |  |  |", "| p | q | r |"].join("\n"),
    )
  })

  test("a cell with no text is an empty cell and rows with no cells print nothing", () => {
    expect(richContentOf(richOfBlocks(table([row({ _: "pageTableCell" }, cell("b"))]))).body).toBe(
      "|  | b |\n| --- | --- |",
    )
    expect(richContentOf(richOfBlocks(table([row()]))).body).toBeNull()
    expect(richContentOf(richOfBlocks(table([]))).body).toBeNull()
  })

  test("a pipe and a line break in a cell are escaped and a link after them keeps its offset", () => {
    const text: tl.TypeRichText = {
      _: "textConcat",
      texts: [plain("a|b\nc "), link("go", "https://example.test/g")],
    }
    const rich = richOfBlocks(table([row({ _: "pageTableCell", text }, cell("z"))]))
    expect(richContentOf(rich)).toEqual({
      body: "| a\\|b<br>c go | z |\n| --- | --- |",
      entities: [{ type: "text_link", offset: 12, length: 2, url: "https://example.test/g" }],
      leftOut: [],
      buttons: [],
    })
    expect(richContentOf(rich).body?.slice(12, 14)).toBe("go")
  })

  test("a link in a second cell points into the final text", () => {
    const rich = richOfBlocks(
      { _: "pageBlockParagraph", text: plain("first") },
      table([row(cell("h1"), { _: "pageTableCell", text: link("L", "https://example.test/l") })]),
    )
    const { body, entities } = richContentOf(rich)
    expect(entities).toHaveLength(1)
    const [entity] = entities
    expect(body?.slice(entity?.offset, (entity?.offset ?? 0) + (entity?.length ?? 0))).toBe("L")
  })

  test("a colspan too big to print is cut", () => {
    const body = richContentOf(richOfBlocks(table([row(cell("a", 1_000_000))]))).body
    expect(body?.split("\n")[0]?.split("|")).toHaveLength(102)
  })
})
