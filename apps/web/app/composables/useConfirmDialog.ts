import type { ButtonProps } from '@nuxt/ui';
import ConfirmDialog from '~/components/ConfirmDialog.vue';

export interface ConfirmDialogOptions {
  title: string;
  description?: string;
  confirmLabel: string;
  confirmIcon?: string;
  confirmColor?: ButtonProps['color'];
  onConfirm?: () => unknown;
}

export function useConfirmDialog() {
  const overlay = useOverlay();

  function confirm(options: ConfirmDialogOptions): Promise<boolean> {
    return overlay
      .create(ConfirmDialog, { destroyOnClose: true, props: options })
      .open();
  }

  return { confirm };
}
