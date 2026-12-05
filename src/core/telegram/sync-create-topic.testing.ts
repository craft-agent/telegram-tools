import type { tl } from "@mtcute/core"
import {
  FAKE_IDS,
  channelPeer,
  fakeBot,
  fakeSelf,
  fakeServiceMessage,
  fakeSupergroup,
  fakeUser,
  userPeer,
  type Overrides,
} from "./fake-telegram.testing"
import { callService } from "./service"
import type { CreateTopicResult } from "./service-requests"
import type { FakeSend } from "./sync-client-send.testing"
import { SENT_DATE } from "./sync-send.testing"
import type { SyncFixture } from "./sync.testing"

/** The title the create-topic tests give a topic unless they say otherwise. */
export const TITLE = "Release planning"

/** The id of the topic, and so of its service message, that the tests' answers create. */
export const NEW_TOPIC = 70

/** The request of a topic's creation as the fake received it. */
export type TopicSend = FakeSend<tl.messages.RawCreateForumTopicRequest>

/** Asks the running service to create a topic with `params`. */
export function createTopic(
  fixture: SyncFixture,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<CreateTopicResult> {
  return callService<CreateTopicResult>(fixture.paths.socket, "create_topic", params, { effect: "write", signal })
}

/** Every call the service made to create a topic, with the options it made it with. */
export function topicRequestsOf(fixture: SyncFixture): TopicSend[] {
  const calls = fixture.client.argsOf("call") as FakeSend<{ _: string }>[]
  return calls.filter(({ request }) => request._ === "messages.createForumTopic") as TopicSend[]
}

/** The `updateMessageID` that names the service message of the request, as Telegram sends it first. */
function idUpdate({ request }: TopicSend, id: number): tl.RawUpdateMessageID {
  return { _: "updateMessageID", id, randomId: request.randomId }
}

/** The service message that opens topic `id`: the title as sent, or marked missing when the request said so. */
function openingMessage({ request }: TopicSend, id: number, where: Overrides<tl.RawMessageService>) {
  const action: tl.RawMessageActionTopicCreate = {
    _: "messageActionTopicCreate",
    title: request.title,
    iconColor: 0x6fb9f0,
    ...(request.titleMissing ? { titleMissing: true } : {}),
  }
  return fakeServiceMessage(action, { id, out: true, date: SENT_DATE, ...where })
}

/** The answer for a topic created in the forum supergroup: the id, then the service message that opens it. */
export function forumTopicCreated(send: TopicSend, id = NEW_TOPIC): tl.RawUpdates {
  const message = openingMessage(send, id, { peerId: channelPeer(), fromId: userPeer(FAKE_IDS.me) })
  return {
    _: "updates",
    updates: [idUpdate(send, id), { _: "updateNewChannelMessage", message, pts: 42, ptsCount: 1 }],
    users: [fakeUser(), fakeSelf()],
    chats: [fakeSupergroup({ forum: true })],
    date: SENT_DATE,
    seq: 0,
  }
}

/** The answer for a topic created in the bot's chat. */
export function botTopicCreated(send: TopicSend, id = NEW_TOPIC): tl.RawUpdates {
  const message = openingMessage(send, id, { peerId: userPeer(FAKE_IDS.bot), fromId: undefined })
  return {
    _: "updates",
    updates: [idUpdate(send, id), { _: "updateNewMessage", message, pts: 43, ptsCount: 1 }],
    users: [fakeBot({ botForumView: true }), fakeSelf()],
    chats: [],
    date: SENT_DATE,
    seq: 0,
  }
}
