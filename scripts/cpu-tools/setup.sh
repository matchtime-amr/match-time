#!/usr/bin/env bash
# ============================================================
# setup.sh — تثبيت أدوات CPU المجانية دفعة واحدة
#   auto-editor (قص الصمت) + edge-tts (صوت مصري) + rembg (خلفية شفافة) + Mishkal (تشكيل)
#
# الاستخدام:
#   bash setup.sh                 # تثبيت في /downloads/tools
#   TOOLS_DIR=/path bash setup.sh # مكان تاني
#   bash setup.sh --no-test       # من غير اختبار سريع في الآخر
#
# بعد التثبيت:
#   export PATH="$TOOLS_DIR/bin:$PATH"
# ============================================================
set -euo pipefail

TOOLS_DIR="${TOOLS_DIR:-/downloads/tools}"
RUN_TEST=1
for a in "$@"; do
  case "$a" in
    --no-test) RUN_TEST=0 ;;
    --tools-dir=*) TOOLS_DIR="${a#*=}" ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
  esac
done
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN="$TOOLS_DIR/bin"
GLIBC="$TOOLS_DIR/lib/glibc"
mkdir -p "$BIN" "$GLIBC"

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

say "1/5 فحص الأساسيات"
command -v python3 >/dev/null || { echo "✗ مفيش python3"; exit 1; }
command -v ffmpeg  >/dev/null || { echo "✗ مفيش ffmpeg (لازم يتثبت في النظام)"; exit 1; }
command -v pip     >/dev/null || { echo "✗ مفيش pip"; exit 1; }
python3 -V; ffmpeg -version 2>/dev/null | head -1

say "2/5 تثبيت حزم بايثون (مجاني، من غير مفاتيح API)"
pip install --no-input --disable-pip-version-check mishkal edge-tts auto-editor rembg onnxruntime click

say "3/5 تجهيز libc أحدث لأمر auto-edit"
# ملف auto-editor الرسمي محتاج glibc 2.38؛ السيرفر عليه 2.35 فبنجهّز نسخة libc في مجلد الأدوات.
if [ -x "$GLIBC/ld-linux-x86-64.so.2" ]; then
  echo "موجودة بالفعل — تخطي"
else
  TMP="$(mktemp -d)"
  UA="Mozilla/5.0 (X11; Linux x86_64)"
  DEB=""
  for URL in "https://deb.debian.org/debian/pool/main/g/glibc/" \
             "https://archive.ubuntu.com/ubuntu/pool/main/g/glibc/"; do
    if curl -fsS -A "$UA" -m 40 -o "$TMP/idx.html" "$URL"; then
      NAME="$(grep -oE 'libc6_2\.(3[8-9]|4[0-9])-[0-9]+_amd64\.deb' "$TMP/idx.html" | sort -u | tail -1 || true)"
      if [ -n "$NAME" ]; then
        echo "بننزّل: $NAME"
        if curl -fsS -A "$UA" -m 180 -o "$TMP/libc.deb" "$URL$NAME"; then DEB="$TMP/libc.deb"; break; fi
      fi
    fi
  done
  [ -n "$DEB" ] || { echo "✗ مش قادر أنزّل libc (الشبكة)"; exit 1; }
  mkdir -p "$TMP/x"
  if command -v dpkg-deb >/dev/null; then dpkg-deb -x "$DEB" "$TMP/x"
  else (cd "$TMP" && ar x libc.deb && tar xf data.tar.* -C x); fi
  SRC="$(find "$TMP/x" -type d -name 'x86_64-linux-gnu' | head -1)"
  [ -n "$SRC" ] || { echo "✗ فك الضغط فشل"; exit 1; }
  cp -a "$SRC"/. "$GLIBC"/
  rm -rf "$TMP"
  echo "✓ libc في $GLIBC"
fi

