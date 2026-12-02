"""Genere index.html + compositions/ pour la pub PLUME v2 (1080x1920, 39,5 s).
Temps calés sur assets/transcript.json (voix « Manon »). Relancer : python3 tools/build.py"""
import json
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMP = ROOT / 'compositions'
COMP.mkdir(exist_ok=True)
TOTAL = 39.5

VIOLET, BG, DARK, INK, LILAC = '#7C3AED', '#FAF8FD', '#14100D', '#241A14', '#EBE4FB'
FONTS = """@font-face{font-family:'Fraunces';src:url('assets/fonts/Fraunces-normal-400-800.ttf') format('truetype');font-weight:400 800;font-style:normal}
@font-face{font-family:'Fraunces';src:url('assets/fonts/Fraunces-italic-400-700.ttf') format('truetype');font-weight:400 700;font-style:italic}
@font-face{font-family:'Bricolage Grotesque';src:url('assets/fonts/BricolageGrotesque-normal-400-800.ttf') format('truetype');font-weight:400 800;font-style:normal}
@font-face{font-family:'Caveat';src:url('assets/fonts/Caveat-normal-700.ttf') format('truetype');font-weight:700;font-style:normal}"""

BASE_CSS = f"""{FONTS}
#root{{position:absolute;inset:0;overflow:hidden;font-family:'Bricolage Grotesque',sans-serif;color:{INK}}}
.bg{{position:absolute;inset:0}}
.glow{{position:absolute;width:1400px;height:1400px;border-radius:50%;left:-160px;top:0;background:radial-gradient(circle,rgba(124,58,237,.16) 0%,rgba(124,58,237,0) 62%)}}
.phone{{position:absolute;left:304px;top:190px;width:472px;height:996px;border-radius:64px;background:#17121C;box-shadow:0 50px 100px rgba(36,26,20,.28),0 0 0 2px #2c2533 inset}}
.screen{{position:absolute;left:12px;top:12px;width:448px;height:972px;border-radius:52px;overflow:hidden;background:#fff}}
.screen img{{position:absolute;left:0;top:0;width:448px;height:auto;display:block}}
.island{{position:absolute;left:50%;top:22px;width:110px;height:32px;margin-left:-55px;border-radius:18px;background:#0b0910}}
.kw{{position:absolute;font-family:'Caveat',cursive;font-weight:700;color:{VIOLET};white-space:nowrap;line-height:1}}
.chip{{position:absolute;padding:18px 30px;border-radius:999px;background:#fff;color:{INK};font:700 40px/1 'Bricolage Grotesque',sans-serif;box-shadow:0 18px 40px rgba(124,58,237,.22),0 0 0 2px {LILAC} inset;white-space:nowrap}}
.chip b{{color:{VIOLET}}}
.serif{{font-family:'Fraunces',serif;letter-spacing:-.02em}}
.tap{{position:absolute;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;background:rgba(124,58,237,.28);border:3px solid rgba(255,255,255,.9);box-shadow:0 6px 18px rgba(0,0,0,.2);opacity:0}}
"""


def phone(sid, screens, extra=''):
    imgs = ''.join(
        f'<img id="{sid}-{i}" src="assets/screens/{s}.png" alt="" style="opacity:{1 if i == 0 else 0}">'
        for i, s in enumerate(screens))
    return f'<div class="phone" id="{sid}-phone"{extra}><div class="screen" id="{sid}-scr">{imgs}</div><div class="island"></div></div>'


def scene(sid, dur, body, script, bg=BG):
    html = f"""<template id="{sid}-template">
  <style>
{BASE_CSS}
  </style>
  <div id="root" data-composition-id="{sid}" data-width="1080" data-height="1920" data-duration="{dur}" data-layout-allow-overflow data-layout-allow-overlap>
    <div class="bg" id="{sid}-bg" style="background:{bg}"></div>
    {body}
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
{script}
    window.__timelines["{sid}"] = tl;
  </script>
</template>
"""
    (COMP / f'{sid}.html').write_text(html, encoding='utf-8')


