// Stub SOLO para el build web en Vercel. El plugin real solo existe en la APK nativa.
// Si algún día se llamara en web, el import() rechaza y el try/catch existente lo captura.
throw new Error("background-geolocation no disponible en web (stub de build)")

export {}
