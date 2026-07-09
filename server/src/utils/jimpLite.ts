/**
 * Slim Jimp build — only the codecs/plugins TREK actually uses for thumbnails
 * and place-photo downscaling. Avoids shipping the full `jimp` meta-package
 * (~94MB of unused plugins/fonts).
 */
import { createJimp } from '@jimp/core';
import jpeg from '@jimp/js-jpeg';
import png from '@jimp/js-png';
import * as resize from '@jimp/plugin-resize';

export const Jimp = createJimp({
  plugins: [resize.methods],
  formats: [jpeg, png],
});

export const JimpMime = {
  jpeg: 'image/jpeg' as const,
  png: 'image/png' as const,
};
