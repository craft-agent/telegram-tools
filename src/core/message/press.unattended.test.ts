import { afterEach, beforeEach, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ServiceCalls } from "../chat/read.testing"
import { isToolError } from "../errors"
import { USER } from "../telegram/mirror.testing"
import { invoke } from "../tool"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { createActionFixture, THEIR_ID, type ActionFixture } from "./action.testing"
import { telegramMessagePress } from "./press"

let t: ActionFixture
let calls: ServiceCalls
let grantsDir: string

beforeEach(async () => {
  t = createActionFixture()
  t.pressable()
  calls = await t.servePress()
  grantsDir = await mkdtemp(join(tmpdir(), "press-unattended-"))
})

afterEach(async () => {
  await t.stopServices()
  t.close()
  await rm(grantsDir, { recursive: true, force: true })
})

test("an unattended run is refused as person_only and reaches no socket", async () => {
  const ctx = {
    cwd: t.stateDir,
    stateDir: t.stateDir,
    ...DOWNLOAD_CONTEXT,
    grants: { unattended: true, dir: grantsDir, key: Buffer.alloc(32, 7) },
  }
  const args = { chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" }
  const error = await invoke(telegramMessagePress, args, ctx).then(
    () => undefined,
    (thrown: unknown) => thrown,
  )
  expect(isToolError(error) && error.details?.reason).toBe("person_only")
  expect(calls).toHaveLength(0)
})
