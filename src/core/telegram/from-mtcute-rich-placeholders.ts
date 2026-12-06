import type { tl } from "@mtcute/core"
import {
  BUTTON_KIND,
  type RichText,
  joinNonEmpty,
  mergeKinds,
  placeholderText,
  plainText,
  richTextOf,
} from "./from-mtcute-rich-text"

/** The blocks that hold something with no text: a file, a map, an embed, a channel, links or buttons. */
export type PlaceholderBlock = Extract<
  tl.TypePageBlock,
  {
    _:
      | "pageBlockPhoto"
      | "pageBlockVideo"
      | "pageBlockAudio"
      | "pageBlockDocument"
      | "pageBlockMap"
      | "inputPageBlockMap"
      | "pageBlockEmbed"
      | "pageBlockEmbedPost"
      | "pageBlockChannel"
      | "pageBlockRelatedArticles"
      | "pageBlockButtonRow"
  }
>

const CAPTION_JOINER = " — "

/** A caption's text and its credit, on one line; its entities are dropped. */
function captionOf(caption: tl.TypePageCaption): RichText {
  const joined = joinNonEmpty([richTextOf(caption.text), richTextOf(caption.credit)], CAPTION_JOINER)
  return plainText(joined.text, joined.leftOut, joined.buttons)
}

/** `[Label: a — b]` for a kind left out; the details that are empty are dropped. */
function placeholder(kind: string, label: string, ...details: RichText[]): RichText {
  const detail = joinNonEmpty(details, CAPTION_JOINER)
  return plainText(placeholderText(label, detail.text), mergeKinds([[kind], detail.leftOut]), detail.buttons)
}

function channelTitleOf(channel: tl.TypeChat): string {
  return "title" in channel ? channel.title : ""
}

function buttonRowOf(block: tl.RawPageBlockButtonRow): RichText {
  const all = block.buttons.map((button) => richTextOf(button.text))
  const joined = joinNonEmpty(
    all.filter((label) => label.text !== ""),
    ", ",
  )
  const row = block.buttons.map((button, index) => ({ label: all[index]?.text ?? "", type: button.type }))
  return plainText(
    placeholderText("Buttons", joined.text),
    mergeKinds([[BUTTON_KIND], joined.leftOut]),
    row.length > 0 ? [row] : [],
  )
}

/**
 * The placeholder for a block with no text, such as `[Photo: caption]`; its
 * kind is left out. Coordinates, file ids and an embed's HTML are never kept.
 */
export function placeholderOf(block: PlaceholderBlock): RichText {
  switch (block._) {
    case "pageBlockPhoto":
      return placeholder("photo", "Photo", captionOf(block.caption))
    case "pageBlockVideo":
      return placeholder("video", "Video", captionOf(block.caption))
    case "pageBlockAudio":
      return placeholder("audio", "Audio", captionOf(block.caption))
    case "pageBlockDocument":
      return placeholder("document", "Document", captionOf(block.caption))
    case "pageBlockMap":
    case "inputPageBlockMap":
      return placeholder("map", "Map", captionOf(block.caption))
    case "pageBlockEmbed":
      return placeholder("embed", "Embed", plainText(block.url ?? ""), captionOf(block.caption))
    case "pageBlockEmbedPost":
      return placeholder("post", "Post", plainText(block.url), captionOf(block.caption))
    case "pageBlockChannel":
      return placeholder("channel", "Channel", plainText(channelTitleOf(block.channel)))
    case "pageBlockRelatedArticles":
      return placeholder("related_articles", "Related articles", richTextOf(block.title))
    case "pageBlockButtonRow":
      return buttonRowOf(block)
  }
}
