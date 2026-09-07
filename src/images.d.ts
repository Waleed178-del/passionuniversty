/**
 * Build-time image variants (vite-imagetools).
 *
 * Any asset import ending in `&as=url` is compressed/resized during the build
 * and resolves to a plain URL string, exactly like a normal asset import.
 */
declare module "*&as=url" {
  const src: string;
  export default src;
}