def swap(sid, a, b, t, mode='fade'):
    """Change d'ecran dans le telephone a l'instant t."""
    if mode == 'up':
        return (f"    tl.to('#{sid}-{a}',{{y:-260,opacity:0,duration:.45,ease:'power2.in'}},{t});\n"
                f"    tl.fromTo('#{sid}-{b}',{{y:320,opacity:0}},{{y:0,opacity:1,duration:.55,ease:'power3.out'}},{t + .12});\n")
    if mode == 'left':
        return (f"    tl.to('#{sid}-{a}',{{x:-448,duration:.5,ease:'power3.inOut'}},{t});\n"
                f"    tl.fromTo('#{sid}-{b}',{{x:448,opacity:1}},{{x:0,opacity:1,duration:.5,ease:'power3.inOut'}},{t});\n")
    return (f"    tl.fromTo('#{sid}-{b}',{{opacity:0,scale:1.04}},{{opacity:1,scale:1,duration:.35,ease:'power2.out'}},{t});\n"
            f"    tl.set('#{sid}-{a}',{{opacity:0}},{t + .36});\n")


def pop(sel, t, dur=.5, frm='scale:.4,opacity:0', to='scale:1,opacity:1'):
    return f"    tl.fromTo('{sel}',{{{frm}}},{{{to},duration:{dur},ease:'back.out(1.8)'}},{t});\n"


def out(sel, t, dur=.3):
    return f"    tl.to('{sel}',{{opacity:0,scale:.9,duration:{dur},ease:'power2.in'}},{t});\n"


def tap(sid, x, y, t, dy=0):
    s = f"    tl.set('#{sid}-tap',{{left:{x},top:{y},y:0,opacity:0,scale:1}},{t - .01});\n"
    s += f"    tl.to('#{sid}-tap',{{opacity:1,scale:.8,duration:.15}},{t});\n"
    if dy:
        s += f"    tl.to('#{sid}-tap',{{y:{dy},duration:.45,ease:'power2.inOut'}},{t + .15});\n"
    s += f"    tl.to('#{sid}-tap',{{opacity:0,scale:1.3,duration:.25}},{t + (.6 if dy else .3)});\n"
    return s


SCENES = []  # (id, start, dur)

# ---------- S1 : accroche typographique (0 -> 5.45) ----------
covers = [('cartographe', -60, 1050, -9), ('lunes', 900, 1000, 8), ('maison', 40, 1420, 7), ('etoiles', 820, 1380, -6)]
cov = ''.join(f'<div id="intro-c{i}" style="position:absolute;left:{x}px;top:{y}px;width:220px;height:330px;border-radius:14px;overflow:hidden;box-shadow:0 30px 60px rgba(36,26,20,.25);transform:rotate({r}deg)"><img src="assets/covers/cover-{n}.png" alt="" style="width:100%;height:100%;object-fit:cover"></div>'
              for i, (n, x, y, r) in enumerate(covers))
