package com.baadudox.registrojornada;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.example.app.LocationService;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        
        startLocationService();
    }
    
    private void startLocationService() {
        Intent serviceIntent = new Intent(this, LocationService.class);
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(serviceIntent);
        } else {
            startService(serviceIntent);
        }
    }
    
    @Override
    public void onDestroy() {
        super.onDestroy();
        // El servicio continuará ejecutándose en segundo plano
    }
}
