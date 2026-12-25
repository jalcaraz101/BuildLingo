"""Sentence translation on this server, using free Argos Translate models.

Phone browsers have no built-in translator. Running one here keeps what people say off third-party
services. Text is never stored or logged. Models translate to and from English, so other pairs take
two steps. Install models with: python manage.py download_translation_models es
"""

import os
import re
from collections import OrderedDict
from pathlib import Path
from threading import Lock

from django.conf import settings

# Each loaded model uses roughly 100 to 400 MB of memory.
MAX_LOADED = int(os.environ.get("TRANSLATION_MODELS_IN_MEMORY", "4"))
MINIMUM_CONFIDENCE = 0.6
_SENTENCE = re.compile(r"(?<=[.!?。！？।؟])\s*(?=\S)|\n+")


class Unavailable(Exception):
    """No model is installed for these languages."""


class _Model:
    def __init__(self, folder, source, target):
        import ctranslate2

        # Keep each model's own precision: forcing int8 makes some of them produce gibberish.
        threads = int(os.environ.get("TRANSLATION_THREADS", "2"))
        self.engine = ctranslate2.Translator(
            str(folder / "model"), compute_type="default", intra_threads=threads
        )
        if (folder / "sentencepiece.model").exists():
            import sentencepiece

            pieces = sentencepiece.SentencePieceProcessor(model_file=str(folder / "sentencepiece.model"))
            self.encode = lambda text: pieces.encode(text, out_type=str)
            self.decode = lambda tokens: "".join(tokens).replace("▁", " ").strip()
        else:
            from sacremoses import MosesDetokenizer, MosesPunctNormalizer, MosesTokenizer
            from subword_nmt.apply_bpe import BPE

            with (folder / "bpe.model").open(encoding="utf-8") as codes:
                bpe = BPE(codes)
            normalizer, tokenizer = MosesPunctNormalizer(source), MosesTokenizer(source)
            joiner = MosesDetokenizer(target)
            self.encode = lambda text: bpe.segment_tokens(
                tokenizer.tokenize(normalizer.normalize(text), escape=False)
            )
            self.decode = lambda tokens: joiner.detokenize(
                " ".join(tokens).replace("@@ ", "").split(), unescape=True
            )

    def translate(self, text):
        sentences = [part.strip() for part in _SENTENCE.split(text) if part.strip()]
        results = self.engine.translate_batch(
            [self.encode(sentence) for sentence in sentences], beam_size=4, max_decoding_length=256
        )
        return " ".join(self.decode(result.hypotheses[0]) for result in results)


_models: OrderedDict[tuple[str, str], _Model] = OrderedDict()
_lock = Lock()


def _folder(source, target) -> Path:
    return Path(settings.TRANSLATION_MODELS_DIR) / f"{source}_{target}"


def _model(source, target):
    folder = _folder(source, target)
    if not (folder / "model" / "model.bin").exists():
        raise Unavailable
    with _lock:
        if (source, target) not in _models:
            while len(_models) >= MAX_LOADED:
                _models.popitem(last=False)
            _models[source, target] = _Model(folder, source, target)
        _models.move_to_end((source, target))
        return _models[source, target]


def translate(text, source, target):
    """Raises Unavailable if a needed model isn't installed."""
    pair = [(source, target)] if "en" in (source, target) else [(source, "en"), ("en", target)]
    # Check every step first, so a missing second model doesn't waste the first translation.
    models = [_model(*step) for step in pair]
    for model in models:
        text = model.translate(text)
    return text


_identifier = None


def detect(text, languages):
    """Best-guess language code, or an empty string when the text is too short or ambiguous."""
    global _identifier
    if _identifier is None:
        from py3langid.langid import MODEL_FILE, LanguageIdentifier

        identifier = LanguageIdentifier.from_model_file(MODEL_FILE, norm_probs=True)
        identifier.set_languages(list(languages))
        _identifier = identifier
    language, confidence = _identifier.classify(text)
    return language if confidence >= MINIMUM_CONFIDENCE else ""
