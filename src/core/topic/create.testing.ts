import type { z } from "zod"
import type { ServiceCalls } from "../chat/read.testing"
import type { ToolError } from "../errors"
import { createSyncFixture, type SyncFixture } from "../sync/sync.testing"
import { SUPERGROUP } from "../telegram/mirror.testing"
import { telegramTopicCreate } from "./create"
import type { output } from "./schema"

/** What a topic test serves when it asks for nothing else: Telegram created the topic. */
export const CREATED = { topic: 12 }

/** A sync fixture and the way to call `telegram_topic_create` in it, as an entry point would. */
export type TopicFixture = SyncFixture & {
  /** Calls the tool for `SUPERGROUP` with the title "Plans", each argument overridden by `args`. */
  create(args?: Record<string, unknown>): Promise<z.output<typeof output>>
  /** The error a call throws. */
  createFails(args?: Record<string, unknown>): Promise<ToolError>
  /** Serves the label's socket with a `create_topic` handler, which creates the topic unless `answer` says otherwise; resolves with the requests it receives. */
  serveCreate(answer?: (params: unknown) => unknown): Promise<ServiceCalls>
}

/** A state directory with one logged-in label `default` and an empty mirror, and the topic tool to run in it. */
export function createTopicFixture(): TopicFixture {
  const t = createSyncFixture()
  const withDefaults = (args: Record<string, unknown>) => ({ chat: SUPERGROUP, title: "Plans", ...args })
  return Object.assign(t, {
    create: (args: Record<string, unknown> = {}) => t.run(telegramTopicCreate, withDefaults(args)),
    createFails: (args: Record<string, unknown> = {}) => t.fail(telegramTopicCreate, withDefaults(args)),
    serveCreate: (answer: (params: unknown) => unknown = () => CREATED) => t.serve({ create_topic: answer }),
  })
}
