/** This browser lets go of the live chat it holds (the key the kit's chat keeps). The server refuses the key to anybody else anyway (0227). */
export function forgetChat(): void { try { localStorage.removeItem('ak_chat'); } catch { /* private mode: nothing is kept */ } }
