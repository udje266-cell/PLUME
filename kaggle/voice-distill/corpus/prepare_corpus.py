#!/usr/bin/env python3
"""PLUME - corpus de phrases francaises pour la distillation de voix (Qwen -> Piper).

Telecharge des romans francais du DOMAINE PUBLIC (Project Gutenberg, auteurs morts
depuis plus de 70 ans, textes originaux en francais : pas de traductions recentes),
retire l'en-tete et la licence Gutenberg, decoupe en phrases, nettoie, normalise,
deduplique puis choisit ~2500 phrases (3 a 25 mots) en equilibrant les types
(narration, dialogue, question, exclamation, nombres, noms propres) et en
maximisant la couverture des trigrammes de lettres (approximation de la
couverture phonetique, espeak-ng n'etant pas requis ici).

Sortie : corpus/ryan_fr.tsv  (id<TAB>texte<TAB>source), < 1 Mo, deterministe.

Usage (CPU, quelques secondes) :
  python kaggle/voice-distill/corpus/prepare_corpus.py [--target 2500] [--cache DIR]
"""
from __future__ import annotations

import argparse
import collections
import os
import random
import re
import sys
import time
import unicodedata
import urllib.request

# (id Gutenberg, auteur, titre, annee de deces de l'auteur) - tous domaine public.
BOOKS = [
    (14155, "Gustave Flaubert", "Madame Bovary", 1880),
    (13951, "Alexandre Dumas", "Les Trois Mousquetaires", 1870),
    (17989, "Alexandre Dumas", "Le Comte de Monte-Cristo, tome I", 1870),
    (17489, "Victor Hugo", "Les Miserables, tome I : Fantine", 1885),
    (14790, "Guy de Maupassant", "Contes du jour et de la nuit", 1893),
    (11131, "Guy de Maupassant", "Pierre et Jean", 1893),
    (4791, "Jules Verne", "Voyage au centre de la Terre", 1905),
    (5097, "Jules Verne", "Vingt mille lieues sous les mers", 1905),
    (32854, "Maurice Leblanc", "Arsene Lupin, gentleman-cambrioleur", 1941),
    (62215, "Gaston Leroux", "Le Fantome de l'Opera", 1927),
    (24850, "Emile Zola", "Lourdes", 1902),
    (4650, "Voltaire", "Candide, ou l'optimisme", 1778),
    (2419, "Alexandre Dumas fils", "La Dame aux camelias", 1895),
]
MIRRORS = [
    "https://gutenberg.pglaf.org/{path}/{id}/{id}-0.txt",
    "https://gutenberg.pglaf.org/{path}/{id}/{id}-8.txt",
    "https://gutenberg.pglaf.org/{path}/{id}/{id}.txt",
    "https://aleph.pglaf.org/{path}/{id}/{id}-0.txt",
    "https://www.gutenberg.org/cache/epub/{id}/pg{id}.txt",
]
MIN_WORDS, MAX_WORDS, MAX_CHARS = 3, 25, 180
DEFAULT_TARGET = 2500
SEED = 1234
# Parts cibles par type (le reste = narration). Une phrase a un seul type principal.
QUOTAS = {"question": 0.14, "exclamation": 0.12, "dialogue": 0.16, "nombre": 0.08, "nom_propre": 0.15}
ALLOWED = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ0-9 ,;:.!?'\-…]+$")
NUMBER_WORDS = {"deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze",
                "treize", "quinze", "seize", "vingt", "trente", "quarante", "cinquante", "soixante",
                "cent", "cents", "mille", "million", "millions", "premier", "premiere", "deuxieme",
                "troisieme", "moitie", "douzaine", "heures", "minutes", "francs", "livres", "pieds"}
UA = {"User-Agent": "plume-corpus-builder/1.0"}


def log(*a):
    print("[corpus]", *a, file=sys.stderr, flush=True)


def fetch(book_id: int, cache: str) -> str:
    os.makedirs(cache, exist_ok=True)
    local = os.path.join(cache, f"{book_id}.txt")
    if os.path.exists(local):
        return open(local, encoding="utf-8").read()
    path = "/".join(str(book_id)[:-1]) or "0"
    last_err = None
    for tpl in MIRRORS:
        url = tpl.format(path=path, id=book_id)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                raw = r.read()
            text = raw.decode("utf-8") if b"\xc3" in raw[:200000] else raw.decode("latin-1")
            open(local, "w", encoding="utf-8").write(text)
            return text
        except Exception as e:  # noqa: BLE001 - on essaie le miroir suivant
            last_err = e
            time.sleep(1)
    raise RuntimeError(f"livre {book_id} introuvable : {last_err}")


def strip_gutenberg(text: str) -> str:
    start = re.search(r"\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG.*?\*\*\*", text)
    end = re.search(r"\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG", text)
    body = text[start.end() if start else 0: end.start() if end else len(text)]
    # Notes de transcription / preface du producteur en tete
    return re.sub(r"(?is)^.{0,3000}?Produced by.*?\n\n", "", body, count=1)


def normalize(s: str) -> str:
    s = unicodedata.normalize("NFC", s)
    s = s.replace("’", "'").replace("‘", "'").replace("`", "'")
    s = s.replace("—", " - ").replace("–", " - ").replace(" ", " ").replace(" ", " ")
    s = re.sub(r"[«»“”\"_*]", " ", s)
    s = s.replace("...", "…")
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([,.;:!?…])", r"\1", s)
    s = re.sub(r"^[-\s]+", "", s)           # tiret de dialogue initial
    s = re.sub(r"\s-\s.*$", "", s) if s.count(" - ") > 1 else s  # incises multiples : on coupe
    s = re.sub(r"\s+-\s+", ", ", s)
    s = re.sub(r",\s*([.!?…])", r"\1", s)
    return s.strip(" ,;:")


