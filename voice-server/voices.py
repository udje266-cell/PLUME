"""Les 8 voix de narration PLUME (Kokoro-82M, Apache-2.0).

style : nom d'une voix Kokoro integree, ou melange pondere "voixA:poids+voixB:poids".
Aucune voix ne provient d'un enregistrement de personne reelle.
"""

VOICES: dict[str, dict] = {
    # Francais (Kokoro n'a qu'une voix francaise native, ff_siwis : les autres sont des melanges)
    "claire": {"lang": "fr", "name": "Claire", "gender": "F", "kokoro_lang": "f",
               "style": "ff_siwis", "speed": 0.95},
    "lea":    {"lang": "fr", "name": "Léa", "gender": "F", "kokoro_lang": "f",
               "style": "ff_siwis:0.6+af_bella:0.4", "speed": 0.95},
    "hugo":   {"lang": "fr", "name": "Hugo", "gender": "M", "kokoro_lang": "f",
               "style": "ff_siwis:0.3+bm_lewis:0.7", "speed": 0.95},
    "louis":  {"lang": "fr", "name": "Louis", "gender": "M", "kokoro_lang": "f",
               "style": "ff_siwis:0.3+am_fenrir:0.7", "speed": 0.95},
    # Anglais
    "grace":  {"lang": "en", "name": "Grace", "gender": "F", "kokoro_lang": "a",
               "style": "af_heart", "speed": 0.95},
    "emma":   {"lang": "en", "name": "Emma", "gender": "F", "kokoro_lang": "b",
               "style": "bf_emma", "speed": 0.95},
    "daniel": {"lang": "en", "name": "Daniel", "gender": "M", "kokoro_lang": "a",
               "style": "am_michael", "speed": 0.95},
    "arthur": {"lang": "en", "name": "Arthur", "gender": "M", "kokoro_lang": "b",
               "style": "bm_george", "speed": 0.95},
}

DEFAULT_VOICE = {"fr": "claire", "en": "grace"}
