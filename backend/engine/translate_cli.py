import json
import sys
import argostranslate.translate


def main() -> None:
    payload = json.load(sys.stdin)
    source = payload.get("source", "en")
    target = payload.get("target", "es")
    texts = payload.get("texts")

    if texts is not None:
        translated = [
            argostranslate.translate.translate(t, source, target) if t.strip() else ""
            for t in texts
        ]
        print(json.dumps({"translated": translated}))
        return

    text = payload.get("text", "")
    result = argostranslate.translate.translate(text, source, target) if text.strip() else ""
    print(json.dumps({"translated": result}))


if __name__ == "__main__":
    main()