W1 = [('Il y a des', .0), ('histoires', .4), ('qui n’attendent', 1.0), ('que', 1.85)]
W2 = [('Et', 2.72), ('d’autres…', 2.84), ('que', 3.75), ('toi', 3.9), ('seul', 4.2), ('peux', 4.4)]
l1 = ' '.join(f'<span id="intro-a{i}" style="display:inline-block">{escape(w)}</span>' for i, (w, _) in enumerate(W1))
l2 = ' '.join(f'<span id="intro-b{i}" style="display:inline-block">{escape(w)}</span>' for i, (w, _) in enumerate(W2))
body = f"""<div class="glow"></div>{cov}
<div id="intro-l1" class="serif" style="position:absolute;left:90px;right:90px;top:600px;text-align:center;font-size:96px;font-weight:600;line-height:1.08">{l1}<br><span id="intro-toi1" class="kw" style="position:relative;font-size:150px;display:inline-block">toi…</span></div>
<div id="intro-l2" class="serif" style="position:absolute;left:90px;right:90px;top:720px;text-align:center;font-size:96px;font-weight:600;line-height:1.08">{l2}<br><span id="intro-ecr" class="kw" style="position:relative;font-size:190px;display:inline-block">écrire.</span>
<svg id="intro-line" width="560" height="40" viewBox="0 0 560 40" style="position:absolute;left:170px;top:330px;overflow:visible"><path id="intro-path" d="M10 26 C 140 6, 300 40, 550 14" fill="none" stroke="{VIOLET}" stroke-width="9" stroke-linecap="round" stroke-dasharray="600" stroke-dashoffset="600"/></svg></div>"""
sc = ''
for i in range(4):
    sc += f"    tl.fromTo('#intro-c{i}',{{y:{40 if i % 2 else -30}}},{{y:{-60 if i % 2 else 50},duration:5.45,ease:'none'}},0);\n"
for i, (_, t) in enumerate(W1):
    if t == 0:
        continue
    sc += f"    tl.fromTo('#intro-a{i}',{{y:50,opacity:0}},{{y:0,opacity:1,duration:.45,ease:'power3.out'}},{t});\n"
sc += pop('#intro-toi1', 2.02, .55, 'scale:.5,opacity:0,rotation:-8', 'scale:1,opacity:1,rotation:0')
sc += "    tl.to('#intro-l1',{y:-300,opacity:.25,scale:.8,duration:.6,ease:'power3.inOut'},2.62);\n"
for i, (_, t) in enumerate(W2):
    sc += f"    tl.fromTo('#intro-b{i}',{{y:50,opacity:0}},{{y:0,opacity:1,duration:.45,ease:'power3.out'}},{t});\n"
sc += pop('#intro-ecr', 4.72, .6, 'scale:.4,opacity:0,rotation:6', 'scale:1,opacity:1,rotation:0')
sc += "    tl.to('#intro-path',{strokeDashoffset:0,duration:.5,ease:'power2.out'},4.95);\n"
sc += "    tl.to(['#intro-l1','#intro-l2'],{scale:1.06,duration:.4,ease:'power2.in'},5.05);\n"
scene('intro', 5.45, body, sc)
SCENES.append(('intro', 0, 5.45))

# ---------- S2 : logo PLUME (5.45 -> 9.35) ----------
body = f"""<div id="logo-flood" style="position:absolute;left:540px;top:960px;width:2400px;height:2400px;margin:-1200px 0 0 -1200px;border-radius:50%;background:{VIOLET}"></div>
<div id="logo-glow" style="position:absolute;inset:0;background:radial-gradient(circle at 50% 38%,rgba(255,255,255,.22),rgba(255,255,255,0) 55%);opacity:0"></div>
<img id="logo-icon" src="assets/brand/icon-only.png" alt="" style="position:absolute;left:390px;top:420px;width:300px;height:300px;border-radius:72px;box-shadow:0 0 0 6px rgba(255,255,255,.9),0 40px 80px rgba(20,16,13,.35)">
<div id="logo-word" style="position:absolute;left:0;right:0;top:770px;text-align:center;color:#fff;font:800 150px/1 'Bricolage Grotesque',sans-serif;letter-spacing:.16em;padding-left:.16em">{''.join(f'<span id="logo-l{i}" style="display:inline-block">{c}</span>' for i, c in enumerate('PLUME'))}</div>
<div id="logo-tag" class="serif" style="position:absolute;left:80px;right:80px;top:1000px;text-align:center;color:#fff;font-size:70px;font-weight:500;line-height:1.15"><span id="logo-t0" style="display:inline-block">La nouvelle maison</span><br><span id="logo-t1" style="display:inline-block">des <i class="kw" style="position:relative;color:#fff;font-size:96px">lecteurs</i></span> <span id="logo-t2" style="display:inline-block">et des <i class="kw" style="position:relative;color:#FDE68A;font-size:96px">auteurs</i></span></div>"""
sc = "    tl.fromTo('#logo-flood',{scale:0},{scale:1,duration:.7,ease:'power3.inOut'},0);\n"
sc += "    tl.to('#logo-glow',{opacity:1,duration:.6},.4);\n"
sc += pop('#logo-icon', .5, .7, 'scale:0,rotation:-25,opacity:0', 'scale:1,rotation:0,opacity:1')
for i in range(5):
    sc += f"    tl.fromTo('#logo-l{i}',{{y:80,opacity:0}},{{y:0,opacity:1,duration:.45,ease:'power3.out'}},{.63 + i * .06});\n"
