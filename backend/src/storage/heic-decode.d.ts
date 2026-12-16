declare module 'heic-decode' {
  interface DecodedHeic {
    width: number;
    height: number;
    /** RGBA, four bytes per pixel. */
    data: Uint8ClampedArray | Buffer;
  }
  function decode(input: { buffer: Buffer }): Promise<DecodedHeic>;
  export = decode;
}
