/** `value` when it is one of `options`, otherwise `fallback`. For input such as URL parameters. */
export const oneOf = <Value extends string>(
  options: readonly Value[],
  value: string | null,
  fallback: Value,
) => options.find((option) => option === value) ?? fallback;
