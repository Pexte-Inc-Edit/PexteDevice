/* PextePhone HTML - start */
(function () {
  PX.initSystem();
  PX.relabel(document);
  document.documentElement.lang = PX.S.lang;
  // start powered on (boot animation), like turning the phone on
  PX.boot();
  window.addEventListener('beforeunload', () => PX.saveNow());
})();
