import type { Translations } from "../words"

/** The translations of the action tools' words (edit, delete, reaction, pin, button press, read mark): their titles, intents, headline templates, the `Message`, `Current`, `Replaces`, `Notify`, `Both sides`, `Button`, `Place` and `Up to` fact labels, the `row {row}, column {column}` value template and the text label (the `Chat` and `Topic` facts', the `message {id}` value template and `Yes` are the shared ones). */
export const ACTION_TRANSLATIONS: Translations = {
  ja: {
    "Edit a message": "メッセージを編集する",
    "Delete a message for everyone": "メッセージを全員分削除する",
    "Set or remove a reaction": "リアクションを付ける・外す",
    "Pin or unpin a message": "メッセージをピン留めする・解除する",
    "Press a bot's button": "ボットのボタンを押す",
    "Mark a chat read": "チャットを既読にする",
    "About to edit a message": "メッセージを編集しようとしています",
    "About to delete a message for everyone": "メッセージを全員分削除しようとしています",
    "About to change a reaction": "リアクションを変更しようとしています",
    "About to pin or unpin a message": "メッセージのピン留めを変更しようとしています",
    "About to press a button": "ボタンを押そうとしています",
    "About to mark messages read": "メッセージを既読にしようとしています",
    "About to edit message {id} in {chat}": "{chat} のメッセージ {id} を編集しようとしています",
    "About to edit message {id} in Saved Messages": "保存済みメッセージにあるメッセージ {id} を編集しようとしています",
    "About to edit message {id}": "メッセージ {id} を編集しようとしています",
    "About to delete message {id} from {chat} for everyone": "{chat} のメッセージ {id} を全員分削除しようとしています",
    "About to delete message {id} from Saved Messages":
      "保存済みメッセージにあるメッセージ {id} を削除しようとしています",
    "About to delete message {id} for everyone": "メッセージ {id} を全員分削除しようとしています",
    "About to react {emoji} to message {id} in {chat}":
      "{chat} のメッセージ {id} に {emoji} のリアクションを付けようとしています",
    "About to react {emoji} to message {id} in Saved Messages":
      "保存済みメッセージにあるメッセージ {id} に {emoji} のリアクションを付けようとしています",
    "About to react {emoji} to message {id}": "メッセージ {id} に {emoji} のリアクションを付けようとしています",
    "About to remove your reaction from message {id} in {chat}":
      "{chat} のメッセージ {id} から自分のリアクションを外そうとしています",
    "About to remove your reaction from message {id} in Saved Messages":
      "保存済みメッセージにあるメッセージ {id} から自分のリアクションを外そうとしています",
    "About to remove your reaction from message {id}": "メッセージ {id} から自分のリアクションを外そうとしています",
    "About to pin message {id} in {chat}": "{chat} のメッセージ {id} をピン留めしようとしています",
    "About to pin message {id} in Saved Messages":
      "保存済みメッセージにあるメッセージ {id} をピン留めしようとしています",
    "About to pin message {id}": "メッセージ {id} をピン留めしようとしています",
    "About to unpin message {id} in {chat}": "{chat} のメッセージ {id} のピン留めを解除しようとしています",
    "About to unpin message {id} in Saved Messages":
      "保存済みメッセージにあるメッセージ {id} のピン留めを解除しようとしています",
    "About to unpin message {id}": "メッセージ {id} のピン留めを解除しようとしています",
    "About to press {button} on message {id} in {chat}": "{chat} のメッセージ {id} の {button} を押そうとしています",
    "About to press {button} on message {id} in Saved Messages":
      "保存済みメッセージにあるメッセージ {id} の {button} を押そうとしています",
    "About to press {button} on message {id}": "メッセージ {id} の {button} を押そうとしています",
    "About to mark {chat} read up to message {id}": "{chat} をメッセージ {id} まで既読にしようとしています",
    "About to mark Saved Messages read up to message {id}":
      "保存済みメッセージをメッセージ {id} まで既読にしようとしています",
    "About to mark messages read up to message {id}": "メッセージ {id} まで既読にしようとしています",
    Message: "メッセージ",
    Current: "現在の内容",
    Replaces: "置き換えるリアクション",
    Notify: "通知",
    "Both sides": "相手側にも",
    "Up to": "既読にする範囲",
    "New text": "新しい本文",
    Button: "ボタン",
    Place: "位置",
    "row {row}, column {column}": "{row} 行目、{column} 列目",
  },
}
