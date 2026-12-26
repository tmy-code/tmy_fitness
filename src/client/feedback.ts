import { useEffect, useSyncExternalStore } from 'react';

/** A short message after an action ("Entraînement supprimé"), optionally with a way to take it back. */
export interface Toast {
  id: number;
  text: string;
  undo?: { label: string; run: () => Promise<void> | void };
}

/** A question asked before an action, answered in the app's own dialog (never window.confirm). */
export interface ConfirmRequest {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** A destructive action gets the red button; a harmless one the grey primary button. */
  danger: boolean;
  resolve: (ok: boolean) => void;
}

interface FeedbackState {
  toast: Toast | null;
  confirm: ConfirmRequest | null;
}

let state: FeedbackState = { toast: null, confirm: null };
const listeners = new Set<() => void>();
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Long enough to read and reach the Undo button. */
const TOAST_MS = 6000;

function update(patch: Partial<FeedbackState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useFeedback(): FeedbackState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

export function showToast(text: string, undo?: Toast['undo']): void {
  clearTimeout(timer);
  update({ toast: { id: nextId++, text, undo } });
  timer = setTimeout(dismissToast, TOAST_MS);
}

export function dismissToast(): void {
  clearTimeout(timer);
  update({ toast: null });
}

/** Answers "no" to the open question, if any (the Android back button closes the dialog first). True if there was one. */
export function cancelConfirm(): boolean {
  if (!state.confirm) return false;
  state.confirm.resolve(false);
  return true;
}

let saisieNonEnregistree = false;

/** While `modifie` is true, the links of the top bar and Android's back button ask before leaving the screen. */
export function useLeaveGuard(modifie: boolean): void {
  useEffect(() => {
    if (!modifie) return;
    saisieNonEnregistree = true;
    return () => {
      saisieNonEnregistree = false;
    };
  }, [modifie]);
}

/** True when the user may leave the current screen (nothing unsaved, or the question was answered "leave"). */
export async function leaveAllowed(): Promise<boolean> {
  return !saisieNonEnregistree || confirmAction('Quitter sans enregistrer ? Vos changements seront perdus.', { confirm: 'Quitter', cancel: 'Continuer la saisie' });
}

/** Asks in the app's dialog; resolves true when the user confirms. */
export function confirmAction(message: string, labels: { confirm: string; cancel?: string; danger?: boolean }): Promise<boolean> {
  state.confirm?.resolve(false);
  return new Promise((resolve) => {
    update({
      confirm: {
        message,
        confirmLabel: labels.confirm,
        cancelLabel: labels.cancel ?? 'Annuler',
        danger: labels.danger ?? true,
        resolve: (ok) => {
          update({ confirm: null });
          resolve(ok);
        },
      },
    });
  });
}
