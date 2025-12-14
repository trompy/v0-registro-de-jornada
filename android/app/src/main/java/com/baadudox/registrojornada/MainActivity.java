package com.baadudox.registrojornada;

import android.os.Bundle;
<<<<<<< HEAD
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebSettings;
=======
>>>>>>> 4779636e86a1b22d071f01533b35ea29bc7c2732
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
<<<<<<< HEAD
        
        // Configurar CookieManager ANTES de que se cree el WebView
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
        
        // Habilitar persistencia de cookies
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
            cookieManager.flush();
        }
        
        // Habilitar almacenamiento de datos para WebView
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(true);
            
            // Habilitar cache para mejorar rendimiento
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            // setAppCacheEnabled está completamente removido en Android API 33+
            
            // Forzar que las cookies se guarden
            cookieManager.setAcceptCookie(true);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.LOLLIPOP) {
                cookieManager.flush();
            }
        }
    }
    
    @Override
    public void onResume() {
        super.onResume();
        // Asegurar que las cookies se mantengan al reanudar la app
        CookieManager cookieManager = CookieManager.getInstance();
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.flush();
        }
=======
>>>>>>> 4779636e86a1b22d071f01533b35ea29bc7c2732
    }
}
