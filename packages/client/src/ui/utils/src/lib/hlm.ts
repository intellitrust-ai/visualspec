import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Unisce le classi di Tailwind: tra due classi in conflitto (es. `h-8` e `h-10`) resta l'ultima. I componenti la usano
 * in un `computed` applicato con un binding `[class]` dell'host, al posto della funzione `classes()` di Spartan, che
 * osserva con un `MutationObserver` i cambi di classe di tutta la pagina (ADR-011 D3).
 */
export function hlm(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
