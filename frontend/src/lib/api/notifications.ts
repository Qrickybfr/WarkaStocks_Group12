export interface GlobalErrorToast {
  id: string;
  message: string;
  requestId?: string;
}

type Listener = () => void;

interface NotificationState {
  slowRequests: number;
  toasts: GlobalErrorToast[];
}

let state: NotificationState = {
  slowRequests: 0,
  toasts: [],
};

const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeApiNotifications(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getApiNotificationSnapshot(): NotificationState {
  return state;
}

export function beginSlowRequest(): () => void {
  state = {
    ...state,
    slowRequests: state.slowRequests + 1,
  };
  emit();

  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    state = {
      ...state,
      slowRequests: Math.max(0, state.slowRequests - 1),
    };
    emit();
  };
}

export function pushApiErrorToast(message: string, requestId?: string): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  state = {
    ...state,
    toasts: [...state.toasts.slice(-2), { id, message, requestId }],
  };
  emit();

  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      dismissApiErrorToast(id);
    }, 6000);
  }
}

export function dismissApiErrorToast(id: string): void {
  const next = state.toasts.filter((toast) => toast.id !== id);
  if (next.length === state.toasts.length) return;
  state = {
    ...state,
    toasts: next,
  };
  emit();
}
