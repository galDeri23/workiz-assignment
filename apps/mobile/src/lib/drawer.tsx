import { createContext, use } from 'react';

/** Lets any screen's hamburger open the one app-wide drawer. */
export const DrawerContext = createContext<{ openDrawer: () => void }>({ openDrawer: () => {} });

export function useDrawer() {
  return use(DrawerContext);
}
