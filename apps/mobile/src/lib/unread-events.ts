type UnreadListener = () => void;

const listeners = new Set<UnreadListener>();

export function subscribeUnreadRefresh(listener: UnreadListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyUnreadRefresh(): void {
  for (const listener of listeners) {
    listener();
  }
}
