package com.plume.app;

import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import com.getcapacitor.BridgeActivity;

/**
 * Au tap d'une notification, l'intent porte « conversationId ». On le transmet
 * a la couche web (evenement + variable globale) pour ouvrir directement la
 * bonne conversation, que l'app demarre a froid ou soit deja ouverte.
 */
public class MainActivity extends BridgeActivity {

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // Activite recreee (rotation, memoire) : la notification a deja ete traitee.
    if (savedInstanceState == null) handleNotificationIntent(getIntent());
    // Pas de vibration automatique d'Android sur un appui long : l'appli
    // vibre elle-meme seulement quand il le faut (ex. secret du logo a 15 s).
    try {
      if (getBridge() != null && getBridge().getWebView() != null) {
        getBridge().getWebView().setHapticFeedbackEnabled(false);
        // Pont minimal : la page peut seulement activer/couper l'ecran
        // securise (pas de capture ni d'enregistrement d'ecran).
        getBridge().getWebView().addJavascriptInterface(new SecureScreen(), "PlumeSecure");
        // OST des chapitres : la musique programmee par l'auteur demarre seule.
        getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
      }
    } catch (Exception ignored) {}
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    handleNotificationIntent(intent);
  }

  private void handleNotificationIntent(Intent intent) {
    if (intent == null) return;
    // Relance depuis les applis recentes : Android rejoue l'intent d'origine
    // (celui de la notification). On l'ignore pour revenir sur l'accueil.
    if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    final String conversationId = intent.getStringExtra("conversationId");
    if (conversationId == null || conversationId.isEmpty()) return;
    // Consommee une seule fois : une recreation de l'activite ne la rejoue pas.
    intent.removeExtra("conversationId");
    setIntent(intent);

    final String idJs = jsString(conversationId);
    final String js =
        "window.__plumePendingChat=" + idJs + ";" +
        "try{window.dispatchEvent(new CustomEvent('plume:push-open',{detail:{conversationId:" + idJs + "}}));}catch(e){}";

    // Laisse la WebView se preparer (demarrage a froid), puis injecte.
    getWindow().getDecorView().postDelayed(new Runnable() {
      @Override
      public void run() {
        try {
          if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript(js, null);
          }
        } catch (Exception ignored) {}
      }
    }, 1200);
  }

  private static String jsString(String s) {
    return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
  }

  /** Ecran securise (FLAG_SECURE) : bloque captures et enregistrements d'ecran. */
  private class SecureScreen {
    @JavascriptInterface
    public void setSecure(final boolean on) {
      runOnUiThread(new Runnable() {
        @Override
        public void run() {
          if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
          else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
      });
    }
  }
}
