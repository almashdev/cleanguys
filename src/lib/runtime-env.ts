// A value of the environment read when the server runs, never when it is built. The bundler replaces a literal
// process.env.NEXT_PUBLIC_NAME with its build-time value; a name passed as a string is always read at run time, so one
// image built in CI works with whatever the server's env file holds (docs/handoff/GO_LIVE.md).
export const rt = (k: string): string | undefined => process.env[k];
