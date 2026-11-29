from PIL import Image, ImageDraw
def make(size, maskable, path):
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    g = (30, 106, 78, 255)
    if maskable:
        d.rectangle([0, 0, S, S], fill=g)
        pad = S * 0.22
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=g)
        pad = S * 0.18
    w = S - 2 * pad; cx = S / 2; top = pad + w * 0.16; bot = pad + w * 0.84
    cream = (247, 235, 207, 255); gold = (227, 176, 75, 255)
    # açık kitap: iki sayfa
    d.polygon([(cx, top + w*0.06), (pad + w*0.02, top), (pad + w*0.02, bot - w*0.06), (cx, bot)], fill=cream)
    d.polygon([(cx, top + w*0.06), (S - pad - w*0.02, top), (S - pad - w*0.02, bot - w*0.06), (cx, bot)], fill=(236, 222, 188, 255))
    d.line([(cx, top + w*0.06), (cx, bot)], fill=g, width=int(S*0.012))
    # nur: üstte küçük ışık
    r = w * 0.07
    d.ellipse([cx - r, pad - r*0.2, cx + r, pad + r*1.8], fill=gold)
    im = im.resize((size, size), Image.LANCZOS)
    im.save(path)
make(192, False, 'public/icon-192.png')
make(512, False, 'public/icon-512.png')
make(512, True, 'public/icon-maskable-512.png')
print('ok')
