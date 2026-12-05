import { act } from '@testing-library/react';

/**
 * Lets every answer of an already resolved or rejected mock reach the screen: one macrotask runs all pending promise
 * callbacks, and act renders the state they set. Use it before asserting what an answer must NOT show.
 */
export const settleResponses = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
