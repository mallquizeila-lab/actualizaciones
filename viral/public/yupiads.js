// 📣 YUPIADS — puente a AdMob para la app de Yupicards en Play Store.
// En la WEB normal (navegador) NO hace absolutamente nada: todas las funciones son seguras y vacías.
// Dentro de la APP (Capacitor con el plugin @capacitor-community/admob) muestra los anuncios nativos.
// Los IDs reales los inyecta la app en window.YUPIADS_IDS; mientras tanto usa los IDs de PRUEBA de Google
// (seguros: no generan ingresos ni sanciones). ⚠️ Antes de publicar con dinero real hay que poner los IDs reales
// y NUNCA tocar tus propios anuncios (AdMob banea por "clics propios").
(() => {
  const Cap = window.Capacitor;
  // Dentro de la app, la pagina se carga remota desde yupitok.com; el plugin nativo se obtiene
  // con Capacitor.registerPlugin (el puente inyectado), NO con Cap.Plugins (que no existe en remoto).
  const enApp = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform() && typeof Cap.registerPlugin === 'function');
  const AdMob = enApp ? Cap.registerPlugin('AdMob') : null;
  const nativo = !!AdMob;
  // IDs de PRUEBA oficiales de Google (https://developers.google.com/admob/android/test-ads)
  const TEST = {
    banner: 'ca-app-pub-3940256099942544/6300978111',
    inter: 'ca-app-pub-3940256099942544/1033173712',
    premio: 'ca-app-pub-3940256099942544/5224354917',
  };
  const ID = k => (window.YUPIADS_IDS && window.YUPIADS_IDS[k]) || TEST[k];
  let arrancado = false, interListo = false;

  async function init() {
    if (!nativo || arrancado) return; arrancado = true;
    try {
      await AdMob.initialize({ initializeForTesting: !window.YUPIADS_IDS });
      // Nota: NO mostramos banner fijo porque taparia la mano de cartas.
      // Monetizamos con intersticial (entre partidas) y premiado (opcional). El banner queda disponible por si se quiere.
      prepInter();
    } catch (e) {}
  }
  async function banner(ver) {
    if (!nativo) return;
    try {
      if (ver) await AdMob.showBanner({ adId: ID('banner'), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !window.YUPIADS_IDS });
      else await AdMob.hideBanner();
    } catch (e) {}
  }
  async function prepInter() {
    if (!nativo) return;
    try { await AdMob.prepareInterstitial({ adId: ID('inter'), isTesting: !window.YUPIADS_IDS }); interListo = true; } catch (e) { interListo = false; }
  }
  // Anuncio de pantalla completa entre partidas. Devuelve true si se mostró.
  async function intersticial() {
    if (!nativo) return false;
    try {
      if (!interListo) await AdMob.prepareInterstitial({ adId: ID('inter'), isTesting: !window.YUPIADS_IDS });
      await AdMob.showInterstitial();
      interListo = false; prepInter();
      return true;
    } catch (e) { prepInter(); return false; }
  }
  // Anuncio PREMIADO (opcional): el usuario elige verlo para ganar un extra. Devuelve true si lo terminó.
  async function premiado() {
    if (!nativo) return false;
    try {
      await AdMob.prepareRewardVideoAd({ adId: ID('premio'), isTesting: !window.YUPIADS_IDS });
      const r = await AdMob.showRewardVideoAd();
      return !!r;
    } catch (e) { return false; }
  }

  window.YUPIADS = { init, banner, intersticial, premiado, nativo };
})();
