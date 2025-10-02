import type { useLayout, useApp } from '@nebula.js/stardust';

type Layout = ReturnType<typeof useLayout>;
type AppDoc = ReturnType<typeof useApp>;

export interface AppProps {
  layout: Layout;
  app: AppDoc;
}