for i, t in enumerate([1.5, 2.75, 3.06]):
    sc += f"    tl.fromTo('#logo-t{i}',{{y:40,opacity:0}},{{y:0,opacity:1,duration:.45,ease:'power3.out'}},{t});\n"
sc += "    tl.to('#logo-icon',{y:-18,duration:3,ease:'sine.inOut'},.9);\n"
scene('logo', 3.9, body, sc, bg=BG)
SCENES.append(('logo', 5.45, 3.9))

# ---------- S3 : lecture, themes, polices, voix (9.35 -> 15.35) ----------
bars = ''.join(f'<div class="bar" id="read-bar{i}" style="position:absolute;left:{i * 26}px;bottom:0;width:14px;height:110px;border-radius:7px;background:{VIOLET};transform-origin:50% 100%"></div>' for i in range(9))
body = f"""<div class="glow"></div><div id="read-dark" style="position:absolute;inset:0;background:{DARK};opacity:0"></div>
{phone('read', ['reader', 'reader-scroll', 'reader-settings-sepia', 'reader-sepia', 'reader-oled'])}
<div class="tap" id="read-tap"></div>
<div class="chip" id="read-k0" style="left:60px;top:250px"><b>Lis</b> où tu veux</div>
<div class="chip" id="read-k1" style="left:640px;top:520px">Thème</div>
<div class="chip" id="read-k2" style="left:70px;top:760px;font-family:'Fraunces',serif;font-style:italic">Police</div>
<div id="read-wave" style="position:absolute;left:800px;top:840px;width:220px;height:110px">{bars}</div>
<div class="chip" id="read-k3" style="left:600px;top:990px">🎧 À voix haute</div>"""
sc = "    tl.fromTo('#read-phone',{y:900},{y:0,duration:.7,ease:'expo.out'},0);\n"
sc += pop('#read-k0', .14)
sc += tap('read', 540, 900, 1.0, -380)
sc += swap('read', 0, 1, 1.2, 'up')
sc += out('#read-k0', 2.4)
sc += tap('read', 680, 230, 2.5)
sc += swap('read', 1, 2, 2.8)
sc += pop('#read-k1', 2.8)
sc += swap('read', 2, 3, 3.35)
sc += pop('#read-k2', 3.35)
sc += out('#read-k1', 3.95) + out('#read-k2', 3.95)
sc += swap('read', 3, 4, 4.0)
sc += "    tl.to('#read-dark',{opacity:1,duration:.5,ease:'power2.inOut'},4.0);\n"
sc += pop('#read-k3', 4.6)
sc += "    tl.fromTo('#read-wave',{opacity:0},{opacity:1,duration:.3},4.6);\n"
for i in range(9):
    for k in range(6):
        sc += f"    tl.to('#read-bar{i}',{{scaleY:{[.3, .9, .5, 1, .4, .7][(i + k) % 6]},duration:.2,ease:'sine.inOut'}},{4.6 + k * .2});\n"
sc += "    tl.to('#read-phone',{scale:1.04,duration:1.4,ease:'sine.inOut'},4.6);\n"
scene('read', 6.0, body, sc)
SCENES.append(('read', 9.35, 6.0))

