import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import type { ToolSpec } from "../core"
import {
  createActionFixture,
  DELETED,
  EDITED,
  OWN_ID,
  PRESSED,
  THEIR_ID,
  type ActionFixture,
} from "../core/message/action.testing"
import { telegramMessageDelete } from "../core/message/delete"
import { telegramMessageEdit } from "../core/message/edit"
import { telegramMessagePress } from "../core/message/press"
import { labelPaths } from "../core/telegram/labels"
import { USER } from "../core/telegram/mirror.testing"
import { DOWNLOAD_CONTEXT } from "../core/tool.testing"
import { ALL_TOOLS } from "../tools"
import { approvalOf } from "./pin"

describe("a tool whose arguments do not say what is lost", () => {
  let t: ActionFixture

  beforeEach(() => {
    t = createActionFixture()
    t.own()
    t.pressable()
  })

  afterEach(async () => {
    await t.stopServices()
    t.close()
  })

  const context = () => ({ cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT })

  /** One call of each tool that needs its description. */
  const CALLS: [string, ToolSpec, object][] = [
    ["an edit", telegramMessageEdit, { chat: USER, id: OWN_ID, text: "new text" }],
    ["a delete", telegramMessageDelete, { chat: USER, id: OWN_ID }],
    ["a press", telegramMessagePress, { chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" }],
  ]

  test("is one of these", () => {
    const needing = ALL_TOOLS.filter((spec) => spec.needsDescription).map(({ id }) => id)
    expect(CALLS.map(([, { id }]) => id).sort()).toEqual(needing.sort())
  })

  test.each(CALLS)("is described and pinned over a healthy mirror: %s", async (_what, spec, args) => {
    const approval = await approvalOf(spec, args, context())
    expect(approval.refused).toBeUndefined()
    expect(approval.description).toBeDefined()
    expect(approval.pin).toBeDefined()
  })

  test.each(CALLS)("is refused while the mirror cannot be read, and no one is asked: %s", async (_what, spec, args) => {
    const requests = await t.serve({ edit: () => EDITED, delete: () => DELETED, press: () => PRESSED })
    t.closeMirror()
    writeFileSync(labelPaths(t.stateDir, "default").mirror, "no database")

    const approval = await approvalOf(spec, args, context())
    expect(approval.refused?.code).toBe("internal_error")
    expect(approval.refused?.cause).toMatchObject({ message: "file is not a database" })
    expect(approval.resources).toBeUndefined()
    expect(requests).toEqual([])
  })
})