ABBREV = [(r"\bMM\.", "messieurs"), (r"\bM\.", "monsieur"), (r"\bMmes\b\.?", "mesdames"),
          (r"\bMme\b\.?", "madame"), (r"\bMlle\b\.?", "mademoiselle"), (r"\bDr\b\.?", "docteur"),
          (r"\bSt\b\.?", "saint"), (r"\bcoeur", "cœur"), (r"\boeil", "œil"), (r"\boeuvre", "œuvre")]


def expand_abbrev(s: str) -> str:
    for pat, rep in ABBREV:
        s = re.sub(pat, rep, s)
    return s


def split_sentences(body: str):
    for para in re.split(r"\n\s*\n", body):
        is_dialogue = bool(re.match(r"\s*[-—–«]", para))
        flat = expand_abbrev(re.sub(r"\s*\n\s*", " ", para).strip())
        if not flat or flat.isupper():
            continue
        for sent in re.split(r"(?<=[.!?…])\s+(?=[-—–«A-ZÀ-ÖØ-Þ])", flat):
            yield sent, is_dialogue


def classify(s: str, is_dialogue: bool) -> str:
    words = re.findall(r"[\wÀ-ÿ'-]+", s)
    plain = {unicodedata.normalize("NFD", w.lower()).encode("ascii", "ignore").decode() for w in words}
    if re.search(r"\d", s) or plain & NUMBER_WORDS:
        return "nombre"
    if s.endswith("?"):
        return "question"
    if s.endswith("!"):
        return "exclamation"
    if is_dialogue:
        return "dialogue"
    if any(w[:1].isupper() and len(w) > 2 for w in words[1:]):
        return "nom_propre"
    return "narration"


def acceptable(s: str) -> bool:
    n = len(s.split())
    if not (MIN_WORDS <= n <= MAX_WORDS) or len(s) > MAX_CHARS:
        return False
    if not ALLOWED.match(s) or not s[-1] in ".!?…":
        return False
    if re.search(r"\b[IVXLC]{2,}\b|\b(chapitre|CHAPITRE|tome|Gutenberg|www|http)\b", s):
        return False
    if sum(c.isupper() for c in s) > len(s) * 0.3 or not s[0].isupper():
        return False
    return not re.search(r"(.)\1{3,}|\.\.|\d{5,}", s)


def dedup_key(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s)


def trigrams(s: str) -> set[str]:
    t = " " + re.sub(r"[^a-zà-ÿœæ' ]", "", s.lower()) + " "
    return {t[i:i + 3] for i in range(len(t) - 2)}


def select(cands: list[tuple[str, str, str]], target: int) -> list[tuple[str, str, str]]:
    """Choix glouton : quotas par type, puis gain de trigrammes nouveaux (couverture)."""
    rng = random.Random(SEED)
    rng.shuffle(cands)
    by_type = collections.defaultdict(list)
    for c in cands:
        by_type[c[2]].append(c)
    quotas = {k: int(v * target) for k, v in QUOTAS.items()}
    quotas["narration"] = target - sum(quotas.values())
    seen: collections.Counter = collections.Counter()
    chosen: list = []
    per_source: collections.Counter = collections.Counter()
    max_per_source = target // len(BOOKS) * 2
    for kind, quota in quotas.items():
        pool = by_type.get(kind, [])[:quota * 6]
        picked = 0
        while picked < quota and pool:
            best_i, best_gain = 0, -1.0
            for i, (s, src, _) in enumerate(pool[:400]):
                if per_source[src] >= max_per_source:
                    continue
                g = sum(1.0 / (1 + seen[t]) for t in trigrams(s)) / (len(s.split()) ** 0.5)
                if g > best_gain:
                    best_i, best_gain = i, g
            s, src, k = pool.pop(best_i)
            if per_source[src] >= max_per_source:
                continue
            seen.update(trigrams(s))
            per_source[src] += 1
            chosen.append((s, src, k))
            picked += 1
    return chosen


def main() -> int:
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", type=int, default=DEFAULT_TARGET)
    ap.add_argument("--cache", default=os.path.join(here, ".cache"))
    ap.add_argument("--out", default=os.path.join(here, "ryan_fr.tsv"))
    args = ap.parse_args()

    cands, keys = [], set()
    for book_id, author, title, _death in BOOKS:
        src = f"gutenberg:{book_id}"
        n0 = len(cands)
        for raw, dlg in split_sentences(strip_gutenberg(fetch(book_id, args.cache))):
            s = normalize(raw)
            if not acceptable(s):
                continue
            k = dedup_key(s)
            if k in keys:
                continue
            keys.add(k)
            cands.append((s, src, classify(s, dlg)))
        log(f"{author} - {title} : {len(cands) - n0} phrases candidates")

    chosen = select(cands, args.target)
    chosen.sort(key=lambda c: (c[1], c[0]))
    with open(args.out, "w", encoding="utf-8", newline="\n") as f:
        for i, (s, src, _k) in enumerate(chosen, 1):
            f.write(f"ryan_{i:05d}\t{s}\t{src}\n")
    kinds = collections.Counter(c[2] for c in chosen)
    words = sum(len(c[0].split()) for c in chosen)
    tri = set().union(*(trigrams(c[0]) for c in chosen))
    log(f"{len(chosen)} phrases, {words} mots (~{words / 2.6 / 3600:.1f} h d'audio), "
        f"{len(tri)} trigrammes distincts, types : {dict(kinds)}")
    log(f"ecrit : {args.out} ({os.path.getsize(args.out) // 1024} Ko)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
