import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { storeMessage } from "./ingest-messages"
import { upsertChats } from "./ingest-chats"
import { NOW, chatInput, columnOf, createTestMirror, followChat, messageInput, type TestMirror } from "./mirror.testing"
import { failureOf } from "./service.testing"
import { StorageFailure } from "./sync-ending"
import { createFakeSyncClient, type FakeSyncClient } from "./sync-client.testing"
import { ChatListRefresh } from "./sync-chat-refresh"
import { resolveOptions } from "./sync-options"
import { RequestQueue } from "./sync-request-queue"
import { syncRequestHandlers } from "./sync-requests"
import { FORUM, KEPT } from "./sync-requests.testing"
import { MENU, MENU_KEYBOARD, botAnswer, menuMessage } from "./sync-press.testing"
import { TEXT, shortSent } from "./sync-send.testing"
import { eventually } from "./sync.testing"
import type { FakeSend } from "./sync-client-send.testing"

let mirror: TestMirror
let client: FakeSyncClient
let run: AbortController
let handlers: ReturnType<typeof syncRequestHandlers>
let failures: unknown[]

beforeEach(() => {
  mirror = createTestMirror()
  upsertChats(mirror.mirror, [chatInput({ id: FORUM, kind: "supergroup", forum: true })], NOW)
  followChat(mirror, { id: KEPT })
  storeMessage(
    mirror.mirror,
    { now: NOW, keepDisappearing: false },
    messageInput({
      chat: KEPT,
      id: MENU,
      buttons: [{ row: 1, column: 1, label: "Old", kind: "callback" }],
    }),
  )
  client = createFakeSyncClient()
  client.setHistory(KEPT, menuMessage(MENU_KEYBOARD))
  client.setCallAnswer(shortSent(5))
  client.setActionAnswer(botAnswer())
  run = new AbortController()
  failures = []
  const settings = resolveOptions({
    stateDir: "unused",
    label: "main",
    keepDisappearing: false,
    channels: false,
    openClient: () => client,
    log: () => {},
    now: () => NOW,
    pause: async () => {},
  })
  const context = { client, mirror: mirror.mirror, settings, signal: run.signal }
  handlers = syncRequestHandlers({
    ...context,
    refresh: new ChatListRefresh(context),
    downloads: new RequestQueue(),
    endSession: () => {},
    failRun: (error) => void failures.push(error),
    forgetChats: () => {},
  })
})

afterEach(() => mirror.close())

const cancelled = { code: "upstream_error", message: "The request was cancelled before Telegram answered." }
const yes = { chat: KEPT, id: MENU, row: 1, column: 1, label: "Yes", edited: null }
const pressCall = (signal: AbortSignal) => handlers.press!(yes, { signal })
const sendCall = (signal: AbortSignal) => handlers.send!({ chat: KEPT, text: TEXT }, { signal })
const calledOnce = () => eventually(() => client.argsOf("call").length === 1)
const buttons = () => columnOf(mirror.mirror, "SELECT buttons FROM messages WHERE chat = ? AND id = ?", KEPT, MENU)

describe("a press that is cancelled", () => {
  test("never reaches Telegram when it was cancelled already", async () => {
    const caller = new AbortController()
    caller.abort()

    expect(await failureOf(pressCall(caller.signal))).toMatchObject(cancelled)
    expect(client.calls).toEqual([])
  })

  test("is uncertain when its caller leaves after its call went out, and the call is told to stop", async () => {
    client.setActionAnswer("hang")
    const caller = new AbortController()

    const answer = failureOf(pressCall(caller.signal))
    await calledOnce()
    caller.abort()

    expect(await answer).toMatchObject({ code: "uncertain" })
    expect((await answer).message).toContain("cancelled")
    expect((client.argsOf("call") as FakeSend[])[0]?.options.abortSignal?.aborted).toBe(true)
  })

  test("is uncertain when the service closes after its call went out", async () => {
    client.setActionAnswer("hang")

    const answer = failureOf(pressCall(new AbortController().signal))
    await calledOnce()
    run.abort()

    expect(await answer).toMatchObject({ code: "uncertain" })
  })

  test("that waits behind a send leaves the line without a call, and the send goes on", async () => {
    client.setCallAnswer("hang")
    const first = failureOf(sendCall(new AbortController().signal))
    await calledOnce()
    const leaving = new AbortController()
    const left = failureOf(pressCall(leaving.signal))

    leaving.abort()

    expect(await left).toMatchObject(cancelled)
    expect(client.argsOf("call")).toHaveLength(1)
    expect(client.argsOf("getMessages")).toEqual([])
    run.abort()
    expect(await first).toMatchObject({ code: "uncertain" })
  })
})

describe("a press when the mirror cannot be written", () => {
  beforeEach(() => {
    mirror.mirror.exec("CREATE TRIGGER refuse BEFORE UPDATE ON messages BEGIN SELECT RAISE(ABORT, 'no'); END")
  })

  test("is answered as a success, and then stops the service", async () => {
    const afterwards: (() => void)[] = []

    const answer = await handlers.press!(yes, {
      signal: new AbortController().signal,
      afterAnswered: (effect) => void afterwards.push(effect),
    })

    expect(answer).toEqual({ id: MENU, row: 1, column: 1, label: "Yes" })
    expect(failures).toEqual([])
    for (const effect of afterwards) effect()
    expect(failures).toHaveLength(1)
    expect(failures[0]).toBeInstanceOf(StorageFailure)
    expect(buttons()).toEqual([JSON.stringify([{ row: 1, column: 1, label: "Old", kind: "callback" }])])
  })

  test("is still refused when the button is not the one the caller read, with nothing pressed", async () => {
    const answer = await failureOf(
      handlers.press!({ ...yes, label: "No" }, { signal: new AbortController().signal, afterAnswered: () => {} }),
    )

    expect(answer).toMatchObject({ code: "stale" })
    expect(client.argsOf("call")).toEqual([])
  })
})