say "4/5 كتابة الأوامر الجاهزة"
cat > "$BIN/auto-edit" <<'SH'
#!/usr/bin/env bash
# auto-edit — قص الصمت من صوت/فيديو (auto-editor)
# auto-edit input.mp4 -o out.mp4
set -euo pipefail
TOOLS_LIB="$(cd "$(dirname "${BASH_SOURCE[0]}")/../lib/glibc" && pwd)"
LOADER="$TOOLS_LIB/ld-linux-x86-64.so.2"
BIN="$(python3 -c 'import auto_editor, os; print(os.path.join(os.path.dirname(auto_editor.__file__), "bin", "auto-editor"))' 2>/dev/null || true)"
[ -x "$LOADER" ] || { echo "auto-edit: مكتبة libc ناقصة في $TOOLS_LIB" >&2; exit 1; }
[ -n "$BIN" ] && [ -f "$BIN" ] || { echo "auto-edit: مفيش auto-editor (pip install auto-editor)" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "auto-edit: محتاج ffmpeg في PATH" >&2; exit 1; }
exec "$LOADER" --library-path "$TOOLS_LIB" "$BIN" --no-open "$@"
SH

cat > "$BIN/tts-ar" <<'SH'
#!/usr/bin/env bash
# tts-ar — صوت مصري من نص (edge-tts)
# tts-ar "النص" [-v shakir] [-o out.wav] [-f script.txt] [--rate +10%]
set -euo pipefail
VOICE="salma"; OUT=""; TEXT=""; FILE=""; EXTRA=()
while [ $# -gt 0 ]; do
  case "$1" in
    -v|--voice) VOICE="$2"; shift 2 ;;
    -o|--out)   OUT="$2"; shift 2 ;;
    -f|--file)  FILE="$2"; shift 2 ;;
    --rate|--pitch|--volume) EXTRA+=("$1" "$2"); shift 2 ;;
    -h|--help) sed -n '2,3p' "$0"; exit 0 ;;
    *) TEXT="$1"; shift ;;
  esac
done
case "$VOICE" in
  salma|female) V="ar-EG-SalmaNeural" ;;
  shakir|shaker|male) V="ar-EG-ShakirNeural" ;;
  ar-EG-*) V="$VOICE" ;;
  *) echo "tts-ar: صوت غير معروف: $VOICE (المتاح: salma | shakir)" >&2; exit 1 ;;
esac
[ -z "$FILE" ] && [ -z "$TEXT" ] && { echo "tts-ar: اكتب النص أو استخدم -f ملف" >&2; exit 1; }
[ -n "$FILE" ] && [ ! -f "$FILE" ] && { echo "tts-ar: الملف مش موجود: $FILE" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "tts-ar: محتاج ffmpeg" >&2; exit 1; }
[ -z "$OUT" ] && OUT="$VOICE-$(date +%Y%m%d-%H%M%S).wav"
case "$OUT" in *.wav) ;; *) OUT="$OUT.wav" ;; esac
TMP="$(mktemp -t ttstar-XXXXXX).mp3"; trap 'rm -f "$TMP"' EXIT
ARGS=(--voice "$V" --write-media "$TMP")
[ ${#EXTRA[@]} -gt 0 ] && ARGS+=("${EXTRA[@]}")
if [ -n "$FILE" ]; then ARGS+=(--file "$FILE"); else ARGS+=(--text "$TEXT"); fi
START=$(date +%s%N)
python3 -m edge_tts "${ARGS[@]}"
ffmpeg -y -loglevel error -i "$TMP" -ar 44100 -ac 1 -c:a pcm_s16le "$OUT"
END=$(date +%s%N)
echo "✅ $OUT  (صوت: $V، مدة $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")ث، تنفيذ $(( (END-START)/1000000 ))ms)"
SH

cat > "$BIN/cutout" <<'SH'
#!/usr/bin/env bash
# cutout — خلفية شفافة (rembg)
# cutout صورة.png [الناتج.png] [--model u2net|isnet]
# للصور الفوتوغرافية أو رسومات على خلفية غامقة/ملونة بس
set -euo pipefail
SRC=""; OUT=""; MODEL="u2net"
while [ $# -gt 0 ]; do
  case "$1" in
    --model|-m) MODEL="$2"; shift 2 ;;
    -h|--help) sed -n '2,3p' "$0"; exit 0 ;;
    *) if [ -z "$SRC" ]; then SRC="$1"; else OUT="$1"; fi; shift ;;
  esac
