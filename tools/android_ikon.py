# Nur Takip · Android simgeleri ve mağaza görselleri
# Kaynak: public/icon-512.png, public/icon-maskable-512.png, public/badge-96.png
# Kullanım (depo kökünde): python3 tools/android_ikon.py [mağaza çıktı klasörü]
import sys, os
from PIL import Image

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(KOK, 'public')
RES = os.path.join(KOK, 'android', 'app', 'src', 'main', 'res')
YESIL = (30, 106, 78)
ICERIK = [(247, 235, 207), (236, 222, 188), (227, 176, 75)]  # krem sayfalar, altın nokta
YOGUNLUK = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def kaydet(im, yol):
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    im.save(yol, optimize=True)


def yesili_ayikla(im):
    """Yeşil zemini saydam yapar; kenar yumuşatmasını korur."""
    im = im.convert('RGBA')
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            d = ((r - YESIL[0]) ** 2 + (g - YESIL[1]) ** 2 + (b - YESIL[2]) ** 2) ** .5
            if d < 3:
                px[x, y] = (0, 0, 0, 0)
                continue
            # en yakın içerik rengine göre karışım oranı
            c = min(ICERIK, key=lambda c: sum((p - q) ** 2 for p, q in zip((r, g, b), c)))
            dc = sum((p - q) ** 2 for p, q in zip(c, YESIL)) ** .5
            al = max(0.0, min(1.0, d / dc))
            if al >= .999:
                continue
            rr = [round(min(255, max(0, (p - (1 - al) * q) / al))) for p, q in zip((r, g, b), YESIL)]
            px[x, y] = (*rr, round(al * 255))
    return im


def main():
    ikon = Image.open(os.path.join(PUB, 'icon-512.png')).convert('RGBA')
    mask = Image.open(os.path.join(PUB, 'icon-maskable-512.png')).convert('RGBA')
    rozet = Image.open(os.path.join(PUB, 'badge-96.png')).convert('RGBA')
    on = yesili_ayikla(mask)

    for ad, k in YOGUNLUK.items():
        # eski tip simge (Android 7 ve öncesi): köşeleri yuvarlak kare
        s = round(48 * k)
        kaydet(ikon.resize((s, s), Image.LANCZOS), f'{RES}/mipmap-{ad}/ic_launcher.png')
        # uyarlanabilir simge ön katmanı: 108dp tuval, içerik 0.8 ölçekte (66dp güvenli daire içinde)
        t = round(108 * k)
        c = round(t * .8)
        tuval = Image.new('RGBA', (t, t), (0, 0, 0, 0))
        tuval.alpha_composite(on.resize((c, c), Image.LANCZOS), ((t - c) // 2, (t - c) // 2))
        kaydet(tuval, f'{RES}/mipmap-{ad}/ic_launcher_foreground.png')
        # tek renk (Android 13 temalı simge): aynı şekil, beyaz
        mono = Image.new('RGBA', (t, t), (255, 255, 255, 0))
        mono.putalpha(tuval.getchannel('A'))
        kaydet(mono, f'{RES}/mipmap-{ad}/ic_launcher_monochrome.png')
        # bildirim simgesi (24dp, beyaz/saydam)
        n = round(24 * k)
        kaydet(rozet.resize((n, n), Image.LANCZOS), f'{RES}/drawable-{ad}/ic_notification_icon.png')
        # açılış görseli (128dp)
        sp = round(128 * k)
        kaydet(ikon.resize((sp, sp), Image.LANCZOS), f'{RES}/drawable-{ad}/splash.png')

    if len(sys.argv) > 1:
        out = sys.argv[1]
        os.makedirs(out, exist_ok=True)
        # Play Store simgesi: 512x512, tam kare (Play köşeleri kendisi yuvarlar)
        mask.convert('RGB').save(os.path.join(out, 'play-simge-512.png'), optimize=True)
    print('tamam')


main()
