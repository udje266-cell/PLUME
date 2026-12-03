// Licences et credits des composants tiers de la voix hors ligne (Piper).
// Source unique pour Parametres > A propos ; public/licenses.html reprend le
// meme contenu (test : src/content/licenses.test.ts). Mentions en anglais.

export interface Credit {
  /** Identifiant stable (cle de voix Piper pour les voix). */
  id: string;
  name: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  note?: string;
}

export const SOFTWARE_CREDITS: readonly Credit[] = [
  {
    id: 'espeak-ng', name: 'eSpeak NG (phonemizer, WebAssembly build)', author: 'eSpeak NG contributors',
    license: 'GPL-3.0-or-later', licenseUrl: 'https://www.gnu.org/licenses/gpl-3.0.html',
    sourceUrl: 'https://github.com/espeak-ng/espeak-ng',
    note: 'Unmodified, distributed as a separate WebAssembly module through the npm package @diffusionstudio/piper-wasm (https://github.com/diffusion-studio/piper-wasm, https://www.npmjs.com/package/@diffusionstudio/piper-wasm). Corresponding source code is available at the links above.',
  },
  {
    id: 'onnxruntime-web', name: 'ONNX Runtime Web', author: 'Microsoft Corporation',
    license: 'MIT', licenseUrl: 'https://github.com/microsoft/onnxruntime/blob/main/LICENSE',
    sourceUrl: 'https://github.com/microsoft/onnxruntime',
  },
  {
    id: 'piper', name: 'Piper voices (models)', author: 'Michael Hansen / Open Home Foundation (rhasspy)',
    license: 'MIT', licenseUrl: 'https://huggingface.co/rhasspy/piper-voices',
    sourceUrl: 'https://huggingface.co/rhasspy/piper-voices',
  },
];

const CC_BY_4 = 'https://creativecommons.org/licenses/by/4.0/';
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const OHF = 'https://github.com/OHF-Voice/voice-datasets';
const MODIFIED = 'The voice model was trained from this dataset (adapted work).';

export const VOICE_CREDITS: readonly Credit[] = [
  { id: 'fr_FR-siwis-medium', name: 'French voice “siwis”', author: 'SIWIS French Speech Synthesis Database (P.-E. Honnet, A. Lazaridis, P. N. Garner, J. Yamagishi)', license: 'CC BY 4.0', licenseUrl: CC_BY_4, sourceUrl: 'https://datashare.ed.ac.uk/handle/10283/2353', note: MODIFIED },
  { id: 'fr_FR-upmc-medium', name: 'French voice “upmc” (speaker Pierre)', author: 'UPMC Pierre / Jessica corpora (MaryTTS)', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', sourceUrl: 'https://github.com/marytts/upmc-pierre-data', note: `${MODIFIED} The model is shared under the same license.` },
  { id: 'en_US-kristin-medium', name: 'English voice “kristin”', author: 'Bryce Beattie, from LibriVox recordings', license: 'Public domain', licenseUrl: 'https://librivox.org/pages/public-domain/', sourceUrl: 'https://brycebeattie.com/files/tts/' },
  { id: 'en_US-norman-medium', name: 'English voice “norman”', author: 'Bryce Beattie, from LibriVox recordings', license: 'Public domain', licenseUrl: 'https://librivox.org/pages/public-domain/', sourceUrl: 'https://brycebeattie.com/files/tts/' },
  { id: 'es_ES-sharvard-medium', name: 'Spanish voice “sharvard” (speaker F)', author: 'Sharvard Corpus (V. Aubanel, M. L. García Lecumberri, M. Cooke)', license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/', sourceUrl: 'https://datashare.ed.ac.uk/handle/10283/574', note: MODIFIED },
  { id: 'es_ES-davefx-medium', name: 'Spanish voice “davefx”', author: 'OHF-Voice voice datasets', license: 'CC0', licenseUrl: CC0, sourceUrl: OHF },
  { id: 'pt_BR-faber-medium', name: 'Portuguese voice “faber”', author: 'OHF-Voice voice datasets', license: 'CC0', licenseUrl: CC0, sourceUrl: OHF },
  { id: 'ar_JO-clartts-medium', name: 'Arabic voice “clartts”', author: 'ClArTTS – Classical Arabic Text-to-Speech Corpus (A. Kulkarni et al.)', license: 'CC BY 4.0', licenseUrl: CC_BY_4, sourceUrl: 'https://www.clartts.com/', note: MODIFIED },
  { id: 'de_DE-kerstin-medium', name: 'German voice “kerstin”', author: 'OHF-Voice voice datasets', license: 'CC0', licenseUrl: CC0, sourceUrl: OHF },
  { id: 'de_DE-thorsten-medium', name: 'German voice “thorsten”', author: 'Thorsten Müller (Thorsten-Voice)', license: 'CC0', licenseUrl: CC0, sourceUrl: 'https://github.com/thorstenMueller/Thorsten-Voice' },
];
