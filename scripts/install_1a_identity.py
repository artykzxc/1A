from pathlib import Path
from PIL import Image, ImageDraw
import re, json
root=Path.cwd()
p=root/'index.html'
s=p.read_text(encoding='utf-8')
assert json.loads((root/'package.json').read_text())['name']=='1a', 'Run from 1A root'
assert '1A — Расписание' in s and 'class="eyebrow">МУКР' in s and 'brand.css' not in s, 'Unexpected HTML or already installed'
paths='M32 61 L49 46 V114 M68 114 L94 46 L120 114 M79 90 H109'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#a5b4fc"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient></defs><rect width="160" height="160" rx="34" fill="#101c30"/><path d="{paths}" stroke="url(#g)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>'''
icons=root/'public/assets/icons'
icons.mkdir(parents=True,exist_ok=True)
(icons/'favicon.svg').write_text(svg,encoding='utf-8')
for name,size,maskable in [('apple-touch-icon.png',180,False),('icon-192.png',192,False),('icon-512.png',512,False),('maskable-512.png',512,True)]:
    n=size*3
    im=Image.new('RGB',(n,n),'#101c30')
    mask=Image.new('L',(n,n)); d=ImageDraw.Draw(mask)
    scale=n/160*(.84 if maskable else 1); off=(n-160*scale)/2
    def pt(x,y):return (round(x*scale+off),round(y*scale+off))
    w=round(9*scale)
    for line in [[(32,61),(49,46),(49,114)],[(68,114),(94,46),(120,114)],[(79,90),(109,90)]]:
        pts=[pt(*a) for a in line];d.line(pts,fill=255,width=w,joint='curve')
        for x,y in pts:d.ellipse((x-w/2,y-w/2,x+w/2,y+w/2),fill=255)
    gradient=Image.new('RGB',(n,n)); gd=ImageDraw.Draw(gradient)
    for y in range(n):
        t=y/max(1,n-1);gd.line((0,y,n,y),fill=tuple(round(a+(b-a)*t) for a,b in zip((165,180,252),(45,212,191))))
    im.paste(gradient,(0,0),mask);im.resize((size,size),Image.Resampling.LANCZOS).save(icons/name)
    print('[ OK ]',name)
s=re.sub(r'<link rel="icon"[^\n]+>', '<link rel="icon" type="image/svg+xml" href="/1A/assets/icons/favicon.svg">',s,count=1)
s=s.replace('name="apple-mobile-web-app-title" content="Расписание"','name="apple-mobile-web-app-title" content="1A"')
s=s.replace('</head>','    <link rel="stylesheet" href="/src/styles/brand.css">\n</head>',1)
s=s.replace('<div class="eyebrow">МУКР · ПИ, 2 курс</div>',f'<div class="eyebrow brand-eyebrow"><svg class="brand-mark" viewBox="0 0 160 160" aria-hidden="true"><path d="{paths}" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="brand-name">1A</span><span>· МУКР · ПИ, 2 курс</span></div>',1)
(root/'src/styles/brand.css').write_text('''/* 1A identity: theme-aware, compact mobile header */
.brand-eyebrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.brand-mark{width:25px;height:25px;flex:none;color:var(--acc);}
.brand-name{font-size:15px;font-weight:800;letter-spacing:.03em;color:var(--acc);}
''',encoding='utf-8')
p.write_text(s,encoding='utf-8')
print('[ OK ] 1A identity installed')
