import { useElement, useEffect, useLayout, useApp } from '@nebula.js/stardust';
import properties from './object-properties';
import data from './data';
import ext from './ext';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import App from './components/App';

export default function supernova() {
  return {
    qae: {
      properties,
      data,
    },
    component() {
      const element = useElement();
      const layout = useLayout();
      const app = useApp();

      useEffect(() => {
        const root = createRoot(element);
        root.render(
          <App layout={layout} app={app}/>
        );

        return () => {
          root.unmount();
        };
      }, [element, layout]);
    },
    ext: ext(),
  };
}