# ---------- S4 : atelier d'ecriture (15.35 -> 23.45) ----------
body = f"""<div class="glow"></div>
<div id="write-title" class="serif" style="position:absolute;left:0;right:0;top:700px;text-align:center;font-size:150px;font-weight:700;line-height:1">Tu <span class="kw" style="position:relative;font-size:210px">écris</span> ?</div>
{phone('write', ['workshop', 'chapters', 'workshop', 'profile', 'book-edit', 'book-edit-2'])}
<div class="tap" id="write-tap"></div>
<div class="chip" id="write-k0" style="left:40px;top:300px">📖 <b>Chapitres</b></div>
<div class="chip" id="write-k1" style="left:700px;top:470px">📚 <b>Tomes</b></div>
<div class="chip" id="write-k2" style="left:30px;top:680px">🎨 <b>Couverture</b></div>
<div class="chip" id="write-k3" style="left:640px;top:880px">🖼️ <b>Bannière</b></div>
<div class="kw" id="write-k4" style="left:330px;top:1050px;font-size:110px;transform:rotate(-4deg)">page après page</div>"""
sc = "    tl.fromTo('#write-title',{scale:.6,opacity:0},{scale:1,opacity:1,duration:.5,ease:'back.out(1.6)'},.05);\n"
sc += "    tl.to('#write-title',{y:-560,scale:.45,opacity:0,duration:.55,ease:'power3.inOut'},.68);\n"
sc += "    tl.fromTo('#write-phone',{y:950},{y:0,duration:.75,ease:'expo.out'},.72);\n"
sc += tap('write', 760, 440, 2.0)
sc += swap('write', 0, 1, 2.23, 'left') + pop('#write-k0', 2.23)
sc += pop('#write-k1', 3.13)
sc += swap('write', 1, 2, 3.84, 'left') + pop('#write-k2', 3.84)
sc += "    tl.to('#write-2',{scale:1.7,transformOrigin:'22% 22%',duration:.6,ease:'power2.inOut'},4.4);\n"
sc += swap('write', 2, 3, 4.75, 'left') + pop('#write-k3', 4.75)
sc += ''.join(out(f'#write-k{i}', 5.55, .3) for i in range(4))
sc += swap('write', 3, 4, 5.68, 'up')
sc += tap('write', 540, 900, 6.8, -380)
sc += swap('write', 4, 5, 7.05, 'up')
sc += pop('#write-k4', 7.1, .55, 'scale:.5,opacity:0,rotation:-14', 'scale:1,opacity:1,rotation:-4')
scene('write', 8.1, body, sc)
SCENES.append(('write', 15.35, 8.1))

# ---------- S5 : partage, clubs, trophees (23.45 -> 29.35) ----------
body = f"""<div class="glow"></div>
{phone('share', ['home-scroll', 'club-chat', 'trophies'])}
<div class="chip" id="share-k0" style="left:50px;top:300px">❤️ Coups de <b>cœur</b></div>
<div class="chip" id="share-k1" style="left:560px;top:560px">💬 Clubs de <b>lecture</b></div>
<div class="chip" id="share-k2" style="left:60px;top:820px">🏆 <b>Trophées</b></div>
{''.join(f'<div id="share-h{i}" style="position:absolute;left:{x}px;top:1000px;font-size:{s}px;opacity:0">{e}</div>' for i, (x, s, e) in enumerate([(180, 70, '❤️'), (820, 56, '💜'), (300, 50, '❤️'), (700, 64, '💜')]))}
{''.join(f'<div id="share-s{i}" style="position:absolute;left:{x}px;top:{y}px;font-size:60px;opacity:0;color:#F5B700">✦</div>' for i, (x, y) in enumerate([(240, 560), (800, 420), (860, 760), (190, 960), (540, 260)]))}"""
sc = "    tl.fromTo('#share-phone',{y:950,rotation:-4},{y:0,rotation:0,duration:.7,ease:'expo.out'},0);\n"
sc += pop('#share-k0', .1)
for i in range(4):
    sc += f"    tl.fromTo('#share-h{i}',{{y:0,opacity:0,scale:.5}},{{y:-{500 + i * 90},opacity:1,scale:1.1,duration:1.1,ease:'power1.out'}},{.15 + i * .18});\n"
    sc += f"    tl.to('#share-h{i}',{{opacity:0,duration:.35}},{1.3 + i * .18});\n"