done
[ -z "$SRC" ] && { echo "cutout: اكتب مسار الصورة" >&2; exit 1; }
[ -f "$SRC" ] || { echo "cutout: الصورة مش موجودة: $SRC" >&2; exit 1; }
[ -z "$OUT" ] && OUT="${SRC%.*}-cutout.png"
START=$(date +%s%N)
python3 - "$SRC" "$OUT" "$MODEL" <<'PY'
import sys, time
from rembg import remove, new_session
from PIL import Image
src, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
t0 = time.time(); sess = new_session(model)
o = remove(Image.open(src), session=sess); o.save(out)
print("model=%s  %.1fs  alpha=%s" % (model, time.time() - t0, o.split()[-1].getextrema()))
PY
echo "✅ $OUT  (تنفيذ $(( ($(date +%s%N)-START)/1000000 ))ms)"
SH

cat > "$BIN/tashkeel" <<'SH'
#!/usr/bin/env bash
# tashkeel — تشكيل عربي (Mishkal)؛ الافتراضي بيشيل حركات الإعراب وبيحافظ على الترقيم
# tashkeel "النص" [-o out.txt] [--with-case-endings]
set -euo pipefail
TEXT=""; OUT=""; LAST=0
while [ $# -gt 0 ]; do
  case "$1" in
    -o|--out) OUT="$2"; shift 2 ;;
    --with-case-endings) LAST=1; shift ;;
    -h|--help) sed -n '2,3p' "$0"; exit 0 ;;
    *) TEXT="$1"; shift ;;
  esac
done
[ -z "$TEXT" ] && { echo "tashkeel: اكتب النص" >&2; exit 1; }
RESULT="$(python3 - "$TEXT" "$LAST" <<'PY'
import re, sys
from mishkal.tashkeel import TashkeelClass
t = TashkeelClass(); t.enabled_last_mark = bool(int(sys.argv[2]))
parts = re.split(r'([،؟!؛:.,\n]+)', sys.argv[1]); out = []
for p in parts:
    if not p.strip() or re.fullmatch(r'[،؟!؛:.,\n]+', p): out.append(p)
    else: out.append(t.tashkeel(p).strip())
s = " ".join(x for x in out if x != "")
s = re.sub(r'\s+([،؟!؛:.,])', r'\1', s)
print(re.sub(r'[ \t]{2,}', ' ', s).strip())
PY
)"
if [ -n "$OUT" ]; then printf '%s\n' "$RESULT" > "$OUT"; echo "✅ $OUT"; else printf '%s\n' "$RESULT"; fi
SH
chmod +x "$BIN"/*
echo "✓ $BIN/{auto-edit,tts-ar,cutout,tashkeel}"

if [ -f "$HERE/README.md" ]; then cp "$HERE/README.md" "$TOOLS_DIR/README.md"; echo "✓ README.md"; fi

if [ "$RUN_TEST" = "1" ]; then
  say "5/5 اختبار سريع"
  export PATH="$BIN:$PATH"
  echo "auto-editor: $(auto-edit --version 2>&1 | tail -1)"
  tts-ar "تجربة تثبيت." -o /tmp/setup-tts-test.wav 2>&1 | tail -1
  tashkeel "تجربة تثبيت." 2>&1 | grep -v Warning | tail -1
  printf 'ok' > /tmp/setup-cut-test.png
  python3 -c "from PIL import Image; Image.new('RGB',(256,256),(30,120,200)).save('/tmp/setup-cut-test.png')"
  cutout /tmp/setup-cut-test.png /tmp/setup-cut-out.png 2>&1 | tail -1
  rm -f /tmp/setup-tts-test.wav /tmp/setup-cut-test.png /tmp/setup-cut-out.png
fi

say "خلص"
echo "الأوامر جاهزة في: $BIN"
echo "شغّلها بكتابة:  export PATH=\"$TOOLS_DIR/bin:\$PATH\""
