package com.baadudox.registrojornada;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.example.app.LocationService;
import com.example.app.LocationServicePlugin;
import com.example.app.HuaweiPushPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {

        registerPlugin(LocationServicePlugin.class);
        registerPlugin(HuaweiPushPlugin.class);

        super.onCreate(savedInstanceState);

        registerPlugin(LocationServicePlugin.class);

        startLocationService();
    }

    private void startLocationService() {
        // No arrancar si aún no hay permiso de ubicación (evita SecurityException en Android 14+)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            Log.w("MainActivity", "Sin permiso de ubicación; el servicio se iniciará en la próxima apertura");
            return;
        }

        try {
            Intent serviceIntent = new Intent(this, LocationService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
        } catch (Exception e) {
            Log.e("MainActivity", "No se pudo iniciar LocationService", e);
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        // El servicio continuará ejecutándose en segundo plano
    }
}

