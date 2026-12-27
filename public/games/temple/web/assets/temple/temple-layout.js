(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TempleLayout = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  // Measured on final 1080x1920: altar ends y=43%; floor begins y=44%.
  // x/y locate the knee anchor (bottom centre), never the sprite's top edge.
  const rows = [
    { y:51, scale:0.48, xs:[42,50,58] },
    { y:57, scale:0.53, xs:[27,38.5,50,61.5,73] },
    { y:63, scale:0.60, xs:[19,29.3,39.7,50,60.3,70.7,81] },
    { y:69, scale:0.67, xs:[13,23.6,34.1,44.7,55.3,65.9,76.4,87] },
    { y:75, scale:0.74, xs:[12,22.9,33.7,44.6,55.4,66.3,77.1,88] },
    { y:81, scale:0.82, xs:[11,22.1,33.3,44.4,55.6,66.7,77.9,89] },
    { y:87, scale:0.90, xs:[9,19.25,29.5,39.75,50,60.25,70.5,80.75,91] }
  ];
  const slots = rows.flatMap((r,row) => r.xs.map(x => Object.freeze({x,y:r.y,scale:r.scale,row})));
  return Object.freeze({width:1080,height:1920,slots:Object.freeze(slots)});
});