sc += swap('share', 0, 1, 1.49, 'left') + out('#share-k0', 1.4) + pop('#share-k1', 1.49)
sc += swap('share', 1, 2, 2.98, 'left') + out('#share-k1', 2.9) + pop('#share-k2', 2.98)
for i in range(5):
    sc += f"    tl.fromTo('#share-s{i}',{{scale:0,opacity:0,rotation:0}},{{scale:1.2,opacity:1,rotation:90,duration:.4,ease:'back.out(2)'}},{3.1 + i * .1});\n"
    sc += f"    tl.to('#share-s{i}',{{scale:0,opacity:0,duration:.4}},{3.9 + i * .1});\n"
sc += "    tl.to('#share-phone',{scale:1.05,duration:2.5,ease:'sine.inOut'},3.0);\n"
sc += out('#share-k2', 5.5)
scene('share', 5.9, body, sc)
SCENES.append(('share', 23.45, 5.9))

# ---------- S6 : 6 langues (29.35 -> 34.55) ----------
LANGS = [('fr', 'Français', .14), ('en', 'English', .99), ('es', 'Español', 1.84), ('pt', 'Português', 2.82), ('de', 'Deutsch', 3.84), ('ar', 'العربية', 4.64)]
words = ''.join(f'<div id="lang-w{i}" style="position:absolute;left:0;right:0;top:{90 if i else 90}px;text-align:center;opacity:0;font:800 120px/1.2 \'Bricolage Grotesque\',\'Noto Sans Arabic\',sans-serif;color:{VIOLET}">{n}</div>' for i, (_, n, _) in enumerate(LANGS))
dots = ''.join(f'<div id="lang-d{i}" style="position:absolute;left:{330 + i * 76}px;top:1160px;width:40px;height:40px;border-radius:50%;background:{LILAC};border:3px solid {VIOLET}"></div>' for i in range(6))
body = f"""<div class="glow"></div><div id="lang-ws" style="position:absolute;inset:0">{words}</div>
<div id="lang-pw" style="position:absolute;left:0;top:70px;width:1080px;height:1920px;transform-origin:540px 690px">{phone('lang', ['home-' + c for c, _, _ in LANGS], ' style="top:230px;transform:scale(.92);transform-origin:50% 0"')}</div>"""
sc = "    tl.fromTo('#lang-pw',{y:900},{y:0,duration:.6,ease:'expo.out'},0);\n"
for i, (_, _, t) in enumerate(LANGS):
    sc += f"    tl.fromTo('#lang-w{i}',{{y:60,opacity:0}},{{y:0,opacity:1,duration:.35,ease:'power3.out'}},{t});\n"
    if i < 5:
        sc += f"    tl.to('#lang-w{i}',{{y:-60,opacity:0,duration:.3,ease:'power2.in'}},{LANGS[i + 1][2] - .25});\n"
    if i:
        sc += swap('lang', i - 1, i, t)
        sc += f"    tl.to('#lang-pw',{{scale:.96,duration:.12,ease:'power2.out'}},{t});\n    tl.to('#lang-pw',{{scale:1,duration:.3,ease:'back.out(2)'}},{t + .12});\n"
    if False: sc += f"    tl.to('#lang-d{i}',{{backgroundColor:'{VIOLET}',scale:1.25,duration:.3,ease:'back.out(2)'}},{t});\n"
scene('lang', 5.2, body, sc)
SCENES.append(('lang', 29.35, 5.2))

