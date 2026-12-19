// Profile banners: the same list on the website account page and in Bitty Hub (the server checks the ids).
(function (root, api) {
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BBBanners = api;
})(typeof self !== 'undefined' ? self : this, {
  meadow: { name: 'Meadow', css: 'linear-gradient(#6FB8EC, #BFE6FA 68%, #6CBE4E 68%, #54A03C)' },
  sunset: { name: 'Sunset', css: 'linear-gradient(#F59B5B, #E0518E)' },
  night: { name: 'Night sky', css: 'radial-gradient(circle at 80% 30%, #FFF6C8 0 6%, transparent 7%), linear-gradient(#141A3A, #3B2A6B)' },
  snow: { name: 'Snow day', css: 'linear-gradient(#DCEBFA, #FFFFFF)' },
  castle: { name: 'Castle', css: 'linear-gradient(#5B4BA8, #8E5BD8)' },
  server: { name: 'Server room', css: 'repeating-linear-gradient(90deg, #0E1A2A 0 18px, #13243A 18px 20px), linear-gradient(#0E1A2A, #2E345C)' },
  outbreak: { name: 'Outbreak', css: 'linear-gradient(#2A3A22, #5E7A44)' },
  arcade: { name: 'Arcade', css: 'linear-gradient(120deg, #FF5AA8, #5AD0FF)' }
});
