// S346: offline rendery 3D (public/share/<id>/photo-1..3.jpg, 1600x900) dla wybranych przykladow.
// Sluga przykladu -> katalog share (manifest.demo). Brak wpisu = fallback na ikone 3D (icons/rooms/<slug>.png).
export const EXAMPLE_RENDER_SHARE = Object.freeze({
  kuchnia: 'kuchnia',
  biuro: 'biuro',
  'kuchnia-z-wyspa': 'kuchnia-z-wyspa'
});

export const EXAMPLE_RENDER_PHOTOS = Object.freeze(['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg']);

// Zwraca { id, photo, photos } albo null (przyklad bez renderow offline).
export function exampleRender(slug) {
  const id = EXAMPLE_RENDER_SHARE[slug];
  if (!id) return null;
  const photos = EXAMPLE_RENDER_PHOTOS.map((f) => 'share/' + id + '/' + f);
  return { id, photo: photos[0], photos };
}

// Sciezka wzgledna glownego renderu (photo-1.jpg) albo null.
export function exampleRenderPhoto(slug) {
  const r = exampleRender(slug);
  return r ? r.photo : null;
}
