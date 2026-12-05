import type { tl } from "@mtcute/core"
import { LINE_SEPARATOR, type RichText, joinNonEmpty, joinTexts, plainText, richTextOf } from "./from-mtcute-rich-text"

/** The most columns one cell may span, so a hostile colspan cannot make the table huge. */
const MAX_COLSPAN = 100

const PIPE = /\|/g
const NEWLINE = /\r?\n/g

function escapeCell(plain: string): string {
  return plain.replace(PIPE, "\\|").replace(NEWLINE, "<br>")
}

function spanOf(cell: tl.TypePageTableCell): number {
  return Math.min(Math.max(cell.colspan ?? 1, 1), MAX_COLSPAN)
}

function cellOf(cell: tl.TypePageTableCell): RichText {
  return cell.text ? richTextOf(cell.text, escapeCell) : plainText("")
}

/** The row's cells, a cell spanning n columns followed by n - 1 empty ones, padded to `columns`. */
function rowCells(row: tl.TypePageTableRow, columns: number): RichText[] {
  const cells = row.cells.flatMap((cell) => [
    cellOf(cell),
    ...Array.from({ length: spanOf(cell) - 1 }, () => plainText("")),
  ])
  const padding = Array.from({ length: Math.max(columns - cells.length, 0) }, () => plainText(""))
  return [...cells, ...padding]
}

function lineOf(cells: readonly RichText[]): RichText {
  return joinTexts([plainText("| "), joinTexts(cells, " | "), plainText(" |")])
}

/**
 * A table as `| a | b |` rows with a `| --- | --- |` line after the first,
 * under its title when it has one. A cell spanning columns is followed by
 * empty cells and short rows are padded; `|` and line breaks in a cell are
 * escaped, and row spans are ignored.
 */
export function tableOf(block: tl.RawPageBlockTable): RichText {
  const columns = Math.max(0, ...block.rows.map((row) => row.cells.reduce((sum, cell) => sum + spanOf(cell), 0)))
  const rows = columns === 0 ? [] : block.rows.map((row) => lineOf(rowCells(row, columns)))
  const [head, ...body] = rows
  const lines = head ? [head, plainText(`| ${Array(columns).fill("---").join(" | ")} |`), ...body] : []
  return joinNonEmpty([richTextOf(block.title), ...lines], LINE_SEPARATOR)
}
