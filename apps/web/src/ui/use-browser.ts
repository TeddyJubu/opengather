'use client';

import { useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};
const yes = () => true;
const no = () => false;

/** False while rendering on the server and hydrating, then `check()` in the browser: no mismatch, no effect. */
export const useBrowser = (check: () => boolean = yes) => useSyncExternalStore(noSubscribe, check, no);