# ---------- S7 : fin, logo (34.55 -> 39.5) ----------
body = f"""<div id="end-glow" style="position:absolute;inset:0;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.25),rgba(255,255,255,0) 55%)"></div>
<img id="end-icon" src="assets/brand/icon-only.png" alt="" style="position:absolute;left:415px;top:330px;width:250px;height:250px;border-radius:60px;box-shadow:0 0 0 6px rgba(255,255,255,.9),0 40px 80px rgba(20,16,13,.35)">
<div id="end-word" style="position:absolute;left:0;right:0;top:630px;text-align:center;color:#fff;font:800 150px/1 'Bricolage Grotesque',sans-serif;letter-spacing:.16em;padding-left:.16em">PLUME</div>
<div class="serif" style="position:absolute;left:0;right:0;top:880px;text-align:center;color:#fff;font-size:110px;font-weight:600;line-height:1.15">
<div id="end-a">Lis.</div><div id="end-b">Écris.</div><div id="end-c" class="kw" style="position:relative;color:#FDE68A;font-size:150px;margin-top:10px">Raconte-toi.</div></div>"""
sc = "    tl.fromTo('#end-icon',{scale:0,rotation:-30},{scale:1,rotation:0,duration:.7,ease:'back.out(1.7)'},0);\n"
sc += "    tl.fromTo('#end-word',{y:60,opacity:0,scaleX:1.4},{y:0,opacity:1,scaleX:1,duration:.8,ease:'power3.out'},.16);\n"
for sel, t in [('#end-a', 1.04), ('#end-b', 1.55)]:
    sc += f"    tl.fromTo('{sel}',{{y:50,opacity:0}},{{y:0,opacity:1,duration:.4,ease:'power3.out'}},{t});\n"
sc += pop('#end-c', 2.07, .6, 'scale:.4,opacity:0,rotation:-10', 'scale:1,opacity:1,rotation:-3')
sc += "    tl.to('#end-icon',{y:-14,duration:2.4,ease:'sine.inOut'},2.4);\n"
scene('end', 4.95, body, sc, bg=VIOLET)
SCENES.append(('end', 34.55, 4.95))

# ---------- Sous-titres (zone sure : bas de la bande 168-1330 px) ----------
asr = json.loads((ROOT / 'assets/transcript.json').read_text(encoding='utf-8'))
FIX = {'Lies': 'Lis', 'peut': 'peux', 'Plume,': 'PLUME.', 'toi,': 'toi…', 'écris,': 'écris ?', "t'attend,": 't’attend.',
       'chapitre,': 'Chapitres,', 'tome,': 'tomes,', 'bannière,': 'bannière :', 'police': 'police…', 'allemand': 'allemand…',
       'lecture': 'lecture,', 'veux,': 'veux,', 'lis,': 'Lis.', 'raconte-toi.': 'Raconte-toi.'}
words = [dict(w, text=FIX.get(w['text'], w['text']).replace("'", '’')) for w in asr]
words[0]['start'] = 0.0
# Fin de chaque groupe (index du dernier mot inclus)
breaks = [8, 15, 17, 25, 32, 37, 44, 46, 49, 53, 57, 60, 65, 70, 74, 80, 84, 88, 93, 97]
groups, s = [], 0
for e in breaks:
    if e >= len(words):
        e = len(words) - 1
    groups.append(words[s:e + 1])
    s = e + 1
    if s >= len(words):
        break
