/**
 * Branded toast helpers wrapping sonner.
 * Import these instead of calling sonner's toast() directly so that
 * styling and defaults are consistent across the entire application.
 */
import { toast as _toast } from 'sonner';

const DURATION = 4000;

export const toast = {
  success: (message: string, description?: string) =>
    _toast.success(message, { description, duration: DURATION }),

  error: (message: string, description?: string) =>
    _toast.error(message, { description, duration: DURATION + 2000 }),

  info: (message: string, description?: string) =>
    _toast.info(message, { description, duration: DURATION }),

  warning: (message: string, description?: string) =>
    _toast.warning(message, { description, duration: DURATION }),

  /** Long-running async action with a promise */
  promise: _toast.promise,

  /** Dismiss all toasts */
  dismiss: () => _toast.dismiss(),
};
