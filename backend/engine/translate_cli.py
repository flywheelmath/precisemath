import json
import sys
import argostranslate.translate


def main() -> None:
    payload = json.load(sys.stdin)
    text = payload.get("text", "")
    source = payload.get("source", "en")
    target = payload.get("target", "es")

    if not text.strip():
        print(json.dumps({"translated": ""}))
        return

    translated = argostranslate.translate.translate(text, source, target)
    print(json.dumps({"translated": translated}))


if __name__ == "__main__":
    main()
