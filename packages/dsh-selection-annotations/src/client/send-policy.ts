/**
 * DSH's public conversation.send always queues. When native Enter is configured to steer a
 * running turn, the composer button advertises the localized steer label, and the annotated
 * prompt must stay on the native input-machine path to preserve that delivery mode.
 */

/** Localized DSH labels for an ordinary Send button or its explicit Queue-message state. */
const DIRECT_QUEUE_LABELS = new Set([
  '发送消息',
  '排队发送',
  'Send message',
  'Queue message',
  'メッセージを送信',
  'メッセージをキューに追加',
  'Enviar mensaje',
  'mensaje de cola',
  'Envoyer le message',
  "Message de file d'attente",
  'Nachricht senden',
  'Warteschlangennachricht',
  'Отправить сообщение',
  'Поставить сообщение в очередь',
  'Enviar mensagem',
  'Mensagem de fila',
])

/**
 * Return true when the native primary action is not an ordinary queue/send gesture.
 * Unknown labels are deliberately routed through the native machine instead of forcing a queue.
 */
export function shouldUseNativeSubmit(draft: string, primaryLabel: string | null): boolean {
  if (draft.trim() === '') return false
  const label = primaryLabel?.trim() ?? ''
  if (label === '') return false
  return !DIRECT_QUEUE_LABELS.has(label)
}
