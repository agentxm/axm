export const getOutput = (result: { readonly stdout: string; readonly stderr: string }): string =>
  `${result.stdout}\n${result.stderr}`;
