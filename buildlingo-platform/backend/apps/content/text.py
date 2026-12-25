"""Search normalization, ported from the legacy searchNorm() so results match the original app."""

import re
import unicodedata

_MARKS = re.compile("[\u0300-\u036f\u064b-\u0652\u0670]")


def normalize(value):
    value = re.sub("[\u2018\u2019\u02bc]", "'", str(value or ""))
    value = re.sub("[\u2010\u2011\u2012\u2013\u2014]", "-", value)
    value = re.sub(r"\s+", " ", value)
    value = _MARKS.sub("", unicodedata.normalize("NFD", value)).lower()
    return value.replace("đ", "d").replace("ł", "l")