cap_html, cap_js = [], ''
groups = [g for g in groups if 9.3 <= g[0]['start'] < 34.5]
for gi, g in enumerate(groups):
    start = g[0]['start'] - .05
    nxt = groups[gi + 1][0]['start'] - .05 if gi + 1 < len(groups) else TOTAL - .3
    dur = round(max(.4, min(nxt, g[-1]['end'] + 1.2) - start), 3)
    spans = ' '.join(f'<span class="cw" id="cw{gi}_{wi}">{escape(w["text"])}</span>' for wi, w in enumerate(g))
    cap_html.append(f'<div class="cg clip" id="cg{gi}" data-start="{round(max(0, start), 3)}" data-duration="{dur}"><span class="cl">{spans}</span></div>')
    for wi, w in enumerate(g):
        cap_js += f"    tl.to('#cw{gi}_{wi}',{{backgroundColor:'rgba(124,58,237,1)',duration:.08}},{w['start']});\n"
        cap_js += f"    tl.to('#cw{gi}_{wi}',{{backgroundColor:'rgba(124,58,237,0)',duration:.1}},{max(w['end'], w['start'] + .18)});\n"
(COMP / 'captions.html').write_text(f"""<template id="captions-template">
  <style>
{FONTS}
#root{{position:absolute;inset:0;pointer-events:none}}
.cg{{position:absolute;left:80px;right:150px;bottom:600px;text-align:center}}
.cl{{display:inline;padding:8px 6px;background:rgba(20,16,13,.84);border-radius:20px;box-decoration-break:clone;-webkit-box-decoration-break:clone;font:700 46px/1.6 'Bricolage Grotesque',sans-serif;color:#fff}}
.cw{{display:inline-block;padding:0 8px;border-radius:10px;line-height:1.25;background-color:rgba(124,58,237,0)}}
  </style>
  <div id="root" data-composition-id="captions" data-width="1080" data-height="1920" data-duration="{TOTAL}">
    {''.join(cap_html)}
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
{cap_js}    window.__timelines["captions"] = tl;
  </script>
</template>
""", encoding='utf-8')

# ---------- Racine ----------
SFX = [('whoosh-short', 2.62, .35), ('pop', 4.72, .35), ('whoosh-short', 5.45, .45), ('sparkle', 6.0, .4),
       ('whoosh-short', 9.35, .35), ('click-soft', 12.15, .4), ('click-soft', 12.7, .4), ('click-soft', 13.36, .4),
       ('pop', 15.4, .35), ('pop', 17.58, .3), ('pop', 18.48, .3), ('pop', 19.19, .3), ('pop', 20.1, .3),
       ('whoosh-short', 21.03, .3), ('whoosh-short', 23.45, .35), ('pop', 24.94, .3), ('sparkle', 26.43, .4),
       ('whoosh-short', 29.35, .35)] + [('click-soft', 29.35 + t, .35) for _, _, t in LANGS[1:]] + [('sparkle', 34.6, .45)]
durs = {'whoosh-short': .565, 'pop': .71, 'sparkle': 1.792, 'click-soft': .356}
hosts = '\n'.join(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{st}" data-duration="{d}" data-track-index="1" data-track-kind="graphics" data-width="1080" data-height="1920"></div>' for sid, st, d in SCENES)
sfx = '\n'.join(f'      <audio id="sfx{i}" class="clip" src="assets/sfx/{n}.mp3" data-start="{t}" data-duration="{durs[n]}" data-track-index="{12 + i % 4}" data-volume="{v}"></audio>' for i, (n, t, v) in enumerate(SFX))
(ROOT / 'index.html').write_text(f"""<!doctype html>
<html lang="fr" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      * {{ margin:0; padding:0; box-sizing:border-box; }}
      html, body {{ margin:0; width:1080px; height:1920px; overflow:hidden; background:{BG}; }}
      #root {{ position:relative; width:100%; height:100%; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1080" data-height="1920">
{hosts}
      <div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="{TOTAL}" data-track-index="2" data-track-kind="captions" data-width="1080" data-height="1920" style="z-index:50"></div>
      <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="0" data-duration="37.877" data-track-index="10" data-volume="1"></audio>
      <audio id="music" class="clip" src="assets/audio/music-ducked.mp3" data-start="0" data-duration="{TOTAL}" data-track-index="11" data-volume="0.9"></audio>
{sfx}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
""", encoding='utf-8')
print('ok', len(groups), 'groupes de sous-titres')
