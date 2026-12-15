export const environment = {
  production: true,
  apiUrl: '', // Resuelto vía Nginx Reverse Proxy (/api y /socket.io) en el mismo origen
  tiempoInactividadMs: 5 * 60 * 1000, // 5 minutos Zero-Trust
  firebaseConfig: {
    apiKey: 'AIzaSyCJWeLWWUn7nu65J9TC0WzPwpyqvfouf8s',
    authDomain: 'itd-archivohistorico-2026.firebaseapp.com',
    projectId: 'itd-archivohistorico-2026',
    storageBucket: 'itd-archivohistorico-2026.firebasestorage.app',
    messagingSenderId: '146092613966',
    appId: '1:146092613966:web:bc42847a8be8c1d7337e1f',
    measurementId: 'G-P4Y70F13ME',
  },
};