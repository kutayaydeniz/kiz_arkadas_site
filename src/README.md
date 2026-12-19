# Kaynaklar

Her bölüm tek bir HTML dosyası olarak üretilir; resimler dosyanın içine gömülür.

| Klasör | Bölüm |
|---|---|
| `mentese/` | I · Menteşe (ilk buluşma) |
| `izmir/` | II · İzmir (Çeşme Kalesi) |
| `eskisehir/` | III · Eskişehir (karlı gece) |
| `fethiye/` | IV · Fethiye |
| `kitap/` | Bölümleri sırayla açan kitap kabuğu |

Derleme (her klasörde `out/` içindeki resimler kullanılır):

```bash
cd src && for d in mentese izmir eskisehir fethiye; do (cd $d && python3 build.py); done && (cd kitap && python3 build.py) && cp kitap/kitap.html ../public/index.html
```

`public/index.html`, Cloudflare'in yayınladığı sayfadır.
