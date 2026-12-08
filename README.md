# Sana Bir Mektup 🌸

Pembe lilyumlar ve beyaz güllerden oluşan, tamamen kodla çizilmiş 3D bir buketle hazırlanmış romantik bir mektup sayfası.

## Özellikler
- **3D buket** (Three.js): açılan pembe lilyumlar ve beyaz güller, kır çiçekleri, sargı kağıdı ve saten kurdele
- **Fırtına, buz ve kintsugi** etkileşimleri (basılı tutarak)
- **Daktilo efekti**: buz eriyince mektup harf harf yazılır
- **Final**: "Buketini Kabul Et" ile süzülen 3D taç yaprakları
- **Fon müziği**: sağ alttaki ♪ butonu
- Kendini çizen gül imza

## Çalıştırma
Bir yerel sunucuyla açmak en iyisi (ör. VS Code **Live Server** eklentisi).
Three.js CDN'den yüklendiği için internet bağlantısı gerekir.

## Müzik
Şarkı dosyasını `audio/the-safest-place.mp3` adıyla `audio/` klasörüne koy.
(Telif hakkı nedeniyle şarkı dosyası depoya eklenmez — bkz. `.gitignore`.)

## Yapı
```
index.html
css/  base · animations · components · sections
js/   bouquet3d · petals3d · typewriter · music · effects · storm · cards · particles · preloader · bouquet
audio/
```

— nimeslug
