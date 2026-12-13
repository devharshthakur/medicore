import type { AppRole } from '@medcore/shared/constants';

declare module 'nuxt/app' {
  interface PageMeta {
    roles?: readonly AppRole[];
  }
}

export {};